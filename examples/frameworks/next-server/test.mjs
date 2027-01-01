import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync, readdirSync } from 'node:fs'
import { cp, mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import test from 'node:test'
import next from 'next'

test('trace the Blasto files on the server and keep them out of client assets', () => {
  // A deployment needs the package beside the server bundle. The browser
  // should never receive the module or have to calculate the result.
  for (const entry of ['page', 'api/seating/route']) {
    const trace = JSON.parse(readFileSync('next-server/.next/server/app/' + entry + '.js.nft.json', 'utf8'))
    for (const file of ['node.mjs', 'blasto.mjs', 'program.wasm']) {
      assert.ok(trace.files.some(path => path.endsWith('/@tour/seating/' + file)), entry + ' ' + file)
    }
  }
  const assets = 'next-server/.next/static'
  for (const file of readdirSync(assets, { recursive: true })) {
    assert.ok(!file.endsWith('.wasm'), file)
    if (file.endsWith('.js')) {
      assert.doesNotMatch(readFileSync(assets + '/' + file, 'utf8'), /@tour\/seating|blasto\.browser\.v1/)
    }
  }
})

async function checkApi(origin, query, status, expected) {
  const response = await fetch(new URL('/api/seating' + query, origin))
  assert.equal(response.status, status, query || 'default')
  assert.match(response.headers.get('content-type'), /^application\/json/)
  assert.match(response.headers.get('cache-control'), /\bno-store\b/)
  assert.deepEqual(await response.json(), expected)
}

test('return the seating result in HTML, JSON and React Server Component responses', { timeout: 60_000 }, async () => {
  const app = next({ dev: false, dir: 'next-server' })
  await app.prepare()
  const server = createServer(app.getRequestHandler())
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const url = 'http://127.0.0.1:' + server.address().port + '/'
    async function result(query) {
      const response = await fetch(url + query)
      assert.equal(response.status, 200)
      const html = await response.text()
      assert.doesNotMatch(html, /program\.wasm|@tour\/seating/)
      return html.match(/<output[^>]*>([^<]+)<\/output>/)?.[1]
    }
    assert.equal(await result(''), 'One row')
    await checkApi(url, '', 200, { guests: 4, rows: 'One row' })
    const counts = [1, 5, 4, 8]
    assert.deepEqual(await Promise.all(counts.map(n => result('?guests=' + n))),
      ['One row', 'Two rows', 'One row', 'Two rows'])
    await Promise.all(Array.from({ length: 8 }, (_, i) => checkApi(url, '?guests=' + (i + 1), 200,
      { guests: i + 1, rows: i < 4 ? 'One row' : 'Two rows' })))
    for (const value of ['', '0', '9', '2.5', '5x', '04', '5&guests=6', '5&guests=5']) {
      assert.equal(await result('?guests=' + value), 'Enter one number from 1 to 8.')
      await checkApi(url, '?guests=' + value, 400, { error: 'Enter one number from 1 to 8.' })
    }
    const flight = await fetch(url + '?guests=5', { headers: { RSC: '1' } })
    assert.equal(flight.status, 200)
    assert.match(flight.headers.get('content-type'), /^text\/x-component/)
    const payload = await flight.text()
    assert.match(payload, /Two rows/)
    assert.doesNotMatch(payload, /program\.wasm|@tour\/seating/)
  } finally {
    server.close()
    await app.close()
  }
})

test('keep the form usable until the server can load the seating rule', { timeout: 60_000 }, async t => {
  // Remove the module only in a private copy, before the first valid request.
  const dir = await mkdtemp(resolve('.build-retry-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  await cp('next-server/.next', join(dir, '.next'), {
    recursive: true,
    // Turbopack links to the kit with a relative path. Resolving that link
    // during the copy would keep serving the original, healthy package.
    verbatimSymlinks: true,
    filter: path => path !== join('next-server', '.next', 'cache'),
  })
  const kit = 'node_modules/@tour/seating'
  await cp(join('next-server', kit), join(dir, kit), { recursive: true })
  const wasm = join(dir, kit, 'program.wasm')
  const bytes = await readFile(wasm)
  await unlink(wasm)
  assert.deepEqual(await readFile(join('next-server', kit, 'program.wasm')), bytes)

  const app = next({ dev: false, dir })
  await app.prepare()
  const server = createServer(app.getRequestHandler())
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = 'http://127.0.0.1:' + server.address().port
    const retry = 'Seating unavailable. Try again.'
    async function check(guests, expected, flight = false) {
      const response = await fetch(origin + '/?guests=' + guests, {
        headers: flight ? { RSC: '1' } : {},
      })
      const body = await response.text()
      assert.equal(response.status, 200)
      assert.doesNotMatch(body, /program\.wasm|@tour\/seating|ENOENT|AGFzbQEAAAA/)
      if (flight) {
        assert.match(response.headers.get('content-type'), /^text\/x-component/)
        assert.ok(body.includes(expected))
      } else {
        assert.equal(body.match(/<output[^>]*>([^<]+)<\/output>/)?.[1], expected)
        if (expected === retry) {
          assert.match(body, /<button[^>]*>Check rows<\/button>/)
          assert.equal(body.match(/<input[^>]*value="(\d+)"/)?.[1], String(guests))
        }
      }
    }
    await check(9, 'Enter one number from 1 to 8.')
    await checkApi(origin, '?guests=9', 400, { error: 'Enter one number from 1 to 8.' })
    await checkApi(origin, '?guests=5', 503, { error: retry })
    await Promise.all([check(5, retry), check(2, retry), check(8, retry, true)])
    await writeFile(wasm, 'incomplete')
    await check(5, retry)
    await checkApi(origin, '?guests=5', 503, { error: retry })
    await writeFile(wasm, bytes)
    await checkApi(origin, '?guests=5', 200, { guests: 5, rows: 'Two rows' })
    await Promise.all([check(5, 'Two rows'), check(2, 'One row'), check(8, 'Two rows', true)])
    // A successful load stays available for later requests in this process.
    await unlink(wasm)
    await check(4, 'One row')
    await checkApi(origin, '?guests=4', 200, { guests: 4, rows: 'One row' })
  } finally {
    server.close()
    await app.close()
  }
})
