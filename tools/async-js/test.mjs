import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { getEventListeners, once } from 'node:events'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { chromium, firefox, webkit } from 'playwright'
import { callHost, streamEvents, streamJsonLines, streamText, streamTokens } from './index.mjs'

const encode = text => new TextEncoder().encode(text)
const review = (text, done) => ({ text, done, error: '' })
const update = () => {}
function reply(...parts) {
  return async () => new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part)
      controller.close()
    },
  })
}

test('abort before or during a host promise and ignore late results', async () => {
  const controller = new AbortController()
  const { signal } = controller
  const started = Promise.withResolvers()
  const late = Promise.withResolvers()
  let calls = 0
  const request = async actual => {
    assert.equal(actual, signal)
    started.resolve()
    return late.promise
  }
  const job = callHost({ signal, request, apply: () => { calls++ } })
  await started.promise
  controller.abort()
  await assert.rejects(job, { name: 'AbortError' })
  late.resolve(5)
  await setImmediate()
  const count = async () => { calls++ }
  await assert.rejects(callHost({ signal, request: count, apply: count }), { name: 'AbortError' })
  assert.equal(calls, 0)
  assert.equal(getEventListeners(signal, 'abort').length, 0)

  const fresh = new AbortController().signal
  const fail = () => { throw new Error('host failed') }
  await assert.rejects(callHost({ signal: fresh, request: fail, apply: count }), /host failed/)
  await assert.rejects(callHost({ signal: fresh, request: async () => 1, apply: fail }), /host failed/)
  assert.equal(getEventListeners(fresh, 'abort').length, 0)
})

test('decode split UTF-8, finish once and reject malformed or excessive input', async () => {
  const signal = new AbortController().signal
  const bytes = encode('🍵.')
  const drafts = []
  const final = await streamText({
    signal, review, open: reply(bytes.slice(0, 2), bytes.slice(2, 4), bytes.slice(4)),
    update(draft) { drafts.push(draft.text) },
  })
  assert.deepEqual(drafts, ['🍵', '🍵.'])
  assert.deepEqual(final, review('🍵.', true))
  assert.deepEqual(await streamText({ signal, open: reply(), review, update }), review('', true))
  for (const open of [reply(bytes.slice(0, 2)), reply('text')]) {
    await assert.rejects(streamText({ signal, open, review, update }), TypeError)
  }
  for (const open of [reply(new Uint8Array(8193)), reply(...Array(257).fill(encode('')))]) {
    await assert.rejects(streamText({ signal, open, review, update }), RangeError)
  }
  assert.equal(getEventListeners(signal, 'abort').length, 0)
})

test('read Node buffers and byte iterators without displaying partial characters', async () => {
  const signal = new AbortController().signal
  const bytes = Buffer.from('🍵 Tea.')
  const parts = [bytes.subarray(0, 2), bytes.subarray(2, 4), bytes.subarray(4)]
  const drafts = []
  const final = await streamText({
    signal, review, open: () => Readable.from(parts),
    update(card) { drafts.push(card.text) },
  })
  assert.deepEqual(final, review('🍵 Tea.', true))
  assert.deepEqual(drafts, ['🍵', '🍵 Tea.'])

  for (const invalid of [[parts[0]], [parts[0], encode('!')], ['Tea'], [new Uint16Array(1)]]) {
    await assert.rejects(streamText({
      signal, review, async *open() { yield* invalid },
      update() { assert.fail('displayed an invalid character') },
    }), TypeError)
  }
  assert.equal(getEventListeners(signal, 'abort').length, 0)
})

test('apply the same reply limits to web streams and async iterators', async () => {
  const spec = JSON.parse(readFileSync('../../spec/examples/stream-reply.blastospec'))
  const signal = new AbortController().signal
  for (const { id, inputs: { bytes, chunks }, expected } of spec.examples) {
    const text = 'a'.repeat(bytes)
    const strings = Array.from({ length: chunks }, (_, i) =>
      text.slice(Math.floor(i * bytes / chunks), Math.floor((i + 1) * bytes / chunks)))
    for (const [stream, parts] of [[streamText, strings.map(encode)], [streamTokens, strings]]) {
      for (const open of [reply(...parts), async function* () { yield* parts }]) {
        const result = stream({ signal, review, open, update })
        if (expected) assert.deepEqual(await result, review(text, true), id)
        else await assert.rejects(result, RangeError, id)
      }
    }
  }
})

const jsonText = options => streamJsonLines({ ...options, decode: value => value })

test('read JSON Lines across every byte split, including a final line without LF', async () => {
  const signal = new AbortController().signal
  const input = encode('{"text":"Hot "}\r\nnull\n{"text":"🍵\\u002e"}')
  for (let i = 0; i <= input.length; i++) {
    const parts = [input.slice(0, i), input.slice(i)]
    for (const open of [reply(...parts), async function* () { yield* parts }]) {
      const seen = []
      const result = await streamJsonLines({
        signal, open, review,
        decode(value) { seen.push(value); return value?.text ?? '' },
        async update(draft) { await setImmediate(); seen.push(draft.text) },
      })
      assert.deepEqual(seen, [{ text: 'Hot ' }, 'Hot ', null, { text: '🍵.' }, 'Hot 🍵.'])
      assert.deepEqual(result, review('Hot 🍵.', true))
    }
  }
})

test('reject broken JSON Lines and bound records, chunks, input and decoded bytes', async () => {
  const signal = new AbortController().signal
  const read = (input, decode = value => value) =>
    streamJsonLines({ signal, open: reply(encode(input)), review, update, decode })
  for (const invalid of ['\n', '  \r\n', '"a"\n\n', '\ufeff"Tea"', '"a"\n{"text":', '1 2']) {
    await assert.rejects(read(invalid), SyntaxError)
  }
  for (const invalid of ['null', '1', '"\\ud800"', '"\\udc00"']) {
    await assert.rejects(read(invalid), TypeError)
  }
  await assert.rejects(read('', null), TypeError)
  await assert.rejects(jsonText({ signal, open: reply(Uint8Array.of(0xf0)), review, update }), TypeError)
  assert.deepEqual(await read(''), review('', true))
  assert.deepEqual(await read('""\n'.repeat(256)), review('', true))
  await assert.rejects(read('""\n'.repeat(256) + '""'), RangeError)
  const full = '🍵'.repeat(2048)
  assert.deepEqual(await read('0', () => full), review(full, true))
  await assert.rejects(read('0\n1', () => full), RangeError)
  const padded = ' '.repeat(8190) + '""'
  assert.deepEqual(await read(padded), review('', true))
  await assert.rejects(read(padded + '\n'), RangeError)
  const chunks = Array(256).fill(encode(''))
  assert.deepEqual(await jsonText({ signal, open: reply(...chunks), review, update }), review('', true))
  await assert.rejects(jsonText({ signal, open: reply(...chunks, encode('')), review, update }), RangeError)
})

const eventText = options => streamEvents({ ...options, decode: data => data })

test('read events across every byte split and join data lines before review', async () => {
  const signal = new AbortController().signal
  const input = encode('\ufeff: hello\r\nevent: unused\r\rid: 3\ndata:  Hot 🍵\rdata:tea\r\n\r\n' +
    'event: old\nevent: end\ndata\ndata: .:!\n\n: keep alive\n\n')
  for (let i = 0; i <= input.length; i++) {
    const parts = [input.slice(0, i), input.slice(i)]
    for (const open of [reply(...parts), async function* () { yield* parts }]) {
      const decoded = []
      const drafts = []
      const result = await streamEvents({
        signal, open, review,
        decode(data, event) { decoded.push([event, data]); return data },
        update(draft) { drafts.push(draft.text) },
      })
      assert.deepEqual(decoded, [['message', ' Hot 🍵\ntea'], ['end', '\n.:!']])
      assert.deepEqual(drafts, [' Hot 🍵\ntea', ' Hot 🍵\ntea\n.:!'])
      assert.deepEqual(result, review(drafts.at(-1), true))
    }
  }
})

test('reject broken event data and limit the input, event count and decoded text', async () => {
  const signal = new AbortController().signal
  const read = (input, decode = data => data) =>
    streamEvents({ signal, open: reply(encode(input)), review, update, decode })
  const event = 'data: x\n\n'
  for (const tail of ['data', 'data:', 'data: Tea', 'data: Tea\n', 'data: Tea\r\n: wait']) {
    await assert.rejects(read(event + tail), /Incomplete/)
  }
  await assert.rejects(read(event, null), TypeError)
  await assert.rejects(read(event, JSON.parse), SyntaxError)
  for (const bad of [null, 1, '\ud800', '\udc00']) {
    await assert.rejects(read(event, () => bad), TypeError)
  }
  await assert.rejects(eventText({ signal, open: reply(Uint8Array.of(0xf0)), review, update }), TypeError)
  await assert.rejects(eventText({ signal, open: reply('data'), review, update }), TypeError)
  const full = '🍵'.repeat(2048)
  assert.deepEqual(await read(event, () => full), review(full, true))
  await assert.rejects(read(event.repeat(2), () => full), RangeError)
  await assert.rejects(read(event, () => '🍵'.repeat(2049)), RangeError)
  assert.equal((await read(event.repeat(256))).text.length, 256)
  await assert.rejects(read('data:\n\n'.repeat(257)), RangeError)
  const padding = ':' + ' '.repeat(8190) + '\n'
  assert.deepEqual(await read(padding), review('', true))
  await assert.rejects(read(padding + '\n'), RangeError)
  const chunks = Array(256).fill(encode(''))
  assert.deepEqual(await eventText({ signal, open: reply(...chunks), review, update }), review('', true))
  await assert.rejects(eventText({ signal, open: reply(...chunks, encode('')), review, update }), RangeError)
})

async function checkStop(stream, input) {
  for (const phase of ['decode', 'review', 'update']) {
    const controller = new AbortController()
    const failure = new Error(phase)
    let cancelled = 0
    const web = new ReadableStream({
      start(source) { source.enqueue(encode(input)) },
      cancel() { cancelled++ },
    })
    const events = []
    const job = stream({
      signal: controller.signal, open: () => web,
      decode(data) {
        events.push(data)
        if (phase === 'decode') throw failure
        return data
      },
      review(text) { return { text, error: phase === 'review' ? 'Rejected' : '' } },
      async update() { await setImmediate(); controller.abort(failure) },
    })
    if (phase === 'review') assert.equal((await job).error, 'Rejected')
    else await assert.rejects(job, error => error === failure)
    assert.deepEqual(events, ['Tea'])
    assert.equal(cancelled, 1)
    assert.equal(web.locked, false)
  }
}

test('stop before decoding the next record in the same read', async () => {
  await checkStop(streamEvents, 'data: Tea\r\rdata: Late\r\r')
  await checkStop(streamJsonLines, '"Tea"\n"Late"\n')
})

async function checkWebStream(run, value) {
  for (const phase of ['open', 'read', 'update', 'rejected', 'thrown', 'sink']) {
    const controller = new AbortController()
    const started = Promise.withResolvers()
    const late = Promise.withResolvers()
    let cancelled = 0
    let updates = 0
    const stream = new ReadableStream({
      start(source) {
        if (phase !== 'read') source.enqueue(value)
      },
      cancel() { cancelled++ },
    })
    const job = run({
      signal: controller.signal,
      async open(signal) {
        assert.equal(signal, controller.signal)
        if (phase === 'open') await late.promise
        return stream
      },
      review(text) {
        if (phase === 'thrown') throw new Error('calculation failed')
        return { text, error: phase === 'rejected' ? 'too long' : '' }
      },
      async update(draft, signal) {
        assert.equal(signal, controller.signal)
        if (phase === 'sink') throw new Error('update failed')
        updates++
        started.resolve()
        await late.promise
      },
    })
    if (phase === 'rejected') assert.equal((await job).error, 'too long')
    else if (phase === 'sink') await assert.rejects(job, /update failed/)
    else if (phase === 'thrown') await assert.rejects(job, /calculation failed/)
    else {
      if (phase === 'update') await started.promise
      else await setImmediate()
      if (phase === 'read') assert.ok(stream.locked)
      controller.abort()
      await assert.rejects(job, { name: 'AbortError' })
      late.resolve()
      await setImmediate()
    }
    assert.equal(updates, phase === 'update' ? 1 : 0)
    assert.equal(cancelled, 1)
    assert.equal(stream.locked, false)
    assert.equal(getEventListeners(controller.signal, 'abort').length, 0)
  }
}

test('stop web streams on late open, blocked read, blocked update and failed review', async () => {
  await checkWebStream(streamText, encode('Tea'))
  await checkWebStream(streamTokens, 'Tea')
  await checkWebStream(jsonText, encode('"Tea"\n'))
  await checkWebStream(eventText, encode('data: Tea\r\r'))
})

const engines = { chromium, firefox, webkit }
const name = process.env.BLASTO_BROWSER || 'chromium'
if (!Object.hasOwn(engines, name)) throw new Error('Choose chromium, firefox or webkit')

test('load the private packages in Node and play a simulated reply in ' + name, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'blasto-async-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' })
  const compiler = process.env.BLASTO || 'blasto'
  run(compiler, ['test', 'example/answer.blasto'])
  run(compiler, ['build', 'example/answer.blasto', '--emit=browser', '--release',
    '--function', 'review', '--npm-package', '@tea/answer', '-o', join(dir, 'kit')])
  writeFileSync(join(dir, 'package.json'), '{"private":true,"type":"module"}')
  run(process.execPath, [process.env.npm_execpath, 'install', '--offline', '--cache', join(dir, 'cache'),
    '--no-update-notifier', '--no-audit', '--no-fund', '--ignore-scripts', '--install-links', '--prefix', dir,
    resolve('.'), join(dir, 'kit')])
  for (const file of ['index.mjs', 'index.d.mts', 'consumer.mts']) copyFileSync(file, join(dir, file))
  copyFileSync('example/main.mts', join(dir, 'main.mts'))
  run(process.execPath, ['node_modules/typescript/bin/tsc', '--strict', '--target', 'es2022',
    '--module', 'nodenext', join(dir, 'main.mts'), join(dir, 'consumer.mts')])
  const consumer = await import(pathToFileURL(join(dir, 'consumer.mjs')))
  const expected = 'Tea takes about three minutes.'
  assert.deepEqual(consumer.card, { text: expected, error: '' })
  assert.deepEqual(consumer.drafts, ['Hot ', 'Hot tea.', '🍵 Tea.', 'Tea takes ', expected, 'Hot ', 'Hot tea.'])
  assert.deepEqual(consumer.webTokens, consumer.final)
  assert.deepEqual(consumer.bytes, { text: '🍵 Tea.', error: '' })
  assert.deepEqual(consumer.tokens, consumer.card)
  assert.deepEqual(consumer.lines, { text: 'Hot 🍵.', error: '' })
  assert.deepEqual(consumer.lineDrafts, ['Hot ', 'Hot 🍵.'])
  assert.deepEqual(consumer.events, consumer.card)
  assert.deepEqual(consumer.eventDrafts, ['Tea takes ', expected])
  assert.deepEqual(consumer.final, { text: 'Hot tea.', error: '' })

  const files = new Map([['/', readFileSync('example/index.html')]])
  for (const file of ['index.mjs', 'main.mjs', 'kit/blasto.mjs', 'kit/program.wasm']) {
    files.set('/' + file, readFileSync(join(dir, file)))
  }
  const server = createServer(({ url }, response) => {
    if (url === '/lines') {
      response.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      response.write('{"text":"🍵 "}\r')
      return response.end('\n{"text":"Tea."}\n')
    }
    if (url === '/events') {
      response.writeHead(200, { 'Content-Type': 'text/event-stream' })
      response.write('data: {"text":"🍵 "}\r\n\r')
      return response.end('\ndata: {"text":"Tea."}\n\n')
    }
    if (!files.has(url)) return response.writeHead(404).end()
    const type = url === '/' ? 'text/html' : url.endsWith('.wasm') ? 'application/wasm' : 'text/javascript'
    response.writeHead(200, { 'Content-Type': type }).end(files.get(url))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const browser = await engines[name].launch({
    executablePath: process.env[name.toUpperCase() + '_PATH'],
    ...(name === 'chromium' && { chromiumSandbox: true }),
  })
  t.diagnostic(name + ' ' + browser.version())
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await page.goto('http://127.0.0.1:' + server.address().port)
  const tokens = await page.evaluate(async () => {
    const { streamEvents, streamJsonLines, streamText, streamTokens } = await import('/index.mjs')
    const { Blasto } = await import('/kit/blasto.mjs')
    const tea = await Blasto.load()
    const drafts = []
    const answer = await streamTokens({
      signal: new AbortController().signal,
      async *open() { yield '🍵 '; yield 'Tea.' },
      review: tea.review,
      update(card) { drafts.push(card.text) },
    })
    const decoded = []
    const bytes = await streamText({
      signal: new AbortController().signal,
      async *open() {
        for (const byte of new TextEncoder().encode('🍵 Tea.')) yield Uint8Array.of(byte)
      },
      review: tea.review,
      update(card) { decoded.push(card.text) },
    })
    const lineDrafts = []
    const lines = await streamJsonLines({
      signal: new AbortController().signal,
      async open(signal) { return (await fetch('/lines', { signal })).body },
      decode(value) { return value.text },
      review: tea.review,
      update(card) { lineDrafts.push(card.text) },
    })
    const parts = []
    const events = await streamEvents({
      signal: new AbortController().signal,
      async open(signal) { return (await fetch('/events', { signal })).body },
      decode(data) { return JSON.parse(data).text },
      review: tea.review,
      update(card) { parts.push(card.text) },
    })
    const web = new ReadableStream({
      start(controller) {
        controller.enqueue('🍵 ')
        controller.enqueue('Tea.')
        controller.close()
      },
    })
    const shown = []
    const card = await streamTokens({
      signal: new AbortController().signal, open: () => web, review: tea.review,
      update(draft) { shown.push(draft.text) },
    })
    // A zero high water mark ensures pull runs only for a pending read.
    const stop = new AbortController()
    let cancelled = 0
    const quiet = new ReadableStream({
      pull() { stop.abort() },
      cancel() { cancelled++ },
    }, { highWaterMark: 0 })
    const aborted = await streamTokens({
      signal: stop.signal, open: () => quiet, review: tea.review,
      update() { throw new Error('unexpected draft') },
    }).then(() => false, error => error === stop.signal.reason)
    return { drafts, answer, decoded, bytes, parts, events, lineDrafts, lines, shown, card, aborted, cancelled, locked: quiet.locked || web.locked }
  })
  assert.deepEqual(tokens.drafts, ['🍵 ', '🍵 Tea.'])
  assert.deepEqual(tokens.decoded, ['🍵', '🍵 ', '🍵 T', '🍵 Te', '🍵 Tea', '🍵 Tea.'])
  assert.deepEqual(tokens.answer, { text: '🍵 Tea.', error: '' })
  assert.deepEqual(tokens.bytes, tokens.answer)
  assert.deepEqual(tokens.lines, tokens.answer)
  assert.deepEqual(tokens.lineDrafts, tokens.drafts)
  assert.deepEqual(tokens.parts, tokens.drafts)
  assert.deepEqual(tokens.events, tokens.answer)
  assert.deepEqual(tokens.shown, tokens.drafts)
  assert.deepEqual(tokens.card, tokens.answer)
  assert.equal(tokens.aborted, true)
  assert.equal(tokens.cancelled, 1)
  assert.equal(tokens.locked, false)
  const answer = page.locator('#answer')
  const play = page.locator('#play')
  const status = page.locator('#status')
  await play.click()
  await page.clock.runFor(650)
  assert.equal(await answer.textContent(), 'Tea takes ')
  await page.locator('#stop').click()
  await page.clock.runFor(3000)
  assert.equal(await answer.textContent(), 'Tea takes ')
  assert.equal(await status.textContent(), 'Stopped')
  await play.click()
  await page.clock.runFor(1300)
  assert.equal(await answer.textContent(), 'Tea takes about three ')
  await page.clock.runFor(600)
  assert.equal(await answer.textContent(), expected)
  assert.equal(await status.textContent(), 'Finished')
  await page.getByLabel('Include a second sentence').check()
  await play.click()
  await page.clock.runFor(2500)
  assert.equal(await answer.textContent(), '')
  assert.equal(await status.textContent(), 'That answer is too long for a card.')
  files.delete('/kit/program.wasm')
  await page.reload()
  await status.filter({ hasText: 'Cannot load the card rules.' }).waitFor()
  assert.ok(await play.isDisabled())
  assert.ok(await page.locator('#stop').isDisabled())
  assert.deepEqual(errors, [])
})

async function checkPulls(stream, chunk) {
  const signal = new AbortController().signal
  const drafts = []
  const events = []
  async function* open(actual) {
    assert.equal(actual, signal)
    try {
      events.push('first')
      yield chunk('🍵')
      events.push('next')
      yield chunk(' tea')
      yield chunk('!')
      assert.fail('pulled another token after a rejected draft')
    } finally {
      events.push('closed')
    }
  }
  const answer = await stream({
    signal, open,
    review: text => ({ text, error: text.endsWith('!') ? 'unexpected' : '' }),
    async update(card) {
      await setImmediate()
      events.push('shown')
      drafts.push(card.text)
    },
  })
  assert.equal(answer.error, 'unexpected')
  assert.deepEqual(drafts, ['🍵', '🍵 tea'])
  assert.deepEqual(events, ['first', 'shown', 'next', 'shown', 'closed'])
  assert.equal(getEventListeners(signal, 'abort').length, 0)
}

test('read strings and bytes on demand and close an early reply', async () => {
  await checkPulls(streamTokens, text => text)
  await checkPulls(streamText, encode)
  await checkPulls(jsonText, text => encode(JSON.stringify(text) + '\n'))
  await checkPulls(eventText, text => encode('data: ' + text + '\n\n'))
})

test('bound string streams by UTF-8 bytes and token count', async () => {
  const signal = new AbortController().signal
  const run = (...values) => streamTokens({
    signal, review, update,
    async *open() { yield* values },
  })
  const full = '🍵'.repeat(2048)
  assert.deepEqual(await run(full), review(full, true))
  assert.deepEqual(await run(...Array(256).fill('')), review('', true))
  for (const invalid of [42, null, { text: 'tea' }, '\ud800', '\udc00']) {
    await assert.rejects(run(invalid), TypeError)
  }
  for (const values of [[full, 'x'], ['🍵'.repeat(2049)], Array(257).fill('')]) {
    await assert.rejects(run(...values), RangeError)
  }
})

async function checkAbort(stream, value) {
  for (const phase of ['open', 'read', 'update', 'nextError', 'sinkError']) {
    const controller = new AbortController()
    const { signal } = controller
    const late = Promise.withResolvers()
    const entered = Promise.withResolvers()
    let closed = 0
    let reviewed = 0
    const failure = new Error(phase)
    const iterator = {
      [Symbol.asyncIterator]() { return this },
      async next() {
        if (phase === 'nextError') throw failure
        if (phase === 'read') {
          entered.resolve()
          await late.promise
        }
        return { value }
      },
      return() {
        closed++
        if (phase === 'read') return new Promise(() => {})
        throw new Error('cleanup failed')
      },
    }
    const job = stream({
      signal,
      async open() {
        if (phase === 'open') {
          entered.resolve()
          await late.promise
        }
        return iterator
      },
      review(text, done) { reviewed++; return review(text, done) },
      async update() {
        if (phase === 'sinkError') throw failure
        entered.resolve()
        await late.promise
      },
    })
    if (!phase.endsWith('Error')) {
      await entered.promise
      controller.abort(failure)
    }
    await assert.rejects(job, error => error === failure)
    late.resolve()
    await setImmediate()
    assert.equal(closed, 1, phase)
    assert.equal(reviewed, ['update', 'sinkError'].includes(phase) ? 1 : 0)
    assert.equal(getEventListeners(signal, 'abort').length, 0)
  }
}

test('abort a late iterator, pending read or update without waiting for cleanup', async () => {
  await checkAbort(streamTokens, 'Tea')
  await checkAbort(streamText, encode('Tea'))
  await checkAbort(jsonText, encode('"Tea"\n'))
  await checkAbort(eventText, encode('data: Tea\n\n'))
})
