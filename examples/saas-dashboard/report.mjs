// Check the seven daily counts and the plan before trusting the weekly estimate.
function minutes(value) {
  return Number.isInteger(value) && value >= 0 && value <= 65535
}

export function validReport(data) {
  if (!data) return false
  const { daily, included, totals } = data
  if (!Array.isArray(daily) || daily.length !== 7 || !daily.every(minutes) ||
      !minutes(included) || included === 0 || !totals) return false

  const used = daily.reduce((sum, day) => sum + day, 0)
  const extra = Math.max(0, used - included)
  return totals.used === used &&
    totals.remaining === Math.max(0, included - used) &&
    totals.extra === extra &&
    totals.cents === extra * 8 &&
    totals.percent === Math.min(100, Math.floor(used * 100 / included))
}
