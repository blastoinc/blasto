import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'
import test from 'node:test'
import { pageRoute, soupRoute } from '../../tests/http-query.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const compiler = process.env.BLASTO || 'blasto'
const menu = join(here, 'menu.blasto')
const browsers = process.argv[3] === '--browsers'
if (process.argv.length !== (browsers ? 4 : 3)) {
  throw new Error('Usage: node tools/http-client/test.mjs path/to/tsc [--browsers]')
}
const tsc = resolve(process.argv[2])

test('generate and call two versions of a Blasto service', { timeout: 180000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'blasto client '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const src = join(dir, 'menu.blasto')
  const source = readFileSync(menu, 'utf8') + soupRoute + pageRoute + `
export interface Snack { name: string; count: u8; discount?: u16; labels?: string[]; }
export interface Bag { names: string[]; open: boolean | null; snacks?: Snack[]; sample?: Snack; points: u16 | null; }
export function pack(bag: Bag): Bag { return bag; }
@PUT("/v2/bag")
function store(bag: Bag): Bag { return bag; }
interface Card { tags: string[] | null; }
@PUT("/v2/card")
function saveCard(card: Card): Card { return card; }
@HEAD("/v2/menu")
function check(): u8 { return 1; }
@GET("/v2/search", "term", term.bytes() <= 16)
export function search(term: string): string { return term; }
@GET("/v20/other")
function other(): u8 { return 1; }
`
  writeFileSync(src, source)
  const generate = (...args) => execFileSync(process.execPath, [join(here, 'generate.mjs'), src, ...args],
    { encoding: 'utf8', stdio: 'pipe' })
  for (const version of ['v1', 'v2', 'all']) {
    const file = join(dir, version + '.mts')
    writeFileSync(file, generate(version))
    assert.equal(generate(version, '--check', file), '')
  }
  assert.throws(() => generate('v3'), /No public HTTP routes/)
  writeFileSync(src, source.replace('extra <= 200', 'extra <= 100'))
  assert.throws(() => generate('v2', '--check', join(dir, 'v2.mts')), /stale/)
  assert.equal(generate('v1', '--check', join(dir, 'v1.mts')), '')
  writeFileSync(src, source)
  const browser = join(dir, 'browser')
  execFileSync(compiler, ['build', src, '--emit=browser', '--function', 'pack', '--function', 'search', '--function', 'pageLabel', '--function', 'soup', '-o', browser], { stdio: 'inherit' })
  writeFileSync(join(dir, 'consumer.mts'), `
import { Blasto } from './browser/blasto.mjs'
const local = await Blasto.load()
import { createClient, HttpError, integerLimits, listLimit, queryByteLimit, checkQueryText, type RequestFor, type ResponseFor } from './v2.mjs'
const busy = new HttpError(429)
const wait: number | undefined = busy.retryAfterSeconds
// @ts-expect-error a delay may be missing
const required: number = busy.retryAfterSeconds
// @ts-expect-error the server supplies the delay
busy.retryAfterSeconds = 1
const maxText: number = queryByteLimit('search', 'term')
const pageSize: number = integerLimits('pageLabel', 'query', 'size').max
const pageText: number = queryByteLimit('pageLabel', 'term')
const problem: 'too-long' | 'characters' | null = checkQueryText('pageLabel', 'term', '🍵').problem
// @ts-expect-error size is a number
checkQueryText('pageLabel', 'size', '1')
// @ts-expect-error note belongs to the request body
checkQueryText('quote', 'note', 'Tea')
// @ts-expect-error a search term is text
checkQueryText('search', 'term', 4)
// @ts-expect-error extra is a number
queryByteLimit('quote', 'extra')
// @ts-expect-error note is in a request body
queryByteLimit('quote', 'note')
// @ts-expect-error unknown field
queryByteLimit('search', 'value')
const extra: number = integerLimits('quote', 'query', 'extra').max
const guests: number = integerLimits('quote', 'body', 'guests').min
// @ts-expect-error this field belongs to the body
integerLimits('quote', 'query', 'guests')
// @ts-expect-error note is a string
integerLimits('quote', 'body', 'note')
const cardMax: number = listLimit('saveCard', 'body', 'tags')
const namesMax: number = listLimit('store', 'body', 'names')
const snacksMax: number = listLimit('store', 'body', 'snacks')
const labelsMax: number = listLimit('store', 'body', 'snacks', '*', 'labels')
const sampleMax: number = listLimit('store', 'body', 'sample', 'labels')
// @ts-expect-error an integer field is not a list
listLimit('store', 'body', 'snacks', '*', 'count')
// @ts-expect-error a list item is a record
listLimit('store', 'body', 'snacks', '*')
// @ts-expect-error missing list step
listLimit('store', 'body', 'snacks', 'labels')
// @ts-expect-error indices are not schema steps
listLimit('store', 'body', 'snacks', '0', 'labels')
// @ts-expect-error names only belong to the bag
listLimit('quote', 'body', 'names')
// @ts-expect-error no list in the quote query
listLimit('quote', 'query', 'extra')
// @ts-expect-error wrong API version
listLimit('estimate', 'body', 'names')
const limit = integerLimits('store', 'body', 'snacks', '*', 'count')
const discount: number = integerLimits('store', 'body', 'sample', 'discount').max
const points: number = integerLimits('store', 'body', 'points').max
// @ts-expect-error each list needs a star
integerLimits('store', 'body', 'snacks', 'count')
// @ts-expect-error a list index is not a schema path
integerLimits('store', 'body', 'snacks', 0, 'count')
// @ts-expect-error snack names are strings
integerLimits('store', 'body', 'snacks', '*', 'name')
// @ts-expect-error nullable boolean
integerLimits('store', 'body', 'open')
// @ts-expect-error an integer is a leaf
integerLimits('quote', 'body', 'guests', 'count')
// @ts-expect-error nested records are not integer controls
integerLimits('store', 'body', 'snacks')
// @ts-expect-error this operation has no query
integerLimits('store', 'query', 'extra')
// @ts-expect-error a route with no inputs has no integer fields
integerLimits('check', 'body', 'guests')
// @ts-expect-error there is no v1 operation in this client
integerLimits('estimate', 'body', 'guests')
// @ts-expect-error the byte limit must be a number
createClient('https://example.com', { maxResponseBytes: '1024' })
const call = createClient('https://example.com', { maxResponseBytes: 1024 })
const soup: string = (await call('soup', { query: { vegetarian: false } })).item
const bean: string = local.soup(true)
// @ts-expect-error a flag is required even when unchecked
await call('soup', { query: {} })
// @ts-expect-error send a boolean
await call('soup', { query: { vegetarian: 'false' } })
// @ts-expect-error the browser expects a boolean too
local.soup(0)
// @ts-expect-error a flag has no byte limit
queryByteLimit('soup', 'vegetarian')
// @ts-expect-error a flag has no integer limits
integerLimits('soup', 'query', 'vegetarian')
const term: string = (await call('search', { query: { term: 'tea' } })).term
// @ts-expect-error a term is text
await call('search', { query: { term: 5 } })
// @ts-expect-error a string byte limit is not an integer input
integerLimits('search', 'query', 'term')
const order: RequestFor<'quote'> = { query: { extra: 50 }, body: { guests: 2 } }
const response: ResponseFor<'quote'> = await call('quote', order)
const cents: number = response.quote.cents
const none: void = await call('check', {})
const basket = await call('store', { body: { names: ['Ann'], open: null, points: null, snacks: [{ name: 'Tea', count: 2 }] } })
const count: number | undefined = local.pack(basket.result).snacks?.[0]?.count
await call('store', { body: local.pack(basket.result) })
// @ts-expect-error a snack count is numeric
await call('store', { body: { names: [], open: null, points: null, snacks: [{ name: 'Tea', count: '2' }] } })
// @ts-expect-error no v1 route on this client
await call('price', {})
// @ts-expect-error v20 is a separate version
await call('other', {})
// @ts-expect-error missing required query
await call('quote', { body: { guests: 2 } })
// @ts-expect-error wrong body type
await call('quote', { query: { extra: 50 }, body: { guests: '2' } })
// @ts-expect-error required nullable field
await call('store', { body: { names: [] } })
// @ts-expect-error response changed from the old endpoint
console.log(response.total)
`)
  execFileSync(process.execPath, [tsc, '--strict', '--target', 'ES2022', '--module', 'NodeNext',
    '--exactOptionalPropertyTypes', '--noUncheckedIndexedAccess', 'v1.mts', 'v2.mts', 'all.mts', 'consumer.mts'],
    { cwd: dir, stdio: 'inherit' })

  const load = version => import(pathToFileURL(join(dir, version + '.mjs')))
  const v1 = await load('v1')
  const v2 = await load('v2')
  assert.equal(v2.queryByteLimit('search', 'term'), 16)
  assert.deepEqual(v2.integerLimits('pageLabel', 'query', 'page'), { min: 1, max: 3 })
  assert.deepEqual(v2.integerLimits('pageLabel', 'query', 'size'), { min: 1, max: 20 })
  assert.equal(v2.queryByteLimit('pageLabel', 'term'), 8)
  assert.equal(v2.queryByteLimit('drink', 'term'), 60)
  const inspect = term => v2.checkQueryText('pageLabel', 'term', term)
  assert.deepEqual(inspect('🍵🍵'), { bytes: 8, maxBytes: 8, problem: null })
  assert.deepEqual(inspect('🍵🍵x'), { bytes: 9, maxBytes: 8, problem: 'too-long' })
  for (const term of ['\0', '\t', '\n', '\x1f', '\x7f', '\x80', '\x9f', '\uD800', '\uDFFF']) {
    assert.equal(inspect(term).problem, 'characters')
  }
  assert.throws(() => inspect(5), /Expected query text/)
  assert.throws(() => v2.checkQueryText('pageLabel', 'size', '1'), /text query/)
  assert.throws(() => v1.checkQueryText('drink', 'term', 'tea'), /Unknown operation/)
  assert.throws(() => v1.queryByteLimit('drink', 'term'), /Unknown operation/)
  assert.throws(() => v2.queryByteLimit('quote', 'extra'), /text query/)
  assert.throws(() => v2.queryByteLimit('search', 'constructor'), /text query/)
  assert.throws(() => v2.queryByteLimit('search', ['term']), /text query/)
  const guests = v1.integerLimits('estimate', 'body', 'guests')
  assert.deepEqual(guests, { min: 0, max: 255 })
  guests.max = 1
  assert.equal(v1.integerLimits('estimate', 'body', 'guests').max, 255)
  assert.deepEqual(v2.integerLimits('quote', 'query', 'extra'), { min: 0, max: 200 })
  assert.throws(() => v2.integerLimits('quote', 'body', 'note'), /integer input/)
  assert.throws(() => v2.integerLimits('quote', 'query', 'guests'), /integer input/)
  assert.throws(() => v2.integerLimits('quote', 'body', 'constructor'), /integer input/)
  assert.throws(() => v2.integerLimits('toString', 'body', 'guests'), /Unknown operation/)
  assert.equal(v2.listLimit('saveCard', 'body', 'tags'), 1024)
  const namesMax = v2.listLimit('store', 'body', 'names')
  assert.equal(namesMax, 1024)
  assert.equal(v2.listLimit('store', 'body', 'snacks'), 1024)
  assert.equal(v2.listLimit('store', 'body', 'snacks', '*', 'labels'), 1024)
  assert.equal(v2.listLimit('store', 'body', 'sample', 'labels'), 1024)
  assert.throws(() => v1.listLimit('store', 'body', 'names'), /Unknown operation/)
  for (const path of [[], ['sample'], ['names', '*'], ['snacks', '*'], ['snacks', 'labels'],
    ['snacks', '*', 'count'], ['snacks', '0', 'labels'], ['snacks', 0, 'labels'], ['constructor']]) {
    assert.throws(() => v2.listLimit('store', 'body', ...path), /list input/)
  }
  const count = v2.integerLimits('store', 'body', 'snacks', '*', 'count')
  assert.deepEqual(count, { min: 0, max: 255 })
  assert.deepEqual(v2.integerLimits('store', 'body', 'sample', 'discount'), { min: 0, max: 65535 })
  assert.deepEqual(v2.integerLimits('store', 'body', 'points'), { min: 0, max: 65535 })
  for (const path of [['open'], ['sample'], ['snacks'], ['snacks', 'count'], ['snacks', '0', 'count'],
    ['snacks', '*', 'name'], ['snacks', '*', 'constructor'], ['sample', '*', 'count'],
    ['sample', 'count', 'extra'], ['names', '*'], ['points', 'valueOf']]) {
    assert.throws(() => v2.integerLimits('store', 'body', ...path), /integer input/)
  }
  const exe = join(dir, process.platform === 'win32' ? 'server.exe' : 'server')
  execFileSync(compiler, ['build', src, '--emit=server', '-o', exe], { stdio: 'inherit' })
  const child = spawn(exe, ['--port', '0'], { stdio: ['ignore', 'pipe', 'inherit'] })
  const closed = once(child, 'close')
  t.after(async () => { child.kill(); await closed })
  const [origin] = await Promise.race([
    once(createInterface({ input: child.stdout }), 'line', { signal: AbortSignal.timeout(30000) }),
    closed.then(() => { throw new Error('Server exited before listening') }),
  ])
  assert.match(origin, /^Listening on http:\/\/127\.0\.0\.1:\d+$/)
  const url = origin.split(' ').at(-1)
  const old = v1.createClient(url)
  const call = v2.createClient(url)
  assert.deepEqual(await old('price', {}), { cents: 500 })
  assert.deepEqual(await old('estimate', { body: { guests: 2 } }), { total: 1000 })
  const body = { guests: 2, note: 'Ann' }
  const order = { query: { extra: 50 }, body }
  assert.deepEqual(await call('quote', order), { quote: { name: 'Ann', cents: 1050 } })
  assert.equal(await call('check', {}), undefined)
  const tiny = v2.createClient(url, { maxResponseBytes: 1 })
  assert.equal(await tiny('check', {}), undefined)
  await assert.rejects(tiny('quote', order), /maxResponseBytes/)
  const note = 'Zoë 🍵\n�'
  assert.deepEqual(await call('quote', { ...order, body: { ...body, note } }),
    { quote: { name: note, cents: 1050 } })
  for (const tags of [null, [], ['Lunch']]) {
    assert.deepEqual(await call('saveCard', { body: { tags } }), { result: { tags } })
  }
  const bag = { names: ['Ann', 'Jo'], open: null, points: null,
    snacks: [{ name: 'Tea', count: count.min }, { name: 'Cake', count: count.max }] }
  for (const snack of [{ name: 'Tea' }, { name: 'Tea', count: 256 }, { ...bag.snacks[0], extra: 1 }]) {
    await assert.rejects(call('store', { body: { ...bag, snacks: [snack] } }), /Invalid request/)
  }
  const invalid = await fetch(url + '/v2/bag', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...bag, snacks: [{ name: 'Tea', count: count.max + 1 }] }),
  })
  assert.equal(invalid.status, 400)
  const { Blasto } = await import(pathToFileURL(join(browser, 'blasto.mjs')))
  const local = await Blasto.load(await WebAssembly.compile(readFileSync(join(browser, 'program.wasm'))))
  for (const vegetarian of [true, false]) {
    const item = vegetarian ? 'Bean soup' : 'Chicken soup'
    assert.deepEqual(await call('soup', { query: { vegetarian } }), { item })
    assert.equal(local.soup(vegetarian), item)
  }
  for (const vegetarian of [0, 1, 'true', 'false', null, undefined]) {
    await assert.rejects(call('soup', { query: { vegetarian } }), /Invalid request/)
    assert.throws(() => local.soup(vegetarian), TypeError)
  }
  assert.throws(() => v2.queryByteLimit('soup', 'vegetarian'), /text query/)
  assert.throws(() => v2.integerLimits('soup', 'query', 'vegetarian'), /integer input/)
  for (const term of ['', 'Tea & pie + 🍵', '🍵'.repeat(4), '100% = 100%', '--std']) {
    assert.equal(v2.checkQueryText('search', 'term', term).problem, null)
    assert.deepEqual(await call('search', { query: { term } }), { term: local.search(term) })
  }
  for (const term of [5, '🍵'.repeat(4) + 'x', 'one\ntwo', '\u0085', '\uD800']) {
    await assert.rejects(call('search', { query: { term } }), /Invalid request/)
    assert.throws(() => local.search(term))
  }
  for (const [page, term, size] of [[1, '', 1], [3, '🍵🍵', 20], [2, 'Tea', 5]]) {
    const label = term + ' #' + ((page - 1) * size + 1)
    assert.equal(local.pageLabel(page, term, size), label)
    assert.deepEqual(await call('pageLabel', { query: { page, term, size } }), { label })
  }
  for (const [page, term, size] of [[0, '', 1], [4, '', 1], [1, '', 0], [1, '', 21], [2, '🍵🍵x', 1]]) {
    await assert.rejects(call('pageLabel', { query: { page, term, size } }), /Invalid request/)
    assert.throws(() => local.pageLabel(page, term, size), RangeError)
  }
  const saved = await call('store', { body: local.pack(bag) })
  assert.deepEqual(local.pack(saved.result), bag)
  if (browsers) {
    const { checkBrowserClient } = await import('../../examples/frameworks/compat/http.mjs')
    await checkBrowserClient(t, dir, url, bag)
  }
  await assert.rejects(call('quote', order, AbortSignal.abort()), { name: 'AbortError' })
  await assert.rejects(call('price', {}), /Unknown operation/)
  await assert.rejects(call('constructor', {}), /Unknown operation/)
  for (const bad of [{ guests: -1 }, { guests: 256 }, { guests: 1.5 }, { ...body, other: true },
    { guests: 1, note: null }, { guests: 1, note: undefined }]) {
    await assert.rejects(call('quote', { ...order, body: bad }), /Invalid request/)
  }
  await assert.rejects(call('quote', { ...order, query: { extra: 201 } }), /Invalid request/)
  await assert.rejects(call('quote', { ...order, body: { guests: 1, note: 'é'.repeat(524288) } }), /1 MiB/)
  const full = { ...bag, names: Array(namesMax).fill('A') }
  assert.deepEqual((await call('store', { body: full })).result, full)
  await assert.rejects(call('store', { body: { ...full, names: [...full.names, 'B'] } }), /Invalid request/)
  await assert.rejects(call('store', { body: { ...bag, names: Array(1) } }), /Invalid request/)
  assert.throws(() => v2.createClient('file:///'), /origin/)
  t.mock.method(globalThis, 'fetch', async () => Response.json({ quote: { cents: '1' } }))
  await assert.rejects(call('quote', order), /Invalid response/)
  await t.test('check text and count bytes while the reply arrives', async () => {
    for (const limit of [-1, 0, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '64', null]) {
      assert.throws(() => v2.createClient(url, { maxResponseBytes: limit }), RangeError)
    }
    const before = globalThis.fetch.mock.callCount()
    for (const name of ['a\ud800', '\udfff', '\udfff\ud800']) {
      await assert.rejects(call('store', { body: { ...bag, names: [name] } }), /Invalid request/)
      await assert.rejects(call('quote', { ...order, body: { ...body, note: name } }), /Invalid request/)
    }
    assert.equal(globalThis.fetch.mock.callCount(), before)

    const value = { quote: { name: note, cents: 1050 } }
    const bytes = Buffer.from(JSON.stringify(value))
    const options = { maxResponseBytes: bytes.length }
    const bounded = v2.createClient(url, options)
    options.maxResponseBytes++
    const respond = make => globalThis.fetch.mock.mockImplementation(async () => make())
    // Ignore Content-Length in both directions. Split even inside a character.
    respond(() => new Response(new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
        controller.close()
      },
    }), { headers: { 'Content-Length': '999' } }))
    assert.deepEqual(await bounded('quote', order), value)
    respond(() => new Response(Buffer.concat([bytes, Buffer.of(32)]), { headers: { 'Content-Length': '1' } }))
    await assert.rejects(bounded('quote', order), RangeError)
    assert.deepEqual(await call('quote', order), value)

    for (const data of [Buffer.of(0xe2), Buffer.of(0xff), Buffer.of(0xc0, 0xaf)]) {
      respond(() => new Response(data))
      await assert.rejects(call('quote', order), TypeError)
    }
    respond(() => Response.json({ result: { ...bag, names: ['\udfff'] } }))
    await assert.rejects(call('store', { body: bag }), /Invalid response/)
    respond(() => new Response('{'))
    await assert.rejects(bounded('quote', order), SyntaxError)
    const abort = new DOMException('Stopped', 'AbortError')
    respond(() => new Response(new ReadableStream({ start(controller) { controller.error(abort) } })))
    await assert.rejects(bounded('quote', order), error => error === abort)

    for (const mode of ['reject', 'stall']) {
      for (const [extra, failure] of [[Buffer.of(32), RangeError], [Buffer.of(0xff), TypeError]]) {
        let cancellations = 0
        const stream = new ReadableStream({
          start(controller) {
            if (failure === RangeError) controller.enqueue(bytes)
            controller.enqueue(extra)
          },
          cancel() {
            cancellations++
            if (mode === 'reject') throw new Error('cleanup failed')
            return new Promise(() => {})
          },
        })
        respond(() => new Response(stream))
        const reply = bounded('quote', order).catch(error => error)
        const error = await Promise.race([reply, new Promise(resolve => setImmediate(resolve))])
        assert.ok(error instanceof failure, mode)
        assert.equal(cancellations, 1)
        assert.equal(stream.locked, false)
      }
    }
    respond(() => new Response('busy', { status: 429, headers: { 'Retry-After': '9' } }))
    await assert.rejects(tiny('quote', order), e => e instanceof v2.HttpError && e.retryAfterSeconds === 9)
    respond(() => Response.json(value))
    assert.deepEqual(await bounded('quote', order), value)
  })
  globalThis.fetch.mock.mockImplementation(async () => new Response('private', { status: 503 }))
  await assert.rejects(call('quote', order), e => e instanceof v2.HttpError && e.status === 503 && !e.message.includes('private'))
  const sent = 'Tue, 29 Feb 2028 23:59:56 GMT'
  const later = 'Wed, 01 Mar 2028 00:00:05 GMT'
  for (const [status, value, delay, date] of [
    [429, '9', 9], [503, '0', 0], [503, '0010', 10], [429, '9007199254740991', Number.MAX_SAFE_INTEGER],
    [400, '9'], [429, null], [429, ''], [429, '-1'], [429, '+1'], [429, '1.5'], [503, '1e3'],
    [429, '2, 3'], [429, '1 2'], [429, '9007199254740992'], [503, 'Wed, 21 Oct 2015 07:28:00 GMT'],
    [429, later, 9, sent], [503, later, 9, sent], [503, sent, 0, later], [429, sent, 0, sent],
    [400, later, undefined, sent], [503, later, undefined, 'yesterday'], [429, '9', 9, 'yesterday'],
    [429, 'Wed, 30 Feb 2028 00:00:05 GMT', undefined, sent],
    [503, 'Fri, 01 Mar 2028 00:00:05 GMT', undefined, sent],
    [429, 'Wed, 01 Mar 2028 00:00:05 UTC', undefined, sent],
    [503, '2028-03-01T00:00:05Z', undefined, sent],
    [429, later, undefined, 'Wed, 29 Feb 2028 23:59:56 GMT'],
    [429, later + ', ' + sent, undefined, sent],
  ]) {
    let requests = 0
    let cancelled = false
    globalThis.fetch.mock.mockImplementation(async () => {
      requests++
      const headers = value === null ? {} : { 'Retry-After': value }
      if (date !== undefined) headers.Date = date
      return new Response(new ReadableStream({ cancel() { cancelled = true } }), { status, headers })
    })
    await assert.rejects(call('quote', order), error => {
      assert.ok(error instanceof v2.HttpError)
      assert.equal(error.status, status)
      assert.equal(error.message, 'HTTP ' + status)
      assert.equal(error.retryAfterSeconds, delay, String(value))
      return true
    })
    assert.ok(cancelled)
    assert.equal(requests, 1)
  }

  // A failing or stalled stream cleanup must not hide the server's reply.
  for (const mode of ['reject', 'stall']) {
    let cancellations = 0
    globalThis.fetch.mock.mockImplementation(async () => new Response(new ReadableStream({
      cancel() {
        cancellations++
        if (mode === 'reject') throw new Error('cleanup failed')
        return new Promise(() => {})
      },
    }), { status: 503, headers: { Date: sent, 'Retry-After': later } }))
    const reply = call('quote', order).catch(error => error)
    const error = await Promise.race([reply, new Promise(resolve => setImmediate(resolve))])
    assert.ok(error instanceof v2.HttpError, mode)
    assert.equal(error.status, 503)
    assert.equal(error.retryAfterSeconds, 9)
    assert.equal(cancellations, 1)
  }
})
