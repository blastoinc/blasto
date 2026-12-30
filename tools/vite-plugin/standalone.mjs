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

test('a private npm package loads in Node, TypeScript and Vite from its installed location', async t => {
  const root = await mkdtemp(join(tmpdir(), 'blasto package '))
  t.after(() => rm(root, { recursive: true, force: true }))
  const compiler = process.env.BLASTO ? resolve(process.env.BLASTO) : 'blasto'
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: 'pipe' })
  const npm = args => run('npm', [...args, '--offline', '--ignore-scripts', '--no-audit', '--no-fund'])
  await writeFile(join(root, 'shop.blasto'), `
    export function price(count: u32): u32 { return count * 4; }
    export function greeting(): string { return "Hello"; }
    function main(): void {}
  `)
  const args = ['build', 'shop.blasto', '--emit=browser', '--release', '--persistent',
    '--function', 'price', '--function', 'greeting', '-o', 'kit', '--npm-package']
  assert.throws(() => run(compiler, [...args, '../bad']), /--npm-package/)
  assert.throws(() => run(compiler, ['build', 'shop.blasto', '--npm-package', 'bad']), /--emit=browser/)
  run(compiler, [...args, '@shop/prices'])
  const pkg = JSON.parse(await readFile(join(root, 'kit/package.json'), 'utf8'))
  assert.equal(pkg.private, true)
  assert.equal(pkg.name, '@shop/prices')
  const [packed] = JSON.parse(npm(['pack', './kit', '--json']))
  assert.deepEqual(packed.files.map(f => f.path).sort(),
    ['blasto.d.mts', 'blasto.mjs', 'node.mjs', 'package.json', 'program.wasm'])
  await writeFile(join(root, 'package.json'), '{"private":true,"type":"module"}')
  await rm(join(root, 'kit'), { recursive: true })
  npm(['install', './' + packed.filename])
  const code = `
    import { Blasto } from '@shop/prices'
    const shop = await Blasto.load()
    console.log(shop.price(3), shop.greeting())
  `
  await writeFile(join(root, 'main.js'), code)
  assert.equal(run(process.execPath, ['main.js']).trim(), '12 Hello')
  await writeFile(join(root, 'check.mts'), code + `
    const price: number = shop.price(2)
    // @ts-expect-error a price needs a number
    shop.price('2')
    // @ts-expect-error main is private
    shop.main()
  `)
  const { fileURLToPath } = await import('node:url')
  run(process.execPath, [fileURLToPath(import.meta.resolve('typescript/bin/tsc')),
    '--noEmit', '--strict', '--target', 'ES2022', '--module', 'NodeNext', 'check.mts'])
  await writeFile(join(root, 'index.html'), '<script type="module" src="./main.js"></script>')
  await build({ root, configFile: false, logLevel: 'silent', build: { modulePreload: false } })
  const assets = join(root, 'dist', 'assets')
  const files = await readdir(assets)
  const bytes = await readFile(join(assets, files.find(name => name.endsWith('.wasm'))))
  t.mock.method(globalThis, 'fetch', async url => {
    assert.ok(url.pathname.endsWith('.wasm'))
    return new Response(bytes)
  })
  const log = t.mock.method(console, 'log', () => {})
  await import(pathToFileURL(join(assets, files.find(name => name.endsWith('.js')))))
  assert.deepEqual(log.mock.calls.at(-1).arguments, [12, 'Hello'])
})
