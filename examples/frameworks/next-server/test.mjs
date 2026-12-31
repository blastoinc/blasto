import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import test from 'node:test'
import next from 'next'

test('trace the Blasto files on the server and keep them out of client assets', () => {
  // A deployment needs the package beside the server bundle. The browser
  // should never receive the module or have to calculate the result.
  const trace = JSON.parse(readFileSync('next-server/.next/server/app/page.js.nft.json', 'utf8'))
  for (const file of ['node.mjs', 'blasto.mjs', 'program.wasm']) {
    assert.ok(trace.files.some(path => path.endsWith('/@tour/seating/' + file)), file)
  }
  const assets = 'next-server/.next/static'
  for (const file of readdirSync(assets, { recursive: true })) {
    assert.ok(!file.endsWith('.wasm'), file)
    if (file.endsWith('.js')) {
      assert.doesNotMatch(readFileSync(assets + '/' + file, 'utf8'), /@tour\/seating|blasto\.browser\.v1/)
    }
  }
})

test('return the seating result in HTML and React Server Component responses', { timeout: 60_000 }, async () => {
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
    const counts = [1, 5, 4, 8]
    assert.deepEqual(await Promise.all(counts.map(n => result('?guests=' + n))),
      ['One row', 'Two rows', 'One row', 'Two rows'])
    for (const value of ['', '0', '9', '2.5', '5x', '5&guests=6']) {
      assert.equal(await result('?guests=' + value), 'Enter one number from 1 to 8.')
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
