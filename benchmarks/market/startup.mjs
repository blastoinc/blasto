// Browser performance.now() starts at navigation. Keep all four timestamps
// in the page so Playwright's wait for the result is outside the measurement.
export async function firstPrice(bags, adapter = () => import('/blasto.mjs'), now = () => performance.now()) {
  const start = now()
  const { Blasto } = await adapter()
  const imported = now()
  const market = await Blasto.load()
  const loaded = now()
  const price = market.apples(bags)
  const end = now()
  return { price, start, imported, loaded, end }
}

export async function timePages(open, cents) {
  if (cents.length !== 6 || !cents.every(Number.isSafeInteger)) throw new Error('Expected six prices')
  const samples = []
  // Check a full pass before recording four passes of all six quantities.
  for (let pass = 0; pass < 5; pass++) {
    for (let bags = 1; bags <= cents.length; bags++) {
      const { price, start, imported, loaded, end } = await open(bags)
      if (price !== cents[bags - 1]) throw new Error('Wrong first price for ' + bags + ' bags')
      // A short phase can read zero on a coarse browser clock.
      if (![start, imported, loaded, end].every(Number.isFinite) ||
          start < 0 || imported < start || loaded < imported || end < loaded || end <= 0) {
        throw new Error('Invalid page timing')
      }
      if (pass) samples.push({
        bags, cents: price, page_ms: start, import_ms: imported - start,
        load_ms: loaded - imported, call_ms: end - loaded, total_ms: end,
      })
    }
  }
  const totals = samples.map(row => row.total_ms).sort((a, b) => a - b)
  const middle = totals.length / 2
  const median = (totals[middle - 1] + totals[middle]) / 2
  return { warmup_pages: cents.length, median_ms: median, samples }
}
