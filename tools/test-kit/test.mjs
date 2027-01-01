import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { capture, checkCoverage, compare, validate } from './kit.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const sample = join(here, 'example', 'tea')
const read = path => readFileSync(path, 'utf8')
const suite = () => JSON.parse(read(sample + '.cases.json'))
function project(t) {
  const temp = mkdtempSync(join(tmpdir(), 'test kit '))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const base = join(temp, 'tea')
  const source = base + '.blasto'
  const cases = base + '.cases.json'
  const snap = base + '.snap.json'
  copyFileSync(sample + '.blasto', source)
  copyFileSync(sample + '.cases.json', cases)
  const run = (...options) => {
    const result = spawnSync(process.execPath, [join(here, 'run.mjs'), source, ...options],
      { encoding: 'utf8', timeout: 120000 })
    if (result.error) throw result.error
    return result
  }
  return { source, cases, snap, run }
}

test('check native tests first, then compare real browser Wasm with local fakes', t => {
  const { source, cases, snap, run } = project(t)
  const reviewed = read(sample + '.snap.json')
  writeFileSync(snap, reviewed)
  const pass = run()
  assert.equal(pass.status, 0, pass.stderr)
  assert.match(pass.stdout, /2 tests passed. Called 2 of 2 helpers/)
  assert.match(pass.stdout, /order × 2, menu × 3/)
  assert.match(pass.stdout, /3 snapshots matched/)
  const inputs = suite()
  inputs.cases[0].args[1].$mock[0][1] = 150
  writeFileSync(cases, JSON.stringify(inputs))
  const diff = run()
  assert.equal(diff.status, 1)
  assert.match(diff.stderr, /"cents":275/)
  assert.match(diff.stderr, /"cents":300/)
  assert.equal(read(snap), reviewed)
  const updated = run('--update')
  assert.equal(updated.status, 0, updated.stderr)
  assert.equal(read(snap), reviewed.replace('"cents": 275', '"cents": 300'))
  assert.equal(read(source), read(sample + '.blasto'))
})

test('a bad call, a coverage miss or a failed assertion blocks even an explicit update', t => {
  const { source, cases, snap, run } = project(t)
  const reviewed = read(sample + '.snap.json')
  writeFileSync(snap, reviewed)
  const inputs = suite()
  inputs.cases[0].args[1].$mock.reverse()
  writeFileSync(cases, JSON.stringify(inputs))
  function reject(pattern) {
    const result = run('--update')
    assert.equal(result.status, 1)
    assert.match(result.stderr, pattern)
    assert.equal(read(snap), reviewed)
  }
  reject(/call 1 expected 2, received 1/)
  inputs.requireCoverage.push('unknown')
  writeFileSync(cases, JSON.stringify(inputs))
  reject(/Tests must call helper: unknown/)
  // Deliberately wrong expectation in the private copy of this reviewed example.
  writeFileSync(source, read(source).replace('=== 550', '=== 549'))
  reject(/"ok":false/)
})

test('check stock before price even when either order gives the same total', t => {
  const { source, cases, snap, run } = project(t)
  const stock = join(here, 'example', 'stock')
  copyFileSync(stock + '.blasto', source)
  const inputs = JSON.parse(read(stock + '.cases.json'))
  const reviewed = read(stock + '.snap.json')
  writeFileSync(snap, reviewed)
  writeFileSync(cases, JSON.stringify(inputs))
  const pass = run()
  assert.equal(pass.status, 0, pass.stderr)
  assert.match(pass.stdout, /3 snapshots matched/)
  // Ask for the second stock check before pricing the first drink.
  inputs.cases[0].mockOrder = [2, 2, 3]
  writeFileSync(cases, JSON.stringify(inputs))
  const failed = run('--update')
  assert.equal(failed.status, 1)
  assert.match(failed.stderr, /Only tea is in stock: mock call 2 expected argument 2, received 3/)
  assert.equal(read(snap), reviewed)
})

test('mock order counts every call by argument position and resets per case', () => {
  const item = JSON.parse(read(join(here, 'example', 'stock.cases.json'))).cases[0]
  const check = mockOrder => validate({ requireCoverage: [], cases: [{ ...item, mockOrder }] })
  for (const bad of [null, 2, '232', [], [2, 3], [2, 3, 2, 2], [2, 3, 3], [2, 2, 2]]) {
    assert.throws(() => check(bad), /mockOrder/)
  }
  for (const bad of [0, 1, -1, 4, 2.5, '2', true, null]) {
    assert.throws(() => check([bad, 3, 2]), /mockOrder/)
  }
  const ordered = { quote([a, b], stock, price) { stock(a); const total = price(a); stock(b); return total } }
  const early = { quote([a, b], stock, price) { const total = price(a); stock(a); stock(b); return total } }
  for (let i = 0; i < 2; i++) {
    assert.throws(() => capture(early, item), /mock call 1 expected argument 2, received 3/)
    assert.equal(capture(ordered, item).value, 250)
  }
  const independent = { ...item }
  delete independent.mockOrder
  assert.deepEqual(capture(early, independent), capture(ordered, item))
})

test('mock schedules require exact arguments and counts, including zero', () => {
  const api = { order: (drinks, price) => drinks.map(price) }
  const input = suite().cases[1]
  assert.deepEqual(capture(api, input).value, [250, 0])
  assert.deepEqual(capture(api, input).value, [250, 0])
  input.args[0] = [1]
  assert.throws(() => capture(api, input), /expected 2 calls, received 1/)
  input.args[1].$mock = []
  assert.throws(() => capture(api, input), /unexpected call with 1/)
  for (const bad of [[0, -1], [4294967296, 1], [0, 1.1], [1]]) {
    input.args[1].$mock = [bad]
    assert.throws(() => validate({ requireCoverage: [], cases: [input] }), /pairs of u32/)
  }
  assert.throws(() => validate({ requireCoverage: [], cases: [] }), /at least one case/)
  const first = suite().cases[0]
  assert.throws(() => validate({ requireCoverage: [], cases: [first, first] }), /Duplicate case/)
  const report = { schema: 1, ok: true, tests: 1, failures: [],
    coverage: { covered: 0, total: 1, calls: { menu: 0 }, uncovered: ['menu'] } }
  assert.throws(() => checkCoverage(report, ['menu']), /Tests must call helper: menu/)
})

test('never silently create, replace an unrelated file or follow snapshot links', t => {
  const { source, snap, run } = project(t)
  const actual = [{ name: 'empty', value: [] }]
  assert.throws(() => compare(snap, actual, false), /Snapshot mismatch/)
  assert.ok(!existsSync(snap))
  assert.equal(run('--updat').status, 1)
  assert.ok(!existsSync(snap))
  compare(snap, actual, true)
  compare(snap, actual, false)
  writeFileSync(snap, '{}')
  assert.throws(() => compare(snap, actual, true), /Unrecognized snapshot/)
  assert.equal(read(snap), '{}')
  if (process.platform !== 'win32') {
    symlinkSync(source, snap + '.link')
    assert.throws(() => compare(snap + '.link', actual, true), /regular snapshot/)
    assert.equal(read(source), read(sample + '.blasto'))
  }
})

test('64-bit arguments use decimal strings and never pass through Number', () => {
  const item = { name: 'Ticket', call: 'ticket', args: [] }
  const check = arg => {
    item.args = [arg]
    validate({ requireCoverage: [], cases: [item] })
    return capture({ ticket: n => n }, item).value
  }
  for (const n of [0n, -9223372036854775808n, 18446744073709551615n, 9007199254740993n]) {
    assert.equal(check({ $bigint: String(n) }), n)
  }
  for (const bad of [0, true, {}, null, [], '', '01', '1.0', '1e2', '-0', '+4', ' 3', '3\n',
    '0xff', '18446744073709551616', '-9223372036854775809', '1'.repeat(100)]) {
    assert.throws(() => check({ $bigint: bad }), /Ticket: .*\$bigint/)
  }
  assert.throws(() => check({ $bigint: '1', $mock: [] }), /decimal integer/)
  assert.equal(check('9007199254740993'), '9007199254740993')
})

test('browser snapshots distinguish adjacent ticket numbers, money and text', t => {
  const { source, cases, snap, run } = project(t)
  const tickets = join(here, 'example', 'tickets')
  copyFileSync(tickets + '.blasto', source)
  const inputs = JSON.parse(read(tickets + '.cases.json'))
  const tag = digits => ({ $bigint: digits })
  inputs.cases[0].args = [tag('18446744073709551614')]
  inputs.cases[1].args = [tag('-9223372036854775807'), tag('1')]
  writeFileSync(cases, JSON.stringify(inputs))
  const expected = JSON.parse(read(tickets + '.snap.json'))
  expected.results[0].value = tag('18446744073709551615')
  expected.results[1].value = tag('-9223372036854775808')
  const saved = JSON.stringify(expected)
  writeFileSync(snap, saved)
  const pass = run()
  assert.equal(pass.status, 0, pass.stderr)
  assert.match(pass.stdout, /2 snapshots matched/)
  inputs.cases[0].args = [tag('18446744073709551613')]
  writeFileSync(cases, JSON.stringify(inputs))
  const diff = run()
  assert.equal(diff.status, 1)
  assert.match(diff.stderr, /18446744073709551615/)
  assert.match(diff.stderr, /18446744073709551614/)
  assert.equal(read(snap), saved)
  for (const [index, digits] of [[0, '-1'], [1, '9223372036854775808']]) {
    const previous = inputs.cases[index].args[0]
    inputs.cases[index].args[0] = tag(digits)
    writeFileSync(cases, JSON.stringify(inputs))
    const invalid = run('--update')
    assert.equal(invalid.status, 1)
    assert.match(invalid.stderr, /u64|i64/)
    assert.equal(read(snap), saved)
    inputs.cases[index].args[0] = previous
  }
  const results = [{ name: 'Ticket', value: 42n }]
  compare(snap, results, true)
  compare(snap, results, false)
  for (const value of ['42', 42]) {
    assert.throws(() => compare(snap, [{ name: 'Ticket', value }], false), /Snapshot mismatch/)
  }
})
