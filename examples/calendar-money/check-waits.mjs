// Reuse the command-line inputs as pairs of nested browser records.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const folder = process.argv[2]
const { Blasto } = await import(pathToFileURL(join(folder, 'blasto.mjs')))
const { pickupWait } = await Blasto.load(await WebAssembly.compile(readFileSync(join(folder, 'program.wasm'))))

function moment([year, month, day, hour, minute]) {
  return { date: { year, month, day }, time: { hour, minute } }
}

const cases = JSON.parse(readFileSync(0, 'utf8'))
for (const [args, expected] of cases) {
  assert.deepEqual(pickupWait(moment(args), moment(args.slice(5))), expected, args.join(' '))
}

const ready = moment([2028, 3, 1, 0, 20])
for (const bad of [{ date: ready.date }, moment([2028, 2, 29, 23]), moment([2028, 2, 29, 23, 0.5])]) {
  assert.throws(() => pickupWait(bad, ready))
  assert.throws(() => pickupWait(ready, bad))
}
assert.deepEqual(pickupWait(ready, ready), { minutes: '0', error: '' })
console.log('Browser Wasm under Node matched ' + cases.length + ' waits and errors.')
