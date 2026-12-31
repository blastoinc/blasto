// Drive an owner-started safaridriver. No browser preferences or driver settings change.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { join, extname } from 'node:path'
import { json } from 'node:stream/consumers'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const starters = { react: 'dist', vue: 'dist', svelte: 'dist', next: 'out' }
const additional = { angular: 'dist/browser', astro: 'dist', solid: 'dist', nuxt: '.output/public' }

const types = new Map([
  ['.js', 'text/javascript'], ['.css', 'text/css'], ['.wasm', 'application/wasm'],
])

// Snapshot only the production entry and static assets. A request never supplies
// a filesystem path, and a missing Wasm response never changes a build on disk.
function production(root, app, output) {
  let dir = root
  for (const part of [app, ...output.split('/')]) {
    dir = join(dir, part)
    if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error('Expected a production directory at ' + dir + '. Run npm run build in ' + root)
    }
  }
  const files = new Map()
  function collect(folder, prefix) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const name = prefix + '/' + entry.name
      const path = join(folder, entry.name)
      if (entry.isDirectory()) {
        collect(path, name)
      } else if (entry.isFile()) {
        let type = name === '/index.html' ? 'text/html' : types.get(extname(name))
        if (app === 'nuxt' && (name === '/_payload.json' || name === '/_nuxt/builds/latest.json' ||
            /^\/_nuxt\/builds\/meta\/[\w-]+\.json$/.test(name))) {
          type = 'application/json'
        }
        if (type) files.set(name === '/index.html' ? '/' : name, [type, readFileSync(path)])
      }
    }
  }
  collect(dir, '')
  if (!files.has('/') || ![...files.keys()].some(name => name.endsWith('.wasm'))) {
    throw new Error('Missing index.html or Wasm in ' + dir)
  }
  return files
}

async function command(port, method, path, body, signal) {
  const timeout = AbortSignal.timeout(45000)
  const req = request({
    hostname: '127.0.0.1', port, path, method, agent: false,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
  })
  const response = once(req, 'response')
  req.end(JSON.stringify(body))
  const [res] = await response
  const { value } = await json(res)
  if (res.statusCode !== 200 || value?.error) {
    throw new Error(method + ' ' + path + ' failed: ' + (value?.message ?? res.statusCode))
  }
  return value
}

async function session(port, origin, site, signal) {
  const { sessionId, capabilities } = await command(port, 'POST', '/session', {
    capabilities: { alwaysMatch: { browserName: 'safari', platformName: 'mac' } },
  })
  assert.match(sessionId, /^[\w-]+$/)
  const base = '/session/' + sessionId
  const post = (path, body) => command(port, 'POST', base + path, body, signal)
  try {
    assert.match(capabilities.browserName, /^safari$/i)
    assert.match(capabilities.platformName, /^mac(?:os| os x)?$/i)
    await post('/url', { url: origin + '/' })
    async function expect(count, rows) {
      const expected = count === null ? { rows, disabled: true }
        : { rows, disabled: false, value: String(count), label: 'Guests: ' + count }
      const until = Date.now() + 15000
      let actual
      do {
        // Read state only. Real WebDriver keys drive the range control.
        actual = await post('/execute/sync', {
          script: `
            const slider = document.querySelector('input#guests[type=range]')
            const label = document.querySelector('label[for=guests]')
            const output = document.querySelector('output')
            if (!slider || !label || !output) return null
            const rows = output.innerText.trim()
            return slider.disabled ? { rows, disabled: true }
              : { rows, disabled: false, value: slider.value, label: label.innerText.trim() }
          `,
          args: [],
        })
        if (isDeepStrictEqual(actual, expected)) break
        await wait(100, undefined, { signal })
      } while (Date.now() < until)
      assert.deepEqual(actual, expected)
    }

    await expect(4, 'One row')
    const slider = await post('/element', { using: 'css selector', value: '#guests' })
    const id = slider['element-6066-11e4-a52e-4f735466cecf']
    assert.ok(typeof id === 'string' && id && id !== '.' && id !== '..')
    for (const [text, count, rows] of [
      ['\uE014', 5, 'Two rows'], // Right
      ['\uE010', 8, 'Two rows'], // End
      ['\uE011', 1, 'One row'],  // Home
    ]) {
      await post('/element/' + encodeURIComponent(id) + '/value', { text })
      await expect(count, rows)
    }
    site.missing = true
    await post('/refresh', {})
    await expect(null, 'Could not load seating.')
    site.missing = false
    await post('/refresh', {})
    await expect(4, 'One row')
    assert.deepEqual(site.wasm, [200, 404, 200])
    return capabilities.browserVersion
  } finally {
    await command(port, 'DELETE', base)
  }
}

export async function check(root, port, { signal, more = false } = {}) {
  const builds = Object.entries(more ? additional : starters)
    .map(([app, output]) => [app, production(root, app, output)])
  for (const [app, files] of builds) {
    signal?.throwIfAborted()
    const site = { missing: false, wasm: [] }
    const server = createServer((req, res) => {
      const file = files.get(req.url.split('?')[0])
      if (req.method !== 'GET' || req.headers.host !== host || !file) {
        res.writeHead(404).end()
        return
      }
      const [type, bytes] = file
      const wasm = type === 'application/wasm'
      const status = wasm && site.missing ? 404 : 200
      if (wasm) site.wasm.push(status)
      res.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': status === 404 ? 'text/plain' : type })
      res.end(status === 404 ? 'Missing' : bytes)
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const host = '127.0.0.1:' + server.address().port
    try {
      const version = await session(port, 'http://' + host, site, signal)
      console.log(app + ' passed seating, missing Wasm and recovery checks on ' + version)
    } finally {
      server.close()
      server.closeAllConnections()
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const more = process.argv[3] === '--more'
  if (process.platform !== 'darwin' || process.argv[2] !== '--safari' || process.argv.length !== (more ? 4 : 3)) {
    throw new Error('On macOS, start safaridriver -p 4444 and run node safari/check.mjs --safari')
  }
  const stop = new AbortController()
  process.once('SIGINT', () => stop.abort())
  process.once('SIGTERM', () => stop.abort())
  const root = join(import.meta.dirname, '../..', more ? 'web-more' : 'frameworks')
  await check(root, 4444, { signal: stop.signal, more })
}
