// Use the same price and error cases as the native and WASI commands.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const folder = process.argv[2]
const { Blasto } = await import(pathToFileURL(join(folder, 'blasto.mjs')))
const { unitPrice } = await Blasto.load(await WebAssembly.compile(readFileSync(join(folder, 'program.wasm'))))
const cases = JSON.parse(readFileSync(0, 'utf8'))
for (const [args, expected] of cases) {
  assert.deepEqual(unitPrice(...args), expected, args.join(' '))
}
for (const invalid of [1.25, null, undefined]) assert.throws(() => unitPrice('USD', '3.13', invalid))
assert.deepEqual(unitPrice('USD', '3.13', '1.25'), { price: 'USD 2.50', error: '' })
console.log('Browser Wasm under Node matched ' + cases.length + ' unit prices and errors.')
