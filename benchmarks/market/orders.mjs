// Use this exact loop in Node and in each page. A batch is long enough to
// measure with a browser clock that rounds to whole milliseconds.
export function timeOrders(apples, cents, clock = () => performance.now()) {
  for (const bags of [0, 7]) {
    try {
      apples(bags)
    } catch (error) {
      if (error instanceof RangeError) continue
      throw error
    }
    throw new Error('Expected a range error for ' + bags + ' bags')
  }

  const warmup = 5
  const passes = 100
  const orders = cents.length * passes
  const samples = []
  for (let batch = 0; batch < warmup + 20; batch++) {
    const start = clock()
    for (let i = 0; i < passes; i++) {
      for (let bags = 1; bags <= cents.length; bags++) {
        if (apples(bags) !== cents[bags - 1]) {
          throw new Error('Wrong price for ' + bags + ' bags in batch ' + batch)
        }
      }
    }
    const elapsed = clock() - start
    if (batch < warmup) continue
    if (!Number.isFinite(elapsed) || elapsed <= 0) throw new Error('Cannot time this batch')
    samples.push(elapsed / orders)
  }
  const sorted = [...samples].sort((a, b) => a - b)
  const middle = sorted.length / 2
  const median = (sorted[middle - 1] + sorted[middle]) / 2
  return { orders_per_batch: orders, warmup_batches: warmup, median_ms: median, samples_ms: samples }
}
