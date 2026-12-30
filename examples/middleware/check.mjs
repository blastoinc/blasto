// Build the public Worker in a fresh folder. All requests stay in this process.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { withUnits } from './units.mjs'

const site = 'https://weather.example.test'
const other = 'https://other.example.test'
const cookie = '__Host-temperature-unit'
const reading = '/temperature?celsius=20'
const choice = '/units?fahrenheit=1'
const request = (path, method = 'GET', headers = {}) => new Request(site + path, { method, headers })

async function check(routes, cors) {
  const app = withUnits(routes)
  const get = value => app.fetch(request(reading, 'GET', value ? { Cookie: value } : {}))
  const choose = path => app.fetch(request(path, 'POST', { Origin: site }))
  assert.equal((await get()).headers.get('Temperature-Unit'), 'celsius')

  // Carry only the name/value pair between requests, as a browser would.
  const saved = await choose(choice)
  const set = saved.headers.get('Set-Cookie')
  assert.equal(set, cookie + '=fahrenheit; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800')
  assert.equal(saved.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(await saved.json(), { unit: 'fahrenheit' })
  const pair = set.split(';')[0]
  const response = await get('theme=light; ' + pair)
  const unit = response.headers.get('Temperature-Unit')
  assert.equal(unit, 'fahrenheit')
  assert.equal(response.headers.get('Vary'), cors ? 'Origin, Cookie' : 'Cookie')
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.equal(response.headers.get('Set-Cookie'), null)
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff')
  const { reading: values } = await response.json()
  assert.deepEqual(values, { celsius: 20, fahrenheit: 68 })
  assert.equal(values[unit], 68)
  const reset = await choose('/units?fahrenheit=0')
  assert.equal(reset.headers.get('Set-Cookie').split(';')[0], cookie + '=celsius')

  for (const input of [
    '', 'other=' + pair, pair + '; ' + pair, cookie + '=celsius; ' + pair,
    pair + '; ' + cookie + '=bad', pair + '; broken', pair + ', theme=light',
    cookie + '="fahrenheit"', cookie + '=%66ahrenheit', cookie + '=Fahrenheit',
    pair + '; theme=' + 'x'.repeat(1024), 'a=b; '.repeat(16) + pair,
  ]) {
    const reply = await get(input)
    assert.equal(reply.headers.get('Temperature-Unit'), 'celsius')
    assert.equal(reply.headers.has('Set-Cookie'), false)
  }

  const shared = await app.fetch(request(reading, 'GET', { Origin: other }))
  assert.equal(shared.headers.get('Access-Control-Allow-Origin'), cors ? other : null)

  // Compare these replies byte-for-byte and header-for-header with the
  // unwrapped Worker, including successful and rejected CORS preflights.
  for (const req of [
    request(choice, 'POST'),
    new Request(site + choice, { method: 'POST', headers: { Origin: site }, body: 'unexpected' }),
    request(choice, 'POST', { Origin: 'null' }),
    request(choice, 'POST', { Origin: other }),
    request(choice, 'OPTIONS', { Origin: other, 'Access-Control-Request-Method': 'POST' }),
    request(choice, 'OPTIONS', { Origin: other, 'Access-Control-Request-Method': 'DELETE' }),
    request(reading, 'GET', { Origin: other, Cookie: pair }),
    request(reading, 'GET', { Origin: other }),
    request('/units?fahrenheit=2', 'POST', { Origin: site }),
    request('/units?fahrenheit=1&fahrenheit=0', 'POST', { Origin: site }),
    request('/temperature?celsius=101', 'GET', { Cookie: pair }),
    request(choice), request(reading, 'HEAD'), request('/missing'),
    new Request('http://localhost' + choice, { method: 'POST', headers: { Origin: 'http://localhost' } }),
  ]) {
    const expected = await routes.fetch(req.clone())
    const actual = await app.fetch(req)
    assert.equal(actual.status, expected.status)
    assert.deepEqual([...actual.headers], [...expected.headers])
    assert.equal(await actual.text(), await expected.text())
  }
}

const folder = mkdtempSync(join(tmpdir(), 'blasto-units-'))
try {
  const source = fileURLToPath(new URL('./temperature.blasto', import.meta.url))
  for (const cors of [false, true]) {
    const out = join(folder, cors ? 'shared' : 'public')
    execFileSync(resolve(process.argv[2]), ['build', source, '--emit=worker',
      '--expect-get', '/temperature', '--expect-route', 'POST', '/units',
      ...(cors ? ['--cors-origin', other] : []), '-o', out], { cwd: folder, stdio: 'inherit' })

    // Model the Worker's static Wasm import just for this generated file.
    const wasm = pathToFileURL(join(out, 'program.wasm')).href
    const hooks = registerHooks({
      load(url, context, next) {
        if (url !== wasm) return next(url, context)
        return { format: 'module', shortCircuit: true, source:
          `import { readFileSync } from 'node:fs'
           export default new WebAssembly.Module(readFileSync(new URL(import.meta.url)))` }
      },
    })
    try {
      const routes = await import(pathToFileURL(join(out, 'worker.mjs')))
      await check(routes.default, cors)
    } finally {
      hooks.deregister()
    }
  }
  console.log('20 °C → 68 °F. Preference, cookie, CORS and error checks passed.')
} finally {
  rmSync(folder, { recursive: true, force: true })
}
