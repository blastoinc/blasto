// Run the browser adapter under Node using the same receipt cases as the CLI.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const folder = process.argv[2]
const { Blasto } = await import(pathToFileURL(join(folder, 'blasto.mjs')))
const { receipt } = await Blasto.load(await WebAssembly.compile(readFileSync(join(folder, 'program.wasm'))))
const cases = JSON.parse(readFileSync(0, 'utf8'))
for (const [args, expected] of cases) {
  assert.deepEqual(receipt(...args), expected, args.join(' '))
}
for (const invalid of [-1, 1.5, 256]) assert.throws(() => receipt('USD', '3.63', invalid))
assert.equal(receipt('USD', '3.63', 2).text, 'USD 1.82\nUSD 1.81')
console.log('Browser Wasm under Node matched ' + cases.length + ' receipts and errors.')

// Check conservation in integer cents at every supported guest count.
for (let guests = 1; guests <= 255; guests++) {
  for (const amount of ['21474836.47', '-21474836.48']) {
    const bill = receipt('USD', amount, guests)
    assert.equal(bill.error, '')
    const cents = bill.text.split('\n').map(line => {
      assert.match(line, /^USD -?\d+\.\d{2}$/)
      return Number(line.slice(4).replace('.', ''))
    })
    assert.equal(cents.length, guests)
    assert.equal(cents.reduce((sum, part) => sum + part, 0), Number(amount.replace('.', '')))
    assert.ok(Math.max(...cents) - Math.min(...cents) <= 1)
  }
}
console.log('Both signed limits split exactly for all 255 guest counts.')
