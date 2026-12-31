import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'

const compiler = process.env.BLASTO || 'blasto'
const allowed = ['--function', 'price', '--function', 'receipt', '--function', 'average']

function project(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'blasto size '))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const name of ['page.mjs', 'tour.blasto']) copyFileSync('example/' + name, join(cwd, name))
  const build = (folder, args = allowed) => {
    const result = spawnSync(process.execPath, [
      resolve('build.mjs'), 'page.mjs', 'tour.blasto', ...args, '-o', folder,
    ], { cwd, encoding: 'utf8' })
    if (result.error) throw result.error
    if (result.status !== 0) throw new Error(result.stderr)
    return JSON.parse(result.stdout)
  }
  const read = file => readFileSync(join(cwd, file))
  const write = (file, content) => writeFileSync(join(cwd, file), content)
  return { cwd, build, read, write }
}

test('omit unused exports, preserve the selected API and run the smaller page in Chromium', async t => {
  const { cwd, build, read } = project(t)
  execFileSync(compiler, ['test', 'tour.blasto'], { cwd })
  for (const [folder, args] of [['full', allowed], ['selected', ['--function', 'price']]]) {
    execFileSync(compiler, [
      'build', 'tour.blasto', '--release', '--emit=browser', ...args, '-o', folder,
    ], { cwd })
  }
  const report = build('site')
  const full = read('full/program.wasm')
  const selected = read('selected/program.wasm')
  const optimized = read('site/program.wasm')
  assert.deepEqual(report, {
    functions: ['price'], releaseBytes: selected.length, wasmBytes: optimized.length,
    gzipBytes: gzipSync(optimized).length,
  })
  t.diagnostic(JSON.stringify({ fullBytes: full.length, fullGzipBytes: gzipSync(full).length, ...report }))
  assert.ok(full.includes('Tour receipt for '))
  assert.ok(!optimized.includes('Tour receipt for '))
  assert.ok(selected.length < full.length)
  assert.ok(optimized.length <= selected.length)
  const before = new WebAssembly.Module(selected)
  const after = new WebAssembly.Module(optimized)
  const sections = WebAssembly.Module.customSections
  for (const name of ['name', 'producers']) {
    assert.equal(sections(after, name).length, 0)
    if (sections(before, name).length) assert.ok(optimized.length < selected.length)
  }
  for (const name of ['blasto.browser.v1', 'target_features']) {
    assert.deepEqual(sections(after, name), sections(before, name))
  }
  assert.equal(sections(after, 'blasto.browser.v1').length, 1)
  const load = async (folder, wasm) => {
    const { Blasto } = await import(pathToFileURL(join(cwd, folder, 'blasto.mjs')))
    return Blasto.load(wasm)
  }
  const original = await load('full', new WebAssembly.Module(full))
  const smaller = await load('site', after)
  assert.deepEqual(Object.keys(smaller), ['price'])
  for (let count = 0; count <= 255; count++) {
    assert.equal(smaller.price(count), original.price(count))
  }
  for (const api of [original, smaller]) {
    assert.throws(() => api.price(256), RangeError)
    assert.throws(() => api.price('3'), TypeError)
  }
  await assert.rejects(load('full', after), /signature/)

  const files = new Map([['/', readFileSync('example/index.html')]])
  for (const name of ['main.mjs', 'blasto.mjs', 'program.wasm']) files.set('/' + name, read('site/' + name))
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
  await page.goto('http://127.0.0.1:' + server.address().port)
  await page.locator('output').filter({ hasText: '$20' }).waitFor()
  assert.deepEqual(errors, [])
})

test('follow named re-exports, dynamic namespace lookups and fully unused modules', async t => {
  const { cwd, build, write } = project(t)
  write('rules.mjs', "export { price as quote, receipt } from './tour.blasto'")
  write('page.mjs', "import { quote, receipt } from './rules.mjs'; export const three = quote(3)")
  assert.deepEqual(build('alias').functions, ['price'])
  // Serve the generated sibling asset to Node just as a browser server does.
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.protocol, 'file:')
    return new Response(readFileSync(url))
  })
  const api = await import(pathToFileURL(join(cwd, 'alias/main.mjs')))
  assert.equal(api.three, 15)
  write('page.mjs', "import * as shop from './tour.blasto'; export const get = key => shop[key]")
  assert.deepEqual(build('all').functions, ['price', 'receipt', 'average'])
  const all = await import(pathToFileURL(join(cwd, 'all/main.mjs')))
  assert.equal(all.get('receipt')('Mia'), 'Tour receipt for Mia')
  assert.equal(all.get('average')(20, 5), 4)
  write('page.mjs', "import { price } from './tour.blasto'; export const fixed = 12")
  assert.deepEqual(build('empty'), { functions: [], releaseBytes: 0, wasmBytes: 0, gzipBytes: 0 })
  assert.deepEqual(readdirSync(join(cwd, 'empty')), ['main.mjs'])
  assert.equal((await import(pathToFileURL(join(cwd, 'empty/main.mjs')))).fixed, 12)
})

test('reject invalid selections, unsupported imports, overwrites and oversize builds', t => {
  const { cwd, build, read, write } = project(t)
  assert.throws(() => build('site', ['--function', 'receipt']), /not exported/)
  assert.throws(() => build('site', ['--function', 'price()']), /plain function/)
  assert.throws(() => build('site', [...allowed, '--max-wasm-bytes', '1']), /exceeds the limit/)
  write('page.mjs', "import { price } from './other.blasto'; console.log(price(4))")
  assert.throws(() => build('site'), /configured Blasto file/)
  write('page.mjs', "export const x = import('./tour.blasto')")
  assert.throws(() => build('site'), /static imports/)
  assert.ok(!existsSync(join(cwd, 'site')))
  write('page.mjs', 'export const fixed = 1')
  write('site', 'existing')
  assert.throws(() => build('site'), /EEXIST/)
  assert.equal(read('site').toString(), 'existing')
})
