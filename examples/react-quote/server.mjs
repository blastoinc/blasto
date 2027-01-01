import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'
import { build } from 'esbuild'

const compiler = process.env.BLASTO || 'blasto'

// Compile away from the active menu. Serve its replacement only after it listens.
async function openMenu(source, origin) {
  const dir = mkdtempSync(join(tmpdir(), 'react-quote-'))
  let child, closed
  async function close() {
    child?.kill()
    await closed
    rmSync(dir, { recursive: true, force: true })
  }
  try {
    const exe = join(dir, process.platform === 'win32' ? 'menu.exe' : 'menu')
    await promisify(execFile)(compiler, ['build', source, '--emit=server', '--cors-origin', origin,
      '--expect-route', 'GET', '/v1/menu', '--expect-route', 'POST', '/v1/menu',
      '--expect-route', 'POST', '/v2/menu', '--expect-get', '/v2/drinks',
      '--expect-get', '/v2/special', '-o', exe])
    child = spawn(exe, ['--port', '0'], { stdio: ['ignore', 'pipe', 'inherit'] })
    closed = new Promise(resolve => child.once('close', resolve))
    const [line] = await Promise.race([
      once(createInterface({ input: child.stdout }), 'line', { signal: AbortSignal.timeout(30000) }),
      closed.then(() => { throw new Error('Menu server closed before listening') }),
      once(child, 'error').then(([error]) => { throw error }),
    ])
    const api = /^Listening on (http:\/\/127\.0\.0\.1:\d+)$/.exec(line)?.[1]
    if (!api) throw new Error('Expected a loopback menu server')
    return { api, close, closed }
  } catch (error) {
    await close()
    throw error
  }
}

export async function start({ entry = 'app.tsx', source = '../../tools/http-client/menu.blasto', watch = false } = {}) {
  let active, host, origin
  const stopped = Promise.withResolvers()
  const site = createServer((req, res) => {
    let file = active?.files.get(req.url)
    // A reload can arrive between the old HTML and its script request.
    if (!file && watch && active && /^\/app\.js\?\d+$/.test(req.url)) {
      file = ['text/javascript', 'location.reload()']
    }
    if (!file || req.method !== 'GET' || req.headers.host !== host) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, {
      'Content-Type': file[0] + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; connect-src " + active.api +
        (watch ? ' ' + origin : '') + "; base-uri 'none'; frame-ancestors 'none'",
    })
    res.end(file[1])
  })

  async function replace({ entry, source }) {
    const { outputFiles } = await build({
      entryPoints: [entry], bundle: true, write: false, minify: true, jsx: 'automatic',
    })
    const revision = (active?.revision ?? 0) + 1
    const script = watch ? '/app.js?' + revision : '/app.js'
    const files = new Map([
      [script, ['text/javascript', outputFiles[0].contents]],
      ['/style.css', ['text/css', readFileSync('style.css')]],
    ])
    let page = readFileSync('index.html', 'utf8')
    if (watch) {
      page = page.replace('/app.js', script).replace('</head>', '<script defer src="/reload.js"></script></head>')
      files.set('/revision', ['text/plain', String(revision)])
      files.set('/reload.js', ['text/javascript', readFileSync('reload.js')])
    }
    const menu = await openMenu(source, origin)
    files.set('/', ['text/html', page.replace('MENU_ORIGIN', menu.api)])
    const previous = active
    active = { ...menu, revision, files }
    menu.closed.then(() => {
      if (active?.revision === revision) stopped.resolve()
    })
    await previous?.close()
  }

  async function close() {
    site.close()
    site.closeAllConnections()
    await active?.close()
  }
  try {
    site.listen(0, '127.0.0.1')
    await once(site, 'listening')
    host = '127.0.0.1:' + site.address().port
    origin = 'http://' + host
    await replace({ entry, source })
    return { origin, get api() { return active.api }, close, closed: stopped.promise, replace }
  } catch (error) {
    await close()
    throw error
  }
}

export async function run(starting) {
  const stop = new Promise(resolve => {
    process.once('SIGINT', resolve)
    process.once('SIGTERM', resolve)
  })
  const app = await starting
  console.log('Open ' + app.origin + ' for a lunch quote. Press Ctrl+C to stop.')
  await Promise.race([app.closed, stop])
  await app.close()
}

if (import.meta.main) await run(start())
