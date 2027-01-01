import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { writeTimer } from './llama.mjs'
import { loadCard } from './ollama.mjs'

const card = await loadCard()
const event = (delta, reason = null) =>
  'data: ' + JSON.stringify({ choices: [{ index: 0, finish_reason: reason, delta }] }) + '\n\n'
const role = event({ role: 'assistant', content: null })
const text = content => event({ content })
const done = 'data: [DONE]\n\n'
const finish = event({}, 'stop') + done

// A test never starts or contacts a model. Use a fresh local server.
async function fixture(t, respond) {
  const calls = []
  const server = createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req.setEncoding('utf8')) raw += chunk
    calls.push([req.url, req.method, JSON.parse(raw)])
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    respond(res)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const port = server.address().port
  const run = (options = {}) => writeTimer({
    port, minutes: 'three', signal: AbortSignal.timeout(5000), update() {}, card, ...options,
  })
  return { calls, run, port }
}

test('show a draft before the last token, with CRLF split across reads', async t => {
  let reply
  const { run, calls } = await fixture(t, res => {
    reply = res
    const start = (role + text('Three')).replaceAll('\n', '\r\n')
    res.write(start.slice(0, -1))
    setImmediate(() => res.write('\n'))
  })
  const drafts = []
  const result = await run({ update({ text: draft }) {
    drafts.push(draft)
    if (drafts.length === 1) reply.end(event({ content: ' minutes.' }, 'stop') + done)
  } })
  assert.deepEqual(drafts, ['Three', 'Three minutes.'])
  assert.deepEqual(result, { text: 'Three minutes.', error: '' })
  const [[url, method, body]] = calls
  assert.equal(url, '/v1/chat/completions')
  assert.equal(method, 'POST')
  assert.equal(body.stream, true)
  assert.equal(body.max_tokens, 48)
  assert.match(body.messages.at(-1).content, /three minutes/)
})

test('do not accept another label even when the text fits', async t => {
  const { run } = await fixture(t, res => {
    const chunk = Buffer.from(text('Thé.') + finish)
    const split = chunk.indexOf('é') + 1
    res.write(chunk.subarray(0, split))
    setImmediate(() => res.end(chunk.subarray(split)))
  })
  const result = await run({ update: draft => assert.equal(draft.text, 'Thé.') })
  assert.deepEqual(result, { text: '', error: 'The time does not match the label.' })
})

test('require a normal stop and a complete final event', async t => {
  const valid = text('Three minutes.')
  const cases = [
    valid + done, valid + event({}, 'length') + done, valid + event({}, 'stop'),
    valid + finish.trimEnd(), valid + event({}, 'stop') + text('Later') + done,
    role + role + valid + finish, 'data: {broken}\n\n', 'data: {"error":"failed"}\n\n',
    event({ tool_calls: [] }) + valid + finish, text(1) + finish, text('\u001b[0m') + finish,
    text('\ud83c') + text('\udf75.') + finish, text('\udf75.') + finish,
    Buffer.from([0xff, 10, 10]), 'x'.repeat(65537),
  ]
  const { run, calls } = await fixture(t, res => {
    if (cases.length) res.end(cases.shift())
    else res.writeHead(307, { Location: '/somewhere' }).end()
  })
  const count = cases.length + 1
  for (let i = 0; i < count; i++) await assert.rejects(run())
  assert.equal(calls.length, count)
  assert.ok(calls.every(([path]) => path === '/v1/chat/completions'))
})

test('close a stalled response on cancellation or rejection', { timeout: 20000 }, async t => {
  for (const phase of ['headers', 'draft', 'limit']) {
    const closed = Promise.withResolvers()
    const stop = new AbortController()
    const { run } = await fixture(t, res => {
      res.once('close', closed.resolve)
      if (phase === 'headers') stop.abort()
      else res.write(text(phase === 'limit' ? 'x'.repeat(41) : 'Three'))
    })
    let shown = 0
    const job = run({ signal: stop.signal, update() { shown++; stop.abort() } })
    if (phase === 'limit') assert.equal((await job).error, 'That answer is too long for a card.')
    else await assert.rejects(job, { name: 'AbortError' })
    await closed.promise
    assert.equal(shown, phase === 'draft' ? 1 : 0)
  }
})

test('reject unsupported labels and ports before contacting a service', async () => {
  for (const [minutes, port] of [['three', 0], ['three', 65536], ['private', 1234]]) {
    await assert.rejects(writeTimer({ minutes, port }), /sample label/)
  }
})

test('only the completed matching answer gets a Card line', async t => {
  const { port } = await fixture(t, res => res.end(role + text('Five minutes.') + finish))
  const file = fileURLToPath(new URL('./llama.mjs', import.meta.url))
  const run = minutes => promisify(execFile)(process.execPath, [file, String(port), minutes], { timeout: 120000 })
  assert.equal((await run('five')).stdout, 'Draft "Five minutes."\nCard "Five minutes."\n')
  await assert.rejects(run('three'), e => e.code === 1 && !e.stdout.includes('Card ') && /label/.test(e.stderr))
})
