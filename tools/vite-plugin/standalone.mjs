// Regression for users importing the generated adapter directly, without the plugin.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'

test('Vite discovers the Wasm asset from Blasto.load() without a plugin', async t => {
  const root = await mkdtemp(join(tmpdir(), 'blasto standalone '))
  t.after(() => rm(root, { recursive: true, force: true }))
  const compiler = process.env.BLASTO ? resolve(process.env.BLASTO) : 'blasto'
  await writeFile(join(root, 'price.blasto'), `
    export function price(count: u32): u32 { return count * 4; }
    function main(): void {}
  `)
  execFileSync(compiler, [
    'build', 'price.blasto', '--emit=browser', '--release', '--function', 'price', '-o', 'kit',
  ], { cwd: root })
  await writeFile(join(root, 'package.json'), '{"type":"module"}')
  await writeFile(join(root, 'index.html'), '<script type="module" src="./main.js"></script>')
  await writeFile(join(root, 'main.js'), `
    import { Blasto } from './kit/blasto.mjs'
    const shop = await Blasto.load()
    globalThis.blastoResult = shop.price(3)
  `)
  await build({
    root, configFile: false, logLevel: 'silent', base: '/store/',
    build: { modulePreload: false },
  })

  const assets = join(root, 'dist', 'assets')
  const files = await readdir(assets)
  const wasm = files.filter(name => name.endsWith('.wasm'))
  assert.equal(wasm.length, 1)
  assert.match(wasm[0], /^program-.+\.wasm$/)
  const bytes = await readFile(join(assets, wasm[0]))
  assert.deepEqual(bytes, await readFile(join(root, 'kit', 'program.wasm')))
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.pathname, '/store/assets/' + wasm[0])
    return new Response(bytes)
  })
  t.after(() => { delete globalThis.blastoResult })
  await import(pathToFileURL(join(assets, files.find(name => name.endsWith('.js')))))
  assert.equal(globalThis.blastoResult, 12)
})
