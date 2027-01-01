import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { loadCard, writeCard } from './ollama.mjs'

const card = await loadCard()
const part = response => JSON.stringify({ response, done: false }) + '\n'
const finish = JSON.stringify({ response: '', done: true, done_reason: 'stop' }) + '\n'

// This fixture always uses an ephemeral IPv4 loopback port. Never contact
// an installed model, even if one is running on its normal port.
async function fixture(t, send) {
  const calls = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const piece of req.setEncoding('utf8')) body += piece
    calls.push([req.method, req.url, JSON.parse(body)])
    send(res)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const port = server.address().port
  const run = (update = () => {}, signal = AbortSignal.timeout(5000)) =>
    writeCard({ card, model: 'tea:small', port, update, signal })
  return { port, run, calls }
}

test('show a draft before the next record, including a split UTF-8 character', async t => {
  const drafts = []
  let reply
  const { run, calls } = await fixture(t, res => {
    reply = res
    const bytes = Buffer.from(part('Thé '))
    const split = bytes.indexOf('é') + 1
    res.write(bytes.subarray(0, split))
    setImmediate(() => res.write(bytes.subarray(split)))
  })
  const result = await run(draft => {
    drafts.push(draft.text)
    if (drafts.length === 1) reply.end(part('en ') + part('trois minutes.') + finish)
  })
  assert.deepEqual(drafts, ['Thé ', 'Thé en ', 'Thé en trois minutes.'])
  assert.deepEqual(result, { text: 'Thé en trois minutes.', error: '' })
  const [[method, url, body]] = calls
  assert.deepEqual([method, url, body.model, body.stream], ['POST', '/api/generate', 'tea:small', true])
  assert.equal(body.options.num_predict, 48)
  assert.match(body.prompt, /tea/)
})

test('a complete character can cross reads within one JSON record', async t => {
  const { run } = await fixture(t, res => {
    res.write('{"response":"Hot \\ud83c')
    setImmediate(() => res.end('\\udf75.","done":true,"done_reason":"stop"}\n'))
  })
  const drafts = []
  const result = await run(draft => drafts.push(draft.text))
  assert.deepEqual(drafts, ['Hot 🍵.'])
  assert.deepEqual(result, { text: 'Hot 🍵.', error: '' })
})

test('do not replace an incomplete character in a draft or final card', async t => {
  const replies = [
    part('\ud83c.') + finish,
    part('\udf75.') + finish,
    part('\ud83c') + part('\udf75.') + finish,
    JSON.stringify({ response: '\ud83c.', done: true, done_reason: 'stop' }) + '\n',
  ]
  const { run } = await fixture(t, res => res.end(part('Hot ') + replies.shift()))
  while (replies.length) {
    const drafts = []
    await assert.rejects(run(draft => drafts.push(draft.text)), /complete Unicode token/)
    assert.deepEqual(drafts, ['Hot '])
  }
})

test('reject a broken character without waiting for the server to finish', { timeout: 10000 }, async t => {
  const closed = Promise.withResolvers()
  const { run } = await fixture(t, res => {
    res.once('close', closed.resolve)
    res.write(part('\ud83c'))
  })
  await assert.rejects(run(() => assert.fail('unexpected draft')), /complete Unicode token/)
  await closed.promise
})

test('abort closes a stalled connection and keeps later drafts out', { timeout: 10000 }, async t => {
  const closed = Promise.withResolvers()
  const controller = new AbortController()
  const { run } = await fixture(t, res => {
    res.once('close', closed.resolve)
    res.write(part('Tea'))
  })
  let count = 0
  await assert.rejects(run(() => { count++; controller.abort() }, controller.signal), { name: 'AbortError' })
  await closed.promise
  assert.equal(count, 1)
})

test('abort also closes a connection waiting for its first record', { timeout: 10000 }, async t => {
  const closed = Promise.withResolvers()
  const controller = new AbortController()
  const { run } = await fixture(t, res => {
    res.once('close', closed.resolve)
    controller.abort()
  })
  await assert.rejects(run(() => assert.fail('unexpected draft'), controller.signal), { name: 'AbortError' })
  await closed.promise
})

test('a rejected draft closes the stream without displaying it', { timeout: 10000 }, async t => {
  const closed = Promise.withResolvers()
  const { run } = await fixture(t, res => {
    res.once('close', closed.resolve)
    res.write(part('x'.repeat(41)))
  })
  const result = await run(() => assert.fail('oversized draft'))
  assert.equal(result.error, 'That answer is too long for a card.')
  await closed.promise
})

test('keep drafts with no stop reason and the last words on the stop line', async t => {
  const { run } = await fixture(t, res => res.end(
    part('Tea ') +
    '{"response":"takes ","done":false,"done_reason":null}\n' +
    '{"response":"three ","done":false,"done_reason":""}\n' +
    '{"response":"minutes.","done":true,"done_reason":"stop"}\n'
  ))
  const drafts = []
  const result = await run(draft => drafts.push(draft.text))
  assert.deepEqual(drafts, ['Tea ', 'Tea takes ', 'Tea takes three ', 'Tea takes three minutes.'])
  assert.deepEqual(result, { text: 'Tea takes three minutes.', error: '' })
})

test('a later stop cannot rescue a draft with a stop reason', async t => {
  const reasons = ['length', 'stop', 'other', false, 0]
  const { run } = await fixture(t, res => {
    const bad = { response: 'minutes.', done: false, done_reason: reasons.shift() }
    res.end(part('Three ') + JSON.stringify(bad) + '\n' + finish)
  })
  while (reasons.length) {
    const drafts = []
    await assert.rejects(run(draft => drafts.push(draft.text)), /Incomplete reply/)
    assert.deepEqual(drafts, ['Three '])
  }
})

test('close a stalled stream when even an empty draft claims a stop', { timeout: 10000 }, async t => {
  const closed = Promise.withResolvers()
  const { run } = await fixture(t, res => {
    res.once('close', closed.resolve)
    res.write('{"response":"","done":false,"done_reason":"stop"}\n')
  })
  await assert.rejects(run(() => assert.fail('unexpected draft')), /Incomplete reply/)
  await closed.promise
})

test('a normal stop still checks the final punctuation', async t => {
  const { run } = await fixture(t, res => res.end(part('Tea') + finish))
  assert.equal((await run()).error, 'The answer is incomplete.')
})

test('reject incomplete and malformed replies and never follow redirects', async t => {
  const replies = [
    part('Tea.'), '{broken}\n', '{"error":"failed"}\n', part(3), part('\u001b[31m'),
    Buffer.from([0xff, 0x0a]), 'x'.repeat(65537),
    part('Tea.') + finish.replace('stop', 'length'),
  ]
  const { run, calls } = await fixture(t, res => {
    if (replies.length) res.end(replies.shift())
    else res.writeHead(307, { Location: '/elsewhere' }).end()
  })
  const count = replies.length + 1
  for (let i = 0; i < count; i++) await assert.rejects(run())
  assert.equal(calls.length, count)
  assert.ok(calls.every(([, url]) => url === '/api/generate'))
})

test('reject invalid settings before a request', async () => {
  for (const [port, model] of [[0, 'tea'], [65536, 'tea'], [11434, 'tea:cloud'], [11434, '']]) {
    await assert.rejects(writeCard({ model, port }), /Choose a local model/)
  }
})

test('the command prints a final card', async t => {
  const { port } = await fixture(t, res => res.end(part('Three ') + part('minutes.') + finish))
  const file = fileURLToPath(new URL('./ollama.mjs', import.meta.url))
  const { stdout } = await promisify(execFile)(process.execPath, [file, 'tea:small', String(port)], { timeout: 120000 })
  assert.equal(stdout, 'Draft "Three "\nDraft "Three minutes."\nCard "Three minutes."\n')
})
