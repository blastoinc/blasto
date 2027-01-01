import assert from 'node:assert/strict'
import test from 'node:test'
import { timeOrders } from './orders.mjs'
import { firstPrice, timePages } from './startup.mjs'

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

test('read the page clock around import, load and the first call', async () => {
  let time = 1
  const adapter = async () => {
    await Promise.resolve()
    time += 3
    return { Blasto: { async load() {
      await Promise.resolve()
      time += 8
      return { apples(bags) {
        time++
        return apples(bags)
      } }
    } } }
  }
  assert.deepEqual(await firstPrice(3, adapter, () => time),
    { price: 375, start: 1, imported: 4, loaded: 12, end: 13 })
  await assert.rejects(firstPrice(3, async () => {
    throw new Error('missing adapter')
  }), /missing adapter/)
})

test('discard one pass and keep four passes in page order, including short calls', async () => {
  let count = 0
  const result = await timePages(bags => {
    assert.equal(bags, 1 + count % 6)
    const end = 30 - count++
    return { price: apples(bags), start: 0, imported: 1, loaded: end, end }
  }, cents)
  assert.equal(count, 30)
  assert.equal(result.warmup_pages, 6)
  assert.equal(result.median_ms, 12.5)
  assert.deepEqual(result.samples, Array.from({ length: 24 }, (_, i) => ({
    bags: 1 + i % 6, cents: cents[i % 6], page_ms: 0, import_ms: 1,
    load_ms: 23 - i, call_ms: 0, total_ms: 24 - i,
  })))
})

test('stop on a wrong first price even on a warm-up page or the final page', async () => {
  for (const wrong of [1, 30]) {
    let count = 0
    await assert.rejects(timePages(bags => ({
      price: apples(bags) + Number(++count === wrong), start: 1, imported: 2, loaded: 3, end: 4,
    }), cents), /Wrong first price/)
    assert.equal(count, wrong)
  }
})

test('reject missing prices and invalid page clocks', async () => {
  await assert.rejects(timePages(apples, []), /six prices/)
  for (const [start, imported, loaded, end] of [
    [-1, 1, 2, 3], [2, 1, 2, 3], [1, 2, 1, 3], [1, 2, 3, 2],
    [0, 0, 0, 0], [0, NaN, 1, 2], [1, 2, 3, Infinity],
  ]) {
    await assert.rejects(timePages(bags => ({
      price: apples(bags), start, imported, loaded, end,
    }), cents), /Invalid page timing/)
  }
})
