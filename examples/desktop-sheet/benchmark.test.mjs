import assert from 'node:assert/strict'
import { test } from 'node:test'
import { check, compare, javascript } from './workload.mjs'

test('the worksheet starts at $324.50 and the first edit adds $43.50', () => {
  const totals = []
  check(items => {
    const result = javascript(items)
    totals.push([result.bunches, result.cents])
    return result
  })
  assert.equal(totals.length, 64)
  assert.deepEqual(totals.slice(0, 2), [[33, 32450], [36, 36800]])
})

test('wrong quantities, totals or rows stop timing, even when the sum is unchanged', () => {
  for (const change of [
    order => { order.cents++ },
    order => { order.bunches++ },
    order => { order.lines.reverse() },
    order => { order.lines.pop() },
    order => { order.lines = new Uint32Array(order.lines) },
    order => { order.valid = false },
  ]) {
    assert.throws(() => check(items => {
      const result = javascript(items)
      change(result)
      return result
    }), /Wrong worksheet result/)
  }
})

test('a candidate that silently accepts seven rows fails before reporting results', () => {
  assert.throws(() => compare(items => javascript(items.slice(0, 6))), /Wrong worksheet result/)
})

test('the two candidates alternate first position and keep raw batch data', () => {
  const result = compare(javascript)
  assert.equal(result.samples.length, 12)
  for (const [i, pair] of result.samples.entries()) {
    assert.equal(pair.first, i % 2 ? 'blasto' : 'javascript')
    for (const key of ['blasto', 'javascript']) {
      const {count, elapsedMs, usPerOrder} = pair[key]
      assert.equal(count % result.orders, 0)
      assert(elapsedMs >= 30 && Number.isFinite(usPerOrder))
      assert.equal(usPerOrder, elapsedMs * 1000 / count)
    }
  }
  for (const key of ['blasto', 'javascript']) {
    const times = result.samples.map(pair => pair[key].usPerOrder).sort((a, b) => a - b)
    assert.equal(result.medianUsPerOrder[key], (times[5] + times[6]) / 2)
  }
})
