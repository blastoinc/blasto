// Build the same signature with two different field types. Both sides of a
// browser call must agree on the full schema, including nested interfaces.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const cwd = mkdtempSync(join(tmpdir(), 'blasto records '))
const compiler = resolve(process.argv[2])
const cart = `
export interface Item { name: string; cents: u32; }
export interface Cart { items: Item[]; vip: boolean; }
export interface Unused { privateNote: string; }
export function check(cart: Cart): Cart { return cart; }
export function total(items: Item[]): u32 { return items.reduce((sum, item) => sum + item.cents, 0); }
export function sale(items: Item[]): Item[] { return items.filter(item => item.cents <= 50); }
export function first(names: string[]): string { return names[0] ?? "empty"; }
function main(): void {}`

async function build(dir, source, names, options = []) {
  writeFileSync(join(cwd, 'cart.blasto'), source)
  execFileSync(compiler, ['build', 'cart.blasto', '--emit=browser',
    ...names.flatMap(name => ['--function', name]), ...options, '-o', dir], { cwd })
  const { Blasto } = await import(pathToFileURL(join(cwd, dir, 'blasto.mjs')))
  const bytes = readFileSync(join(cwd, dir, 'program.wasm'))
  const types = readFileSync(join(cwd, dir, 'blasto.d.mts'), 'utf8')
  for (const artifact of [bytes, types, readFileSync(join(cwd, dir, 'blasto.mjs'))]) {
    assert.ok(!artifact.includes('privateNote'))
  }
  const program = await WebAssembly.compile(bytes)
  return { Blasto, program, types, api: await Blasto.load(program) }
}

try {
  const names = ['check', 'total', 'first', 'sale']
  const { api, types, Blasto } = await build('kit', cart, names)
  assert.match(types, /readonly "items": ReadonlyArray<BlastoRecord_Item>/)
  const items = [{ name: 'Tea', cents: 25 }, { name: '🍰', cents: 100 }]
  const original = { vip: false, items }
  const saved = await build('persistent', cart, names, ['--persistent'])
  assert.equal(saved.api.total(items), 125)
  assert.deepEqual(saved.api.check(original), original)
  assert.deepEqual(saved.api.sale(items), [items[0]])
  assert.equal(saved.api.first(['茶']), '茶')
  assert.equal(saved.api.total([]), 0)
  assert.equal(api.total(items), 125)
  assert.deepEqual(api.check(original), original)
  assert.deepEqual(api.sale(items), [items[0]])
  assert.deepEqual(api.sale([]), [])
  assert.notEqual(api.check(original).items, items)
  assert.equal(api.first([]), 'empty')
  assert.equal(api.first(['a\0b']), 'a\0b')
  assert.equal(api.total(Array(1024).fill(items[0])), 25600)
  assert.throws(() => api.total(Array(1025).fill(items[0])), RangeError)
  assert.throws(() => api.first(['😀'.repeat(262144)]), RangeError)
  assert.throws(() => api.total(new Array(1)), TypeError)
  assert.throws(() => api.total([{ name: 'tea', cents: -1 }]), RangeError)
  for (const bad of [null, [], { items }, { items, vip: 0 }, { ...original, extra: undefined },
    { items: [null], vip: true }, { items: [{ name: 'x', cents: NaN }], vip: true }]) {
    assert.throws(() => api.check(bad), TypeError)
  }
  assert.equal(api.total(items), 125)
  const other = await build('other', cart.replace('vip: boolean', 'vip: string'), names)
  await assert.rejects(Blasto.load(other.program), /signature/)
  const optional = await build('optional', cart.replace('vip: boolean', 'vip?: boolean'), names)
  await assert.rejects(Blasto.load(optional.program), /signature/)
  assert.match(optional.types, /readonly "vip"\?: boolean/)
  assert.deepEqual(optional.api.check({ items }), { items })
  assert.deepEqual(optional.api.check(original), original)
  for (const bad of [{ items, vip: null }, { items, vip: undefined }, { items, extra: true }, { vip: false }, { items: [{ cents: 20 }] }, {}]) {
    assert.throws(() => optional.api.check(bad), TypeError)
  }
  await assert.rejects(build('wide', 'interface Id { n: u64; } function echo(id: Id): Id { return id; } function main(): void {}', ['echo']), /64-bit/)
  if (process.argv[3]) {
    writeFileSync(join(cwd, 'consumer.mts'), `
import { Blasto } from './kit/blasto.mjs'
import { Blasto as Preview } from './optional/blasto.mjs'
const preview = await Preview.load()
const shop = await Blasto.load()
const items = [{ name: 'Tea', cents: 25 }] as const
const total: number = shop.total(items)
const cheap: number = shop.sale(items)[0].cents
const vip: boolean = shop.check({ items, vip: true }).vip
const maybe: boolean | undefined = preview.check({ items }).vip
// @ts-expect-error optional fields can be absent
const required: boolean = preview.check({ items }).vip
// @ts-expect-error null is not a missing field
preview.check({ items, vip: null })
// @ts-expect-error a price is required
shop.total([{ name: 'Tea' }])
// @ts-expect-error wrong field type
shop.check({ items, vip: 'no' })
`)
    execFileSync(process.execPath, [resolve(process.argv[3]), '--strict', '--noEmit',
      '--module', 'NodeNext', '--target', 'ES2022', 'consumer.mts'], { cwd, stdio: 'inherit' })
  }
  console.log('Browser record and list calls passed.')
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
