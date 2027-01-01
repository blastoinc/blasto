import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const folder = process.argv[2]
const { Blasto } = await import(pathToFileURL(join(folder, 'blasto.mjs')))
const { pickupTime, orderBy } = await Blasto.load(await WebAssembly.compile(readFileSync(join(folder, 'program.wasm'))))
const cases = JSON.parse(readFileSync(0, 'utf8'))
for (const [args, expected] of cases) {
  assert.deepEqual(pickupTime(...args), expected, JSON.stringify(args))
  if (!expected.error) {
    assert.equal(orderBy(expected.ready.replace(' ', 'T')), 'Order by ' + args.join(' '))
  }
}
assert.throws(() => orderBy(123))
for (const value of ['', '2028-03-01 00:20', '2028-03-01T00:20:01', '2028-03-01T00:20Z']) {
  assert.equal(orderBy(value), 'Use YYYY-MM-DDTHH:MM.')
}
assert.equal(orderBy('0001-01-01T00:00'), 'Date out of range.')
assert.equal(orderBy('2028-03-01T00:20'), 'Order by 2028-02-29 23:45')
assert.throws(() => pickupTime('2028-02-29', 2345))
assert.deepEqual(pickupTime('2028-02-29', '23:45'), { ready: '2028-03-01 00:20', error: '' })
console.log('Browser Wasm under Node matched ' + cases.length + ' pickup times and errors.')
