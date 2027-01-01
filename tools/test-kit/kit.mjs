import { lstatSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

function requireThat(condition, message) {
  if (!condition) throw new Error(message)
}

function shape(item, keys) {
  return item && typeof item === 'object' && Object.keys(item).length === keys.length &&
    keys.every(key => Object.hasOwn(item, key))
}

const u32 = n => Number.isInteger(n) && n >= 0 && n <= 4294967295
const label = name => typeof name === 'string' && name.trim().length > 0

// A single decimal spelling per value keeps snapshots stable. The browser
// adapter also checks signedness and the exact range of the chosen parameter.
function integer(arg, name) {
  const digits = arg.$bigint
  requireThat(shape(arg, ['$bigint']) && typeof digits === 'string' &&
    /^(0|-?[1-9][0-9]{0,19})$/.test(digits),
  `${name}: expected $bigint to contain a decimal integer string`)
  const value = BigInt(digits)
  requireThat(value >= -9223372036854775808n && value <= 18446744073709551615n,
    `${name}: $bigint is outside the 64-bit range`)
  return value
}

function checkOrder({ name, args, mockOrder }) {
  requireThat(Array.isArray(mockOrder), `${name}: expected mockOrder to be a list of argument numbers`)
  const remaining = args.map(arg => arg?.$mock?.length ?? 0)
  for (const position of mockOrder) {
    requireThat(Number.isInteger(position) && position >= 1 && position <= args.length &&
      remaining[position - 1] > 0, `${name}: mockOrder must match the calls in each $mock`)
    remaining[position - 1]--
  }
  requireThat(remaining.every(count => count === 0), `${name}: mockOrder must include every $mock call`)
}

export function validate(suite) {
  requireThat(shape(suite, ['requireCoverage', 'cases']) &&
    Array.isArray(suite.requireCoverage) && suite.requireCoverage.every(label) &&
    Array.isArray(suite.cases) && suite.cases.length, 'Expected requireCoverage and at least one case')
  const seen = new Set()
  for (const item of suite.cases) {
    const keys = ['name', 'call', 'args']
    if (Object.hasOwn(item ?? {}, 'mockOrder')) keys.push('mockOrder')
    requireThat(shape(item, keys) && label(item.name) &&
      label(item.call) && /^[A-Za-z_]\w*$/.test(item.call) && Array.isArray(item.args),
    'Each case needs a name, a plain export name in call, and args')
    requireThat(!seen.has(item.name), `Duplicate case: ${item.name}`)
    seen.add(item.name)
    for (const arg of item.args) {
      if (Object.hasOwn(arg ?? {}, '$bigint')) integer(arg, item.name)
      if (!Object.hasOwn(arg ?? {}, '$mock')) continue
      requireThat(shape(arg, ['$mock']) && Array.isArray(arg.$mock) &&
        arg.$mock.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(u32)),
      `${item.name}: expected $mock to contain pairs of u32 values`)
    }
    if (Object.hasOwn(item, 'mockOrder')) checkOrder(item)
  }
}

export function checkCoverage(report, required) {
  requireThat(report.schema === 1 && report.ok === true && report.tests > 0 &&
    report.failures?.length === 0 && report.coverage?.calls, 'Expected successful Blasto tests and coverage')
  const { calls, covered, total, uncovered } = report.coverage
  console.log(`${report.tests} tests passed. Called ${covered} of ${total} helpers.`)
  console.log(Object.entries(calls).map(([name, count]) => `${name} × ${count}`).join(', '))
  if (uncovered.length) console.log('Not called:', uncovered.join(', '))
  for (const name of required) {
    requireThat(Object.hasOwn(calls, name) && calls[name] > 0, `Tests must call helper: ${name}`)
  }
}

export function capture(api, { name, call, args, mockOrder }) {
  let step = 0
  const pending = []
  const inputs = args.map((arg, index) => {
    if (Object.hasOwn(arg ?? {}, '$bigint')) return integer(arg, name)
    if (!Object.hasOwn(arg ?? {}, '$mock')) return arg
    let next = 0
    const expected = arg.$mock
    const context = `${name}, argument ${index + 1}`
    pending.push(() => requireThat(next === expected.length,
      `${context}: expected ${expected.length} calls, received ${next}`))
    return input => {
      const pair = expected[next++]
      requireThat(pair, `${context}: unexpected call with ${input}`)
      if (mockOrder !== undefined) {
        requireThat(mockOrder[step] === index + 1,
          `${name}: mock call ${step + 1} expected argument ${mockOrder[step]}, received ${index + 1}`)
        step++
      }
      requireThat(pair[0] === input, `${context}: call ${next} expected ${pair[0]}, received ${input}`)
      return pair[1]
    }
  })
  requireThat(Object.hasOwn(api, call), `${name}: missing export ${call}`)
  const value = api[call](...inputs)
  for (const check of pending) check()
  return { name, value }
}

function readSnapshot(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return
  requireThat(stat.isFile(), `Expected a regular snapshot file: ${path}`)
  return readFileSync(path, 'utf8')
}

export function compare(path, results, update) {
  const schema = 'blasto.snapshot.v1'
  // A tagged result stays distinct from a string or a rounded JSON number.
  const encode = (_, value) => typeof value === 'bigint' ? { $bigint: String(value) } : value
  const text = JSON.stringify({ schema, results }, encode, 2) + '\n'
  const previous = readSnapshot(path)
  if (previous !== undefined) {
    const saved = JSON.parse(previous)
    requireThat(shape(saved, ['schema', 'results']) && saved.schema === schema &&
      Array.isArray(saved.results) && saved.results.every(item => shape(item, ['name', 'value']) && label(item.name)),
    'Unrecognized snapshot. Refusing to replace it.')
    const actual = JSON.parse(text)
    if (isDeepStrictEqual(saved, actual)) {
      console.log(`${results.length} snapshots matched.`)
      return
    }
    for (let i = 0; i < Math.max(saved.results.length, results.length); i++) {
      if (isDeepStrictEqual(saved.results[i], actual.results[i])) continue
      console.error('-', JSON.stringify(saved.results[i]) ?? '(missing)')
      console.error('+', JSON.stringify(actual.results[i]) ?? '(missing)')
    }
  } else {
    console.error('No snapshot yet. Proposed results:\n' + text)
  }
  requireThat(update === true, `Snapshot mismatch: ${path}. Review the results before using --update.`)
  if (previous === undefined) {
    writeFileSync(path, text, { flag: 'wx', mode: 0o600 })
  } else {
    const dir = mkdtempSync(path + '.tmp-')
    try {
      const temp = join(dir, 'new.json')
      writeFileSync(temp, text, { flag: 'wx', mode: 0o600 })
      requireThat(readSnapshot(path) === previous, 'Snapshot changed during update')
      renameSync(temp, path)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  console.log(`Updated ${path}. Review the diff before committing.`)
}
