// Use the same balance and error cases as the native and WASI commands.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const folder = process.argv[2]
const { Blasto } = await import(pathToFileURL(join(folder, 'blasto.mjs')))
const { remainingBudget } = await Blasto.load(await WebAssembly.compile(readFileSync(join(folder, 'program.wasm'))))
const cases = JSON.parse(readFileSync(0, 'utf8'))
for (const [args, expected] of cases) {
  assert.deepEqual(remainingBudget(...args), expected, args.join(' '))
}
for (const invalid of [3.63, null, undefined]) {
  assert.throws(() => remainingBudget('USD', invalid, 'USD', '3.63'))
  assert.throws(() => remainingBudget('USD', '5', 'USD', invalid))
}
assert.deepEqual(remainingBudget('USD', '5', 'USD', '3.63'), { balance: 'USD 1.37', error: '' })
console.log('Browser Wasm under Node matched ' + cases.length + ' balances and errors.')
