// Build the same signature with two different field types. Both sides of a
// browser call must agree on the full schema, including nested interfaces.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'

const cwd = mkdtempSync(join(tmpdir(), 'blasto records '))
const compiler = resolve(process.argv[2])
const cart = `
export interface Item { name: string; cents: u32; }
export interface Cart { items: Item[]; vip: boolean; }
export interface Unused { privateNote: string; }
export function check(cart: Cart): Cart { return cart; }
export function total(items: Item[]): u32 { return items.reduce((sum, item) => sum + item.cents, 0); }
export function sale(items: Item[]): Item[] { return items.filter(item => item.cents <= 50); }
export function charge(fee: u32): (cents: u32) => u32 {
    return (cents: u32): u32 => cents + fee;
}
export function prices(items: Item[], fee: u32): u32[] {
    const add = charge(fee);
    const addFee = (item: Item): u32 => add(item.cents);
    return transform(items, addFee);
}
export function transform(items: Item[], change: (item: Item) => u32): u32[] {
    return items.map(change);
}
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
  const callbacks = `
export function apply(before: (privateValue: u32) => u32, n: u32, after: (x: u32) => u32): u32 {
    return after(before(n));
}
export function adjust(items: u32[], change: (n: u32) => u32): u32[] {
    return items.map(change);
}
export function unchanged(n: u32): u32 { return n; }
function main(): void {}`
  for (const persistent of [false, true]) {
    const { api: methods, types: declarations } = await build(persistent ? 'cached-calls' : 'calls',
      callbacks, ['apply', 'adjust', 'unchanged'], persistent ? ['--persistent', '--release'] : [])
    assert.ok(!declarations.includes('privateValue'))
    const seen = []
    assert.equal(methods.apply(n => { seen.push(n); return n }, 4294967295, n => n), 4294967295)
    assert.deepEqual(seen, [4294967295])
    assert.deepEqual(methods.adjust([1, 2], n => n + 1), [2, 3])
    assert.equal(methods.apply(n => n * 2, 5, n => n + 3), 13)
    assert.throws(() => methods.adjust([], 1), TypeError)
    for (const value of [-1, 4294967296, 1.5, NaN, 2n, '1', Promise.resolve(1)]) {
      assert.throws(() => methods.adjust([1], () => value), /callback result/)
      assert.equal(methods.unchanged(4), 4)
    }
    assert.throws(() => methods.adjust([1], async () => { throw new Error('async') }), /synchronous u32/)
    let called = false
    assert.throws(() => methods.adjust([1], () => ({ then() { called = true } })), /synchronous u32/)
    const fromOtherRealm = runInNewContext('async () => { throw new Error("other realm") }')
    assert.throws(() => methods.adjust([1], fromOtherRealm), /synchronous u32/)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(called, false)
    assert.throws(() => methods.adjust([1], () => { throw 'bad input' }), e => e.cause === 'bad input')
    assert.throws(() => methods.adjust([1], methods.unchanged), e => /same Blasto module/.test(e.cause))
    assert.deepEqual(methods.adjust([2], n => n * 3), [6])
  }
  const tree = await build('tree', `
export interface Folder { name: string; children: Folder[]; }
export interface Branch { children: Branch[]; folder: Folder; }
export function copy(folder: Folder): Folder { return folder; }
export function branch(value: Branch): Branch { return value; }
function main(): void {}`, ['copy', 'branch'], ['--persistent'])
  let folder = { name: 'Tea', children: [] }
  for (let i = 1; i < 16; i++) folder = { name: 'Menu', children: [folder] }
  assert.deepEqual(tree.api.copy(folder), folder)
  assert.throws(() => tree.api.copy({ name: 'Home', children: [folder] }), RangeError)
  // A different record type never consumes a folder level.
  const branch = { children: [], folder }
  assert.deepEqual(tree.api.branch(branch), branch)
  assert.throws(() => tree.api.branch({ children: [], folder: { name: 'Home', children: [folder] } }), RangeError)
  const cycle = { name: 'Loop', children: [] }
  cycle.children.push(cycle)
  assert.throws(() => tree.api.copy(cycle), RangeError)
  assert.deepEqual(tree.api.copy(folder), folder)

  await assert.rejects(build('callback', cart, ['transform']), /browser entry cannot take a callback/)
  await assert.rejects(build('factory', cart, ['charge']), /browser entry cannot return a function/)
  const branches = await build('branches', `
export interface Node { title?: string; nodes: Node[] | null; }
export function copy(node: Node): Node { return node; }
function main(): void {}`, ['copy'], ['--persistent'])
  const nested = { nodes: [{ title: 'Tea', nodes: null }] }
  assert.deepEqual(branches.api.copy(nested), nested)
  assert.throws(() => branches.api.copy({ nodes: [{}] }), TypeError)
  assert.deepEqual(branches.api.copy({ nodes: null }), { nodes: null })

  const names = ['check', 'total', 'first', 'sale', 'prices']
  const { api, types, Blasto } = await build('kit', cart, names)
  assert.match(types, /readonly "items": ReadonlyArray<BlastoRecord_Item>/)
  const items = [{ name: 'Tea', cents: 25 }, { name: '🍰', cents: 100 }]
  const original = { vip: false, items }
  const saved = await build('persistent', cart, names, ['--persistent'])
  // The first persistent call also encodes the program name on startup.
  assert.equal(saved.api.total([]), 0)
  // More ASCII records should change the payload size without requiring
  // extra UTF-8 buffers to measure each key, value and separator.
  function countEncodes(count) {
    const rows = Array(count).fill(items[0])
    const encode = TextEncoder.prototype.encode
    let calls = 0
    try {
      TextEncoder.prototype.encode = function (text) {
        calls++
        return encode.call(this, text)
      }
      assert.equal(saved.api.total(rows), count * 25)
    } finally {
      TextEncoder.prototype.encode = encode
    }
    return calls
  }
  assert.equal(countEncodes(64), countEncodes(1))

  // Count bytes after JSON escaping, including the list and record syntax.
  // Use a scalar reply so the output budget cannot mask an input error.
  const limit = 1024 * 1024
  const item = name => [{ name, cents: 25 }]
  const room = limit - Buffer.byteLength(JSON.stringify(item('')))
  for (const unit of ['A', 'é', '🍰', '"\n\\']) {
    const width = Buffer.byteLength(JSON.stringify(unit)) - 2
    const exact = unit.repeat(Math.floor(room / width)) + 'x'.repeat(room % width)
    assert.equal(Buffer.byteLength(JSON.stringify(item(exact))), limit)
    for (const version of [api, saved.api]) {
      assert.equal(version.total(item(exact)), 25)
      assert.throws(() => version.total(item(exact + 'x')), /exceeds 1 MiB of JSON/)
      assert.equal(version.total(items), 125)
    }
  }
  assert.equal(saved.api.total(items), 125)
  assert.deepEqual(saved.api.check(original), original)
  assert.deepEqual(saved.api.sale(items), [items[0]])
  assert.equal(saved.api.first(['茶']), '茶')
  assert.equal(saved.api.total([]), 0)
  assert.deepEqual(saved.api.prices(items, 2), [27, 102])
  assert.throws(() => saved.api.prices(items, 4294967295))
  assert.deepEqual(saved.api.prices(items, 0), [25, 100])
  assert.equal(api.total(items), 125)
  assert.deepEqual(api.check(original), original)
  assert.deepEqual(api.sale(items), [items[0]])
  assert.deepEqual(api.sale([]), [])
  assert.deepEqual(api.prices(items, 2), [27, 102])
  assert.deepEqual(api.prices(items, 5), [30, 105])
  assert.throws(() => api.prices(items, 4294967295))
  assert.deepEqual(api.prices(items, 0), [25, 100])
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
  const preview = cart.replace('vip: boolean', 'vip?: boolean') + `
export function members(carts: Cart[], fallback: boolean): u32 {
    const included = (cart: Cart): boolean => cart.vip ?? fallback;
    return carts.filter(included).length;
}`
  const optional = await build('optional', preview, [...names, 'members'])
  const carts = [{ items }, original, { items, vip: true }]
  assert.equal(optional.api.members(carts, false), 1)
  assert.equal(optional.api.members(carts, true), 2)
  await assert.rejects(Blasto.load(optional.program), /signature/)
  assert.match(optional.types, /readonly "vip"\?: boolean/)
  assert.deepEqual(optional.api.check({ items }), { items })
  assert.deepEqual(optional.api.check(original), original)
  for (const bad of [{ items, vip: null }, { items, vip: undefined }, { items, extra: true }, { vip: false }, { items: [{ cents: 20 }] }, {}]) {
    assert.throws(() => optional.api.check(bad), TypeError)
  }
  const nullable = await build('nullable', cart.replace('vip: boolean', 'vip: boolean | null'), names)
  await assert.rejects(Blasto.load(nullable.program), /signature/)
  await assert.rejects(optional.Blasto.load(nullable.program), /signature/)
  assert.match(nullable.types, /readonly "vip": boolean \| null/)
  assert.deepEqual(nullable.api.check({ items, vip: null }), { items, vip: null })
  assert.deepEqual(nullable.api.check(original), original)
  for (const bad of [{ items }, { items, vip: undefined }, { items, vip: 0 }, { vip: null }]) {
    assert.throws(() => nullable.api.check(bad), TypeError)
  }
  await assert.rejects(build('wide', 'interface Id { n: u64; } function echo(id: Id): Id { return id; } function main(): void {}', ['echo']), /64-bit/)
  if (process.argv[3]) {
    writeFileSync(join(cwd, 'consumer.mts'), `
import { Blasto } from './kit/blasto.mjs'
import { Blasto as Calls } from './calls/blasto.mjs'
const calls = await Calls.load()
const changed: number = calls.apply(n => n, 4, n => n + 1)
// @ts-expect-error callback must return a number
calls.adjust([1], n => String(n))
// @ts-expect-error callback must be synchronous
calls.adjust([], async n => n)
import { Blasto as Preview } from './optional/blasto.mjs'
import { Blasto as Nullable } from './nullable/blasto.mjs'
const nullable = await Nullable.load()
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
const unknown: boolean | null = nullable.check({ items, vip: null }).vip
// @ts-expect-error nullable fields are required
nullable.check({ items })
// @ts-expect-error undefined is not null
nullable.check({ items, vip: undefined })
// @ts-expect-error nullable results require narrowing
const checked: boolean = nullable.check({ items, vip: true }).vip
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
