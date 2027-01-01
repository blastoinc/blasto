import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { change, initial } from './preview.mjs'

const menu = JSON.parse(readFileSync('menu.json'))
const spec = JSON.parse(readFileSync('../../spec/website/growth-reserve.blastospec'))
const dinner = JSON.parse(readFileSync('../../spec/examples/dinner.blastospec'))

test('switching dinner changes only the side and its price', () => {
  const tonight = initial(menu)
  assert.equal(menu.name, 'Alder & Ember')
  assert.equal(menu.mainCourse, 'Wagyu ribeye')
  assert.equal(menu.mainDollars, 82)
  assert.equal(tonight.guests, 2)
  assert.equal(menu.days.length, 2)
  assert.deepEqual(tonight.day, {
    day: 'Tonight', hours: '5 – 10 pm', side: 'Charred asparagus', dollars: 16,
    subtotals: ['$98', '$196', '$294', '$392', '$490', '$588'],
  })
  const tomorrow = change(tonight, { type: 'day', day: menu.days[1] })
  assert.deepEqual(tomorrow.day, {
    day: 'Tomorrow', hours: '5 – 10 pm', side: 'Wild mushrooms', dollars: 18,
    subtotals: ['$100', '$200', '$300', '$400', '$500', '$600'],
  })
  assert.deepEqual(change(tomorrow, { type: 'day', day: menu.days[0] }), tonight)
})

test('the menu matches the dinner examples', () => {
  for (const { inputs, expected } of dinner.examples) {
    assert.equal(menu.days[inputs.tomorrow].subtotals[inputs.guests - 1], '$' + expected)
  }
})

test('every party size keeps the right price and follows the Reserve rule', () => {
  assert.equal(menu.links.length, spec.examples.length)
  for (let guests = 1; guests <= 6; guests++) {
    const party = change(initial(menu), { type: 'guests', guests })
    for (const day of menu.days) {
      const current = change(party, { type: 'day', day })
      for (const { id, inputs, expected } of spec.examples) {
        const link = menu.links.find(item => item.id === id)
        assert.equal(link.has_link, inputs.has_link)
        assert.equal(link.verified, inputs.verified)
        assert.equal(link.showReserve, Boolean(expected))
        const selected = change(current, { type: 'link', link })
        assert.equal(selected.day, day)
        assert.equal(selected.guests, guests)
        assert.equal(selected.day.subtotals[guests - 1], '$' + guests * (82 + day.dollars))
        assert.equal(change(selected, { type: 'reserve' }).details, Boolean(expected))
      }
    }
  }
})

test('refresh uses the new prices and link rules for the selected dinner', () => {
  const tomorrow = change(initial(menu), { type: 'day', day: menu.days[1] })
  const party = change(tomorrow, { type: 'guests', guests: 6 })
  const open = change(party, { type: 'reserve' })
  const updated = structuredClone(menu)
  updated.days.reverse()
  updated.days[0].subtotals[5] = '$606'
  updated.links.reverse()
  updated.links.find(link => link.id === 'ready').showReserve = false
  const refreshed = change(open, { type: 'menu', menu: updated })
  assert.equal(refreshed.day, updated.days[0])
  assert.equal(refreshed.guests, 6)
  assert.equal(refreshed.day.subtotals[5], '$606')
  assert.equal(refreshed.link.id, 'ready')
  assert.equal(refreshed.details, false)
  assert.equal(change(refreshed, { type: 'reserve' }).details, false)

  // A removed choice must never silently switch to a verified link.
  const changed = change(open, { type: 'link', link: menu.links[1] })
  const smaller = { ...menu, days: [menu.days[0]], links: [menu.links[0]] }
  const missing = change(changed, { type: 'menu', menu: smaller })
  assert.equal(missing.day, menu.days[0])
  assert.equal(missing.link, undefined)
  assert.equal(change(missing, { type: 'reserve' }).details, false)
})

test('changing the link, day or guest count dismisses old booking details', () => {
  const open = change(initial(menu), { type: 'reserve' })
  assert.equal(open.details, true)
  for (const link of menu.links) {
    assert.equal(change(open, { type: 'link', link }).details, false)
  }
  assert.equal(change(open, { type: 'day', day: menu.days[1] }).details, false)
  assert.equal(change(open, { type: 'guests', guests: 6 }).details, false)
  assert.deepEqual(change(open, { type: 'dismiss' }), initial(menu))
})
