import assert from 'node:assert/strict'
import test from 'node:test'
import { timeOrders } from './orders.mjs'

const cents = [125, 250, 375, 500, 625, 750]
function apples(bags) {
  if (bags < 1 || bags > 6) throw new RangeError()
  return bags * 125
}

test('check each price, discard warm-up and take the median of per-order times', () => {
  let calls = 0
  let tick = 0
  // Decreasing batch times ensure the median needs a numeric sort.
  const clock = () => {
    const batch = Math.floor(tick / 2)
    return tick++ % 2 ? (25 - batch) * 600 : 0
  }
  const row = timeOrders(bags => {
    const value = apples(bags)
    assert.equal(bags, 1 + calls++ % 6)
    return value
  }, cents, clock)
  assert.equal(calls, 15000)
  assert.equal(row.orders_per_batch, 600)
  assert.equal(row.warmup_batches, 5)
  assert.equal(row.median_ms, 10.5)
  assert.deepEqual(row.samples_ms, Array.from({ length: 20 }, (_, i) => 20 - i))
})

test('fail on a bad price during warm-up or on the last timed order', () => {
  for (const wrong of [1, 15000]) {
    let count = 0
    let tick = 0
    assert.throws(() => timeOrders(bags => {
      const price = apples(bags)
      return ++count === wrong ? price + 1 : price
    }, cents, () => tick++), /Wrong price/)
  }
})

test('a missing bound, another exception or a stalled clock invalidates the run', () => {
  for (const bad of [0, 7]) {
    assert.throws(() => timeOrders(n => n === bad ? 0 : apples(n), cents), /Expected a range error/)
  }
  assert.throws(() => timeOrders(() => { throw new TypeError('broken') }, cents), /broken/)
  for (const value of [0, NaN, Infinity]) {
    assert.throws(() => timeOrders(apples, cents, () => value), /Cannot time/)
  }
})
