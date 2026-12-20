// Build isolation. Every `slidev build` / `slidev export` compiles a deck, and a
// deck can read files at build time (import.meta.glob, `<<<` snippets, `src:`
// frontmatter, template asset URLs). Run next to each other they read each other's
// sources, and run as the sidecar they read every cached build and render. So each
// run gets:
//
//   - its own directory under work/, named randomly (work/ itself is 0711: it can
//     be traversed into but not listed), holding only that deck and the setup file;
//   - a separate unprivileged user (DECK_BUILD_USER="uid:gid"), with a minimal
//     environment, who cannot read spa/, d/ or anyone else's run directory;
//   - for exports, Chromium behind the egress guard (egress.mjs).
//
// The sidecar moves the outputs into the cache itself. Dropping to the build user
// needs root; elsewhere (local dev) runs are still split into their own
// directories, but the same-user caveat is logged once at startup.

import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmod, chown, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { startEgressProxy } from './egress.mjs'

const exec = promisify(execFile)
const require = createRequire(import.meta.url)

export function createIsolation({ root, cache, slidev, setupMain }) {
  const work = join(cache, 'work')
  const bin = join(cache, 'bin')
  const chromeWrapper = join(bin, 'chrome-egress.sh')
  const [uid, gid] = (process.env.DECK_BUILD_USER || '').split(':').map(Number)
  const dropPrivileges = process.getuid?.() === 0 && Number.isInteger(uid) && Number.isInteger(gid)

  async function prepare(privateDirs) {
    await mkdir(work, { recursive: true })
    await mkdir(bin, { recursive: true })
    await writeFile(chromeWrapper, `#!/bin/sh
exec "$TELA_CHROME" --proxy-server="http://$TELA_EGRESS_PROXY" --proxy-bypass-list="<-loopback>" --force-webrtc-ip-handling-policy=disable_non_proxied_udp "$@"
`)
    await chmod(chromeWrapper, 0o755)
    for (const d of privateDirs) await mkdir(d, { recursive: true })
    if (!dropPrivileges) {
      console.warn('deck: not root or DECK_BUILD_USER unset, so builds run as the sidecar user (no cross-deck file isolation)')
      return
    }
    await chmod(cache, 0o711)
    await chmod(work, 0o711)
    await chmod(bin, 0o755)
    for (const d of privateDirs) await chmod(d, 0o700)
  }

  // run(args, { md, timeout, egress }) runs Slidev on `md` in a fresh run directory
  // as the build user. args(dir) builds the CLI args; outputs go under dir. The
  // caller moves what it needs out, then calls the returned cleanup().
  async function run(args, { md, timeout, egress = false }) {
    const dir = join(work, randomBytes(16).toString('hex'))
    await mkdir(join(dir, 'setup'), { recursive: true, mode: 0o700 })
    await mkdir(join(dir, 'tmp'))
    await writeFile(join(dir, 'slides.md'), md)
    await writeFile(join(dir, 'setup', 'main.mjs'), setupMain)
    // Vite's dependency cache defaults into the app's node_modules, which the build
    // user cannot (and must not) write: one shared writable cache would let a run
    // plant files another run loads.
    await writeFile(join(dir, 'vite.config.mjs'), `export default { cacheDir: ${JSON.stringify(join(dir, '.vite'))} }\n`)
    if (dropPrivileges) await chownTree(dir, uid, gid)
    const env = {
      PATH: process.env.PATH,
      HOME: dir,
      TMPDIR: join(dir, 'tmp'),
      PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH || '',
    }
    const argv = args(dir)
    let proxy
    if (egress) {
      proxy = await startEgressProxy()
      env.TELA_CHROME = require('playwright-chromium').chromium.executablePath()
      env.TELA_EGRESS_PROXY = `127.0.0.1:${proxy.port}`
      argv.push('--executable-path', chromeWrapper)
    }
    const cleanup = () => rm(dir, { recursive: true, force: true })
    try {
      await exec(slidev, argv, {
        cwd: root, env, timeout, maxBuffer: 1 << 24, ...(dropPrivileges ? { uid, gid } : {}),
      })
    } catch (err) {
      await cleanup()
      throw err
    } finally {
      proxy?.close()
    }
    return { dir, cleanup }
  }

  return { prepare, run, work }
}

async function chownTree(p, uid, gid) {
  await chown(p, uid, gid)
  for (const e of await readdir(p, { withFileTypes: true })) {
    const c = join(p, e.name)
    if (e.isDirectory()) await chownTree(c, uid, gid)
    else await chown(c, uid, gid)
  }
}

// moveInto moves every file of src into dest (created if missing), replacing any
// file of the same name. Used to land a run's outputs in the cache.
export async function moveInto(src, dest) {
  await mkdir(dest, { recursive: true })
  for (const name of await readdir(src)) await rename(join(src, name), join(dest, name))
}
