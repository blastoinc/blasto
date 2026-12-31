import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { getEventListeners, once } from 'node:events'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { callHost, streamText } from './index.mjs'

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

test('stop the source on late open, blocked read, blocked update and failed review', async () => {
  for (const phase of ['open', 'read', 'update', 'rejected', 'thrown', 'sink']) {
    const controller = new AbortController()
    const started = Promise.withResolvers()
    const late = Promise.withResolvers()
    let cancelled = 0
    let updates = 0
    const stream = new ReadableStream({
      start(source) {
        if (phase !== 'read') source.enqueue(encode('Tea'))
      },
      cancel() { cancelled++ },
    })
    const job = streamText({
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
})

test('load the private packages in Node and play a simulated reply in Chromium', async t => {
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
  assert.deepEqual(consumer.drafts, ['Hot ', 'Hot tea.'])
  assert.deepEqual(consumer.final, { text: 'Hot tea.', error: '' })

  const files = new Map([['/', readFileSync('example/index.html')]])
  for (const file of ['index.mjs', 'main.mjs', 'kit/blasto.mjs', 'kit/program.wasm']) {
    files.set('/' + file, readFileSync(join(dir, file)))
  }
  const server = createServer(({ url }, response) => {
    if (!files.has(url)) return response.writeHead(404).end()
    const type = url === '/' ? 'text/html' : url.endsWith('.wasm') ? 'application/wasm' : 'text/javascript'
    response.writeHead(200, { 'Content-Type': type }).end(files.get(url))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await page.goto('http://127.0.0.1:' + server.address().port)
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
  assert.deepEqual(errors, [])
})
