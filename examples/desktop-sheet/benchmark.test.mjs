import assert from 'node:assert/strict'
import { test } from 'node:test'
import { profile } from './memory.mjs'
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

test('the memory report follows buffer replacements and counts growth once', () => {
  class Instance {
    exports = { memory: new WebAssembly.Memory({initial: 1}) }
  }
  const wasm = {Instance}
  let current, calls = 0
  const report = profile(items => {
    current ??= new wasm.Instance()
    calls++
    if (calls === 1 || calls === 65) current.exports.memory.grow(1)
    return javascript(items)
  }, true, wasm)
  assert.equal(wasm.Instance, Instance)
  assert.deepEqual(report, {
    orders: 1088, warmupOrders: 64, instances: 1, initialBytes: 65536,
    largestBytes: 196608, growthBytes: 131072, growthAfterWarmupBytes: 65536,
  })
})

test('fresh instances count only their own growth and failures restore the constructor', () => {
  class Instance {
    exports = { memory: { buffer: { byteLength: 65536 } } }
  }
  const wasm = {Instance}
  const fresh = items => {
    const current = new wasm.Instance()
    current.exports.memory.buffer.byteLength += 65536
    return javascript(items)
  }
  const report = profile(fresh, false, wasm)
  assert.equal(report.instances, 1088)
  assert.equal(report.growthBytes, 1088 * 65536)
  assert.equal(report.growthAfterWarmupBytes, 1024 * 65536)
  assert.equal(report.largestBytes, 131072)
  assert.throws(() => profile(fresh, true, wasm), /instance count/)
  assert.equal(wasm.Instance, Instance)
  assert.throws(() => profile(() => fresh([]), false, wasm), /Wrong worksheet result/)
  assert.equal(wasm.Instance, Instance)
})
