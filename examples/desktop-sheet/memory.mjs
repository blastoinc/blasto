import { check } from './workload.mjs'

// Run synchronously on a private test page. Keep only the latest memory so
// an instance from a completed order can be collected before the next one.
export function profile(quote, persistent, wasm = WebAssembly) {
  const Instance = wasm.Instance
  let memory, initialBytes, previousBytes
  let orders = 0
  let instances = 0
  let growthBytes = 0
  let largestBytes = 0

  function order(items) {
    const result = quote(items)
    orders++
    if (instances !== (persistent ? 1 : orders)) throw new Error('Unexpected Wasm instance count')
    // A memory.grow can detach the old buffer. Read the current buffer each time.
    const bytes = memory.buffer.byteLength
    largestBytes = Math.max(largestBytes, bytes)
    growthBytes += bytes - previousBytes
    previousBytes = bytes
    return result
  }

  try {
    wasm.Instance = class extends Instance {
      constructor(...args) {
        super(...args)
        instances++
        memory = this.exports.memory
        previousBytes = memory.buffer.byteLength
        initialBytes ??= previousBytes
      }
    }
    check(order)
    const warmupOrders = orders
    const warmupBytes = growthBytes
    for (let i = 0; i < 16; i++) check(order)
    return { orders, warmupOrders, instances, initialBytes, largestBytes,
      growthBytes, growthAfterWarmupBytes: growthBytes - warmupBytes }
  } finally {
    wasm.Instance = Instance
  }
}
