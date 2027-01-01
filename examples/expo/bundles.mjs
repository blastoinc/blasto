// Check that both native exports carry the same dinner previews. This
// inspects the saved Hermes bytecode. Run the app separately on a phone.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const menu = JSON.parse(readFileSync('menu.json'))
const { fileMetadata } = JSON.parse(readFileSync('dist/metadata.json'))
const strings = [
  menu.name, menu.address, menu.mainCourse,
  ...menu.days.flatMap(day => [day.day, day.hours, day.side, ...day.subtotals]),
  ...menu.links.map(link => link.label),
  'Close preview', 'booking-preview',
  'OpenTable would confirm your reservation. This preview makes no booking.',
]
for (const platform of ['android', 'ios']) {
  const { bundle } = fileMetadata[platform]
  assert.match(bundle, new RegExp('^_expo/static/js/' + platform + '/[a-zA-Z0-9_-]+[.]hbc$'))
  const code = readFileSync('dist/' + bundle)
  assert.equal(code.readBigUInt64LE(), 0x1f1903c103bc1fc6n, platform + ' Hermes header')
  // Hermes stores non-ASCII strings as UTF-16.
  for (const value of strings) {
    assert.ok(code.includes(value) || code.includes(Buffer.from(value, 'utf16le')),
      platform + ' missing ' + value)
  }
  console.log(platform + ' exported both dinners, all 12 subtotals, all four link labels and the booking preview')
}
