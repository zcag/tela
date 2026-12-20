// node --test deck/egress.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import { startEgressProxy } from './egress.mjs'

const serve = (host) =>
  new Promise((resolve) => {
    const s = http.createServer((_q, r) => r.end('ok')).listen(0, host, () => resolve(s))
  })

// viaProxy sends one plain-HTTP request through the proxy, like Chromium does.
const viaProxy = (proxyPort, url) =>
  new Promise((resolve, reject) => {
    const u = new URL(url)
    http
      .get({ host: '127.0.0.1', port: proxyPort, path: url, headers: { host: u.host } }, (r) => {
        r.resume()
        r.on('end', () => resolve(r.statusCode))
      })
      .on('error', reject)
  })

// tunnel opens a CONNECT tunnel (https, ws) and returns the proxy's status line.
const tunnel = (proxyPort, target) =>
  new Promise((resolve) => {
    const s = net.connect(proxyPort, '127.0.0.1', () => s.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`))
    s.once('data', (d) => {
      resolve(d.toString().split('\r\n')[0])
      s.destroy()
    })
  })

test('loopback is pinned to the first port asked for (the export dev server)', async () => {
  const own = await serve('::1')
  const other = await serve('127.0.0.1')
  const proxy = await startEgressProxy()
  try {
    assert.equal(await viaProxy(proxy.port, `http://localhost:${own.address().port}/`), 200, 'own dev server, reachable on ::1 alone')
    assert.equal(await viaProxy(proxy.port, `http://127.0.0.1:${other.address().port}/`), 403, 'another loopback service')
    assert.match(await tunnel(proxy.port, `localhost:${other.address().port}`), / 403 /)
  } finally {
    proxy.close()
    own.close()
    other.close()
  }
})

test('private, link-local and mapped addresses are refused', async () => {
  const proxy = await startEgressProxy()
  try {
    await viaProxy(proxy.port, 'http://localhost:1/')
    for (const url of ['http://10.0.0.1/', 'http://169.254.169.254/latest/meta-data/', 'http://192.168.1.1/', 'http://[::ffff:10.0.0.1]/', 'http://[fd00::1]/']) {
      assert.equal(await viaProxy(proxy.port, url), 403, url)
    }
    assert.match(await tunnel(proxy.port, '172.16.0.1:443'), / 403 /)
  } finally {
    proxy.close()
  }
})

test('public hosts pass', async (t) => {
  const proxy = await startEgressProxy()
  try {
    const line = await tunnel(proxy.port, 'example.com:443')
    assert.doesNotMatch(line, / 403 /, 'a public host was refused')
    if (!/ 200 /.test(line)) t.skip(`no internet here (${line})`)
  } finally {
    proxy.close()
  }
})
