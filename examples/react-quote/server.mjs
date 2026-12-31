import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { build } from 'esbuild'

const compiler = process.env.BLASTO || 'blasto'

export async function start({ entry = 'app.tsx', source = '../../tools/http-client/menu.blasto' } = {}) {
  const { outputFiles } = await build({
    entryPoints: [entry], bundle: true, write: false, minify: true, jsx: 'automatic',
  })
  const files = new Map([
    ['/app.js', ['text/javascript', outputFiles[0].contents]],
    ['/style.css', ['text/css', readFileSync('style.css')]],
  ])
  const page = readFileSync('index.html', 'utf8')
  const site = createServer((req, res) => {
    const file = files.get(req.url)
    if (!file || req.method !== 'GET' || req.headers.host !== host) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, {
      'Content-Type': file[0] + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; connect-src " + api + "; base-uri 'none'; frame-ancestors 'none'",
    })
    res.end(file[1])
  })
  const dir = mkdtempSync(join(tmpdir(), 'react-quote-'))
  let child, closed, host, api
  async function close() {
    site.close()
    site.closeAllConnections()
    child?.kill()
    await closed
    rmSync(dir, { recursive: true, force: true })
  }
  try {
    site.listen(0, '127.0.0.1')
    await once(site, 'listening')
    host = '127.0.0.1:' + site.address().port
    const origin = 'http://' + host
    const exe = join(dir, process.platform === 'win32' ? 'menu.exe' : 'menu')
    execFileSync(compiler, ['build', source, '--emit=server', '--cors-origin', origin,
      '--expect-route', 'GET', '/v1/menu', '--expect-route', 'POST', '/v1/menu',
      '--expect-route', 'POST', '/v2/menu', '--expect-get', '/v2/drinks', '-o', exe], { stdio: 'inherit' })
    child = spawn(exe, ['--port', '0'], { stdio: ['ignore', 'pipe', 'inherit'] })
    closed = new Promise(resolve => child.once('close', resolve))
    const [line] = await Promise.race([
      once(createInterface({ input: child.stdout }), 'line', { signal: AbortSignal.timeout(30000) }),
      closed.then(() => { throw new Error('Menu server closed before listening') }),
      once(child, 'error').then(([error]) => { throw error }),
    ])
    api = /^Listening on (http:\/\/127\.0\.0\.1:\d+)$/.exec(line)?.[1]
    if (!api) throw new Error('Expected a loopback menu server')
    files.set('/', ['text/html', page.replace('MENU_ORIGIN', api)])
    return { origin, api, close, closed }
  } catch (error) {
    await close()
    throw error
  }
}

export async function run(app) {
  console.log('Open ' + app.origin + ' for a lunch quote. Press Ctrl+C to stop.')
  const stop = new Promise(resolve => {
    process.once('SIGINT', resolve)
    process.once('SIGTERM', resolve)
  })
  await Promise.race([app.closed, stop])
  await app.close()
}

if (import.meta.main) await run(await start())
