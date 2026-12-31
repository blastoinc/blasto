import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { change, initial } from './preview.mjs'

const menu = JSON.parse(readFileSync('menu.json'))
const spec = JSON.parse(readFileSync('../../spec/website/growth-reserve.blastospec'))

test('switching dinner changes only the side and its price', () => {
  const tonight = initial(menu)
  assert.equal(menu.name, 'Alder & Ember')
  assert.equal(menu.mainCourse, 'Wagyu ribeye')
  assert.equal(menu.days.length, 2)
  assert.deepEqual(tonight.day, {
    day: 'Tonight', hours: '5 – 10 pm', side: 'Charred asparagus', dollars: 16,
  })
  const tomorrow = change(tonight, { type: 'day', day: menu.days[1] })
  assert.deepEqual(tomorrow.day, {
    day: 'Tomorrow', hours: '5 – 10 pm', side: 'Wild mushrooms', dollars: 18,
  })
  assert.deepEqual(change(tomorrow, { type: 'day', day: menu.days[0] }), tonight)
})

test('both dinners follow every Reserve example in the restaurant spec', () => {
  assert.equal(menu.links.length, spec.examples.length)
  for (const day of menu.days) {
    for (const { id, inputs, expected } of spec.examples) {
      const link = menu.links.find(item => item.id === id)
      assert.equal(link.has_link, inputs.has_link)
      assert.equal(link.verified, inputs.verified)
      assert.equal(link.showReserve, Boolean(expected))
      const current = change(initial(menu), { type: 'day', day })
      const selected = change(current, { type: 'link', link })
      assert.equal(selected.day, day)
      assert.equal(change(selected, { type: 'reserve' }).details, Boolean(expected))
    }
  }
})

test('changing the link or day dismisses old booking details', () => {
  const open = change(initial(menu), { type: 'reserve' })
  assert.equal(open.details, true)
  for (const link of menu.links) {
    assert.equal(change(open, { type: 'link', link }).details, false)
  }
  assert.equal(change(open, { type: 'day', day: menu.days[1] }).details, false)
  assert.deepEqual(change(open, { type: 'dismiss' }), initial(menu))
})
