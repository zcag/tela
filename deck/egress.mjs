// Egress guard for export Chromium. A deck is code, and `slidev export` runs it in
// headless Chromium inside this container, where an <iframe> or fetch could reach
// the backend, other sidecars, cloud metadata, or another export's dev server, and
// the screenshot would hand the response back. Chromium is launched through a
// per-export forward proxy (see chrome-egress.sh in isolate.mjs) that:
//
//   - allows public addresses, so remote images and fonts in decks still render;
//   - refuses private, loopback, link-local, CGNAT, multicast and reserved ranges,
//     checked on every resolved address and then dialled by IP (no DNS rebinding);
//   - allows loopback only on the port of the first loopback request, which is the
//     export's own Vite dev server (Slidev navigates there before any deck code
//     runs), so a deck cannot reach the sidecar API or a concurrent export.

import http from 'node:http'
import net from 'node:net'
import { lookup } from 'node:dns/promises'

const blocked = new net.BlockList()
for (const [a, p] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(a, p, 'ipv4')
for (const [a, p] of [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['100::', 64],
  ['2001:db8::', 32], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
]) blocked.addSubnet(a, p, 'ipv6')
// No ::ffff:0:0/96 rule: BlockList checks IPv4-mapped addresses against the IPv4
// rules already, and that subnet would match every IPv4 address there is.

const loopback = new net.BlockList()
loopback.addSubnet('127.0.0.0', 8, 'ipv4')
loopback.addAddress('::1', 'ipv6')

const famOf = (addr) => (net.isIPv6(addr) ? 'ipv6' : 'ipv4')

// startEgressProxy -> { port, close() }. One per export run.
export async function startEgressProxy() {
  let pinnedLoopbackPort = null

  // decide resolves host:port to the vetted addresses to dial, or null to refuse.
  async function decide(host, port) {
    host = host.replace(/^\[|\]$/g, '')
    let addrs
    try {
      addrs = net.isIP(host) ? [{ address: host, family: net.isIP(host) }] : await lookup(host, { all: true, verbatim: true })
    } catch {
      return null
    }
    if (!addrs.length) return null
    if (addrs.every((a) => loopback.check(a.address, famOf(a.address)))) {
      pinnedLoopbackPort ??= port
      return port === pinnedLoopbackPort ? addrs : null
    }
    if (addrs.some((a) => blocked.check(a.address, famOf(a.address)))) return null
    return addrs
  }

  // dialVia makes Node connect only to the addresses decide() vetted, trying each
  // in turn (a dev server on "localhost" may listen on ::1 alone), never resolving
  // the name again.
  const dialVia = (addrs) => ({
    autoSelectFamily: true,
    lookup: (_h, opts, cb) => (opts?.all ? cb(null, addrs) : cb(null, addrs[0].address, addrs[0].family)),
  })

  const server = http.createServer(async (req, res) => {
    let u
    try {
      u = new URL(req.url)
    } catch {
      return void res.writeHead(400).end()
    }
    const port = Number(u.port || 80)
    const target = u.protocol === 'http:' ? await decide(u.hostname, port) : null
    if (!target) {
      console.warn(`deck egress: refused ${u.host}`)
      return void res.writeHead(403, { 'content-type': 'text/plain' }).end('blocked by the deck egress guard')
    }
    const headers = { ...req.headers, host: u.host }
    delete headers['proxy-connection']
    const host = u.hostname.replace(/^\[|\]$/g, '')
    const up = http.request({ host, port, method: req.method, path: u.pathname + u.search, headers, agent: false, ...dialVia(target) }, (r) => {
      res.writeHead(r.statusCode, r.headers)
      r.pipe(res)
    })
    up.on('error', (e) => {
      console.warn(`deck egress: ${u.host}: ${e.message}`)
      if (res.headersSent) res.destroy()
      else res.writeHead(502).end()
    })
    req.pipe(up)
  })

  server.on('connect', async (req, sock, head) => {
    sock.on('error', () => {})
    const m = req.url.match(/^\[?([^\]]+?)\]?:(\d+)$/)
    const target = m ? await decide(m[1], Number(m[2])) : null
    if (!target) {
      console.warn(`deck egress: refused ${req.url}`)
      return void sock.end('HTTP/1.1 403 Forbidden\r\n\r\n')
    }
    const up = net.connect({ port: Number(m[2]), host: m[1], ...dialVia(target) }, () => {
      sock.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if (head?.length) up.write(head)
      up.pipe(sock)
      sock.pipe(up)
    })
    up.on('error', (e) => {
      console.warn(`deck egress: ${req.url}: ${e.message}`)
      sock.destroy()
    })
    sock.on('close', () => up.destroy())
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    port: server.address().port,
    close: () => {
      server.closeAllConnections?.()
      server.close()
    },
  }
}
