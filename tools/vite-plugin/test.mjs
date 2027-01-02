import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { build, createServer } from 'vite'
import blasto from './index.mjs'

const compiler = process.env.BLASTO ? resolve(process.env.BLASTO) : 'blasto'
const modules = { 'price.blasto': ['price'] }

async function project(t) {
  const root = await mkdtemp(join(tmpdir(), 'blasto shop '))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, 'package.json'), '{"type":"module"}')
  await writeFile(join(root, 'index.html'), '<script type="module" src="./main.js"></script>')
  await writeFile(join(root, 'main.js'), `
    import { price } from './price.blasto'
    globalThis.blastoResult = price(3)
  `)
  await writeFile(join(root, 'price.blasto'), `
    import { unit } from "./unit.blasto";
    export function price(count: u32): u32 { return unit() * count; }
    function main(): void {}
  `)
  await writeFile(join(root, 'unit.blasto'), 'export function unit(): u32 { return 4; }')
  return {
    root, configFile: false, logLevel: 'silent', base: '/shop/',
    plugins: [blasto({ compiler, modules })],
    build: { modulePreload: false, assetsInlineLimit: 1_000_000 },
    optimizeDeps: { noDiscovery: true },
    server: { host: '127.0.0.1', port: 0 },
  }
}

async function release(config) {
  const kit = join(config.root, 'reference')
  execFileSync(compiler, ['build', join(config.root, 'price.blasto'), '--emit=browser',
    '--release', '-o', kit, '--function', 'price'], { cwd: config.root })
  return readFile(join(kit, 'program.wasm'))
}

test('production bundle loads a hashed, external Wasm asset under the configured base', async t => {
  const config = await project(t)
  await build(config)
  const assets = join(config.root, 'dist', 'assets')
  const files = await readdir(assets)
  const js = files.find(name => name.endsWith('.js'))
  assert.doesNotMatch(await readFile(join(assets, js), 'utf8'), /location\.reload|import\.meta\.hot/)
  const wasm = files.filter(name => name.endsWith('.wasm'))
  assert.equal(wasm.length, 1)
  assert.match(wasm[0], /^program-.+\.wasm$/)
  const bytes = await readFile(join(assets, wasm[0]))
  assert.deepEqual(bytes, await release(config))
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.signal, undefined)
    assert.equal(url.pathname, '/shop/assets/' + wasm[0])
    return new Response(bytes)
  })
  t.after(() => { delete globalThis.blastoResult })
  await import(pathToFileURL(join(assets, js)))
  assert.equal(globalThis.blastoResult, 12)
})

test('loadTimeoutMs accepts only whole milliseconds in the timer range', () => {
  for (const value of [null, true, '100', 0, -1, 1.5, NaN, Infinity, 2_147_483_648]) {
    assert.throws(() => blasto({ modules, loadTimeoutMs: value }), /loadTimeoutMs/)
  }
  for (const loadTimeoutMs of [1, 2_147_483_647]) blasto({ modules, loadTimeoutMs })
})

test('a timed out Wasm fetch rejects the production import', async t => {
  const config = await project(t)
  config.plugins = [blasto({ compiler, modules, hotErrors: 'event', loadTimeoutMs: 1234 })]
  await build(config)
  const assets = join(config.root, 'dist', 'assets')
  const js = (await readdir(assets)).find(name => name.endsWith('.js'))
  assert.doesNotMatch(await readFile(join(assets, js), 'utf8'), /blasto:error|blasto:recovered/)
  const controller = new AbortController()
  const timeout = new DOMException('Download timed out', 'TimeoutError')
  t.mock.method(AbortSignal, 'timeout', ms => {
    assert.equal(ms, 1234)
    return controller.signal
  })
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    assert.equal(signal, controller.signal)
    controller.abort(timeout)
    throw new Error('Download interrupted')
  })
  await assert.rejects(import(pathToFileURL(join(assets, js))), error => error === timeout)
  assert.equal(globalThis.blastoResult, undefined)
})

test('stripSymbols drops only optional metadata before Vite hashes the asset', async t => {
  const config = await project(t)
  async function bundle(stripSymbols) {
    await build({ ...config, plugins: [blasto({ compiler, modules, stripSymbols })] })
    const assets = join(config.root, 'dist', 'assets')
    const files = await readdir(assets)
    const file = files.find(name => name.endsWith('.wasm'))
    const bytes = await readFile(join(assets, file))
    const js = await readFile(join(assets, files.find(name => name.endsWith('.js'))), 'utf8')
    assert.ok(js.includes('/shop/assets/' + file))
    return { file, bytes, module: new WebAssembly.Module(bytes) }
  }

  const full = await bundle(false)
  const small = await bundle(true)
  const sections = WebAssembly.Module.customSections
  for (const name of ['name', 'producers']) {
    assert.equal(sections(small.module, name).length, 0)
    if (sections(full.module, name).length) {
      assert.ok(small.bytes.length < full.bytes.length)
      assert.notEqual(small.file, full.file)
    }
  }
  for (const name of ['blasto.browser.v1', 'target_features']) {
    assert.deepEqual(sections(small.module, name), sections(full.module, name))
  }
  assert.equal(sections(small.module, 'blasto.browser.v1').length, 1)
})

test('dev server serves a self-accepting module and rebuilds a changed local dependency', { timeout: 30000 }, async t => {
  const config = await project(t)
  const reference = await release(config)
  config.plugins = [blasto({ compiler, modules, stripSymbols: true, loadTimeoutMs: 5678 })]
  const server = await createServer(config)
  try {
    await server.listen()
    const origin = server.resolvedUrls.local[0]
    async function request(path) {
      const response = await fetch(new URL(path, origin))
      if (!response.ok) assert.fail(await response.text())
      return response
    }
    async function price(expected) {
      const js = await (await request('price.blasto?import')).text()
      assert.match(js, /export \{ fn0 as price \}/)
      assert.match(js, /import\.meta\.hot\.accept\(\)/)
      assert.match(js, /AbortSignal\.timeout\(5678\)/)
      const refs = [...js.matchAll(/from "([^"]+)"/g)].map(match => match[1])
        .filter(path => !path.endsWith('/@vite/client'))
      assert.equal(refs.length, 2, js)
      const adapter = await (await request(refs[0])).text()
      const asset = await (await request(refs[1])).text()
      const path = /export default "([^"]+)"/.exec(asset)?.[1]
      assert.ok(path, asset)
      const wasm = await (await request(path)).arrayBuffer()
      if (expected) assert.deepEqual(Buffer.from(wasm), expected)
      const { Blasto } = await import('data:text/javascript;base64,' + Buffer.from(adapter).toString('base64'))
      const api = await Blasto.load(await WebAssembly.compile(wasm))
      return api.price(3)
    }
    assert.equal(await price(reference), 12)
    // A file change can arrive before Vite invalidates the old module.
    // Wait for the same update that tells the browser to fetch the new one.
    const hot = server.environments.client.hot
    const send = hot.send.bind(hot)
    const changed = Promise.withResolvers()
    t.mock.method(hot, 'send', (payload, ...args) => {
      const result = send(payload, ...args)
      if (payload.type === 'update' && payload.updates.some(item => item.path === '/price.blasto')) {
        changed.resolve()
      }
      return result
    })
    await writeFile(join(config.root, 'unit.blasto'), 'export function unit(): u32 { return 6; }')
    await changed.promise
    assert.equal(await price(), 18)
  } finally {
    await server.close()
  }
})

test('rejects unlisted files and invalid module configuration', async t => {
  const config = await project(t)
  const run = modules => build({ ...config, plugins: [blasto({ compiler, modules })] })
  await assert.rejects(run({}), /Select public functions/)
  await assert.rejects(run({ '../price.blasto': ['price'] }), /inside the project/)
  await assert.rejects(run({ 'price.blasto': ['x;'] }), /plain function names/)
  await assert.rejects(run({ 'price.blasto': ['price', 'price'] }), /plain function names/)
  await assert.rejects(run({ 'price.blasto': ['missing'] }), /pure helper/)
})

test('event reporting still fails a broken initial load and production build', async t => {
  const config = await project(t)
  await writeFile(join(config.root, 'unit.blasto'), 'export function unit(): u32 { return missing; }')
  config.plugins = [blasto({ compiler, modules, hotErrors: 'event' })]
  await assert.rejects(build(config), /missing/)
  const server = await createServer(config)
  try {
    // A new tab has no previous Wasm module. It must fail before dispatching an event.
    const plugin = config.plugins[0]
    const raw = await plugin.load.call({ warn() {} }, join(config.root, 'price.blasto'))
    assert.doesNotMatch(raw, /missing/)
    await assert.rejects(import('data:text/javascript;base64,' + Buffer.from(raw).toString('base64')),
      /Blasto compilation failed/)
  } finally {
    await server.close()
  }
})
