// Use the six visible worksheet rows. The first two orders are the initial
// sheet and the edit in the walkthrough. Later orders vary every row.
const rows = [[6, 1450], [8, 975], [5, 820], [4, 1200], [7, 750], [3, 600]]
const orders = Array.from({length: 64}, (_, n) => rows.map(([bunches, cents], i) => {
  if (n < 2) return {bunches: bunches + (i === 0 ? 3 * n : 0), cents}
  return {bunches: (bunches + n * 17 + i) % 1000, cents: (cents + n * 1823 + i) % 100000}
}))

// The page has already parsed the cells into nonnegative integers.
export function javascript(items) {
  const invalid = () => ({lines: [], cents: 0, bunches: 0, valid: false})
  if (items.length > 6) return invalid()
  const lines = []
  let cents = 0
  let bunches = 0
  for (const item of items) {
    if (item.bunches > 999 || item.cents > 99999) return invalid()
    const cost = item.bunches * item.cents
    lines.push(cost)
    cents += cost
    bunches += item.bunches
  }
  return {lines, cents, bunches, valid: true}
}

// Prepare expected results outside the clock. Check each line as well as
// both totals so moving a charge to another row cannot pass on totals alone.
function example(items) {
  const valid = items.length <= 6 && items.every(row => row.bunches < 1000 && row.cents < 100000)
  const accepted = valid ? items : []
  const lines = accepted.map(row => row.cents * row.bunches)
  const cents = lines.reduce((sum, value) => sum + value, 0)
  const bunches = accepted.reduce((sum, row) => sum + row.bunches, 0)
  return {items, valid, lines, cents, bunches}
}
const cases = orders.map(example)
const largest = {bunches: 999, cents: 99999}
const edges = [
  [], Array(6).fill(largest), Array(7).fill(largest),
  [{bunches: 1000, cents: 1}], [{bunches: 1, cents: 100000}],
].map(example)

export function check(quote, inputs = cases) {
  for (const input of inputs) {
    const actual = quote(input.items)
    if (actual.valid !== input.valid || actual.cents !== input.cents ||
        actual.bunches !== input.bunches || !Array.isArray(actual.lines) ||
        actual.lines.length !== input.lines.length ||
        input.lines.some((cost, i) => actual.lines[i] !== cost)) {
      throw new Error('Wrong worksheet result for ' + JSON.stringify(input.items))
    }
  }
}

function sample(quote) {
  let count = 0
  const start = performance.now()
  let elapsed
  do {
    check(quote)
    count += cases.length
    elapsed = performance.now() - start
    if (!Number.isFinite(elapsed) || elapsed < 0 || count > 10000000) throw new Error('Invalid timer sample')
  } while (elapsed < 30)
  return {count, elapsedMs: elapsed, usPerOrder: 1000 * elapsed / count}
}

export function compare(blasto) {
  const versions = {javascript, blasto}
  for (const quote of Object.values(versions)) {
    check(quote, edges)
    sample(quote)
  }
  const samples = []
  for (let i = 0; i < 12; i++) {
    const first = i % 2 ? 'blasto' : 'javascript'
    const second = i % 2 ? 'javascript' : 'blasto'
    samples.push({first, [first]: sample(versions[first]), [second]: sample(versions[second])})
  }
  const median = key => {
    const times = samples.map(row => row[key].usPerOrder).sort((a, b) => a - b)
    return (times[5] + times[6]) / 2
  }
  return {
    orders: cases.length, edgeCases: edges.length, samples,
    medianUsPerOrder: {javascript: median('javascript'), blasto: median('blasto')},
  }
}
