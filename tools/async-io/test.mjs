import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { fetchPrices, HttpError } from './index.mjs'
import { loadReview, openFeed } from './local.mjs'

const review = await loadReview()
const headers = { 'Content-Type': 'text/plain; charset=utf-8' }

async function feed(t, serve) {
  const server = await openFeed(serve)
  t.after(() => server.close())
  return server
}

// Check the real request socket *before* the test harness closes the server.
async function interrupted(server) {
  assert.equal((await server.disconnected).interrupted, true)
}

const limits = { timeout: 20000 }

test('stream two prices across a partial row and wait for a slow consumer', limits, async t => {
  let response, request
  const { port } = await feed(t, (res, req) => {
    response = res
    request = req
    res.writeHead(200, headers)
    res.write('125\n2')
  })
  const totals = []
  let busy = false
  const result = await fetchPrices({
    port, review,
    async onProgress(draft) {
      assert.equal(busy, false)
      busy = true
      totals.push(draft.cents)
      if (draft.items === 1) response.end('50\n')
      await setImmediate()
      busy = false
    },
  })
  assert.deepEqual(totals, [125, 375])
  assert.deepEqual(result, { items: 2, cents: 375, error: '' })
  assert.equal(request.headers.authorization, undefined)
  assert.equal(request.headers.cookie, undefined)
})

for (const phase of ['headers', 'body', 'update']) {
  test(`abort an active request while waiting for ${phase}`, limits, async t => {
    const controller = new AbortController()
    const ready = Promise.withResolvers()
    const server = await feed(t, res => {
      if (phase === 'headers') return ready.resolve()
      res.writeHead(200, headers)
      res.write('125\n')
    })
    const totals = []
    const request = fetchPrices({
      port: server.port, review, signal: controller.signal,
      onProgress(value, signal) {
        totals.push(value.cents)
        ready.resolve()
        if (phase === 'update') {
          return new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }))
        }
      },
    })
    const cancelled = assert.rejects(request, reason => reason === controller.signal.reason)
    await ready.promise
    await setImmediate()
    controller.abort()
    await cancelled
    await interrupted(server)
    assert.deepEqual(totals, phase === 'headers' ? [] : [125])
  })
}

test('a deadline interrupts a stalled response without aborting its caller', limits, async t => {
  const controller = new AbortController()
  const server = await feed(t, res => {
    res.writeHead(200, headers)
    res.write('50\n')
  })
  const totals = []
  await assert.rejects(fetchPrices({
    port: server.port, review, signal: controller.signal, timeoutMs: 1500,
    onProgress(value) { totals.push(value.cents) },
  }), { name: 'TimeoutError' })
  assert.equal(controller.signal.aborted, false)
  assert.deepEqual(totals, [50])
  await interrupted(server)
})

for (const [name, status, meta, bytes, failure] of [
  ['HTTP error', 503, headers, 'busy', error => error instanceof HttpError && error.status === 503],
  ['wrong media type', 200, { 'Content-Type': 'application/json' }, '42', TypeError],
  ['bad encoding', 200, headers, Buffer.from([255]), TypeError],
  ['malformed price', 200, headers, '1.25\n', SyntaxError],
  ['too many prices', 200, headers, '1\n'.repeat(33), SyntaxError],
  ['declared size', 200, { ...headers, 'Content-Length': '4097' }, '1', RangeError],
  ['streamed size', 200, headers, '0'.repeat(4097), RangeError],
]) {
  test(`reject ${name} and interrupt the unfinished stream`, limits, async t => {
    const server = await feed(t, res => {
      res.writeHead(status, meta)
      res.write(bytes)
    })
    await assert.rejects(fetchPrices({ port: server.port, review }), failure)
    await interrupted(server)
  })
}

test('accept the full Wasm string limit and reject an extra byte before review', limits, async t => {
  for (const length of [4096, 4097]) {
    const text = '0'.repeat(length - 2) + '1\n'
    const { port } = await feed(t, res => {
      res.writeHead(200, headers)
      res.write(text.slice(0, 2048))
      res.end(text.slice(2048))
    })
    let largest = 0
    const request = fetchPrices({ port, review(value, done) {
      largest = Math.max(largest, Buffer.byteLength(value))
      return review(value, done)
    } })
    if (length === 4096) {
      assert.deepEqual(await request, { items: 1, cents: 1, error: '' })
    } else {
      await assert.rejects(request, /Price list too large/)
    }
    assert.ok(largest <= 4096)
  }
})

test('bound the number of network reads even under the byte limit', limits, async t => {
  // Only send another byte once the consumer saw the previous one.
  let response, reads = 0
  const server = await feed(t, res => {
    response = res
    res.writeHead(200, headers)
    res.write('1')
  })
  await assert.rejects(fetchPrices({
    port: server.port, timeoutMs: 15000,
    review(text, done) {
      if (++reads <= 256) response.write('1')
      else response.end('\n')
      return review(text, done)
    },
  }), RangeError)
  assert.equal(reads, 256)
  await interrupted(server)
})

test('reject truncated lists, failed requests and redirects', limits, async t => {
  for (const [serve, error] of [
    [res => res.writeHead(200, headers).end('125\n25'), SyntaxError],
    [res => res.destroy(), TypeError],
    [res => res.writeHead(302, { Location: '/prices' }).end(), TypeError],
  ]) {
    let calls = 0
    const { port } = await feed(t, res => {
      calls++
      serve(res)
    })
    await assert.rejects(fetchPrices({ port, review }), error)
    assert.equal(calls, 1)
  }
})

test('reject invalid options and cancellation before sending', limits, async t => {
  let requests = 0
  const { port } = await feed(t, res => { requests++; res.end() })
  for (const options of [{ port: 0 }, { port: '1234' }, { port, timeoutMs: 0 }, { port, timeoutMs: 60001 }]) {
    await assert.rejects(fetchPrices({ ...options, review }), RangeError)
  }
  await assert.rejects(fetchPrices({ port, review, signal: AbortSignal.abort() }), { name: 'AbortError' })
  assert.equal(requests, 0)
})
