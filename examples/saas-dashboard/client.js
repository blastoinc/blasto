const byId = id => document.getElementById(id)
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const number = new Intl.NumberFormat('en-US')
const dates = { previous: 'Oct 26 – Nov 1, 2026', latest: 'Nov 2 – 8, 2026' }
let week = 'latest'
let pending

function dayRow(minutes, index) {
  const row = document.createElement('li')
  const bar = document.createElement('meter')
  bar.setAttribute('aria-hidden', 'true')
  bar.max = 240
  bar.value = minutes
  row.append(weekdays[index], bar, number.format(minutes))
  return row
}

function show(data) {
  const { totals, included, daily } = data
  const count = value => Number.isSafeInteger(value) && value >= 0
  if (!Array.isArray(daily) || daily.length !== 7 || !daily.every(count) ||
      !count(included) || ![totals.used, totals.extra, totals.remaining, totals.cents, totals.percent].every(count) ||
      totals.percent > 100) throw new Error('Invalid usage report')
  for (const field of ['used', 'extra', 'remaining']) {
    byId(field).textContent = number.format(totals[field])
  }
  byId('included').textContent = number.format(included)
  byId('price').textContent = dollars.format(totals.cents / 100)
  byId('days').replaceChildren(...daily.map(dayRow))
  byId('percent').textContent = totals.percent + '%'
  byId('arc').setAttribute('stroke-dasharray', totals.percent + ' 100')
  byId('report').classList.toggle('over', totals.extra > 0)
  byId('report').hidden = false
  byId('status').textContent = byId('workspace').selectedOptions[0].text + ' · ' + dates[week]
}

async function load() {
  pending?.abort()
  const request = new AbortController()
  pending = request
  const workspace = byId('workspace').value
  byId('report').hidden = true
  byId('retry').hidden = true
  byId('status').textContent = 'Loading usage…'
  try {
    const response = await fetch('/api/usage?workspace=' + workspace + '&week=' + week, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(7000)]),
    })
    if (pending !== request) return
    if (response.status === 429) {
      const seconds = response.headers.get('Retry-After')
      byId('status').textContent = 'Too many requests. Try again in ' + seconds + (seconds === '1' ? ' second.' : ' seconds.')
      byId('retry').hidden = false
      return
    }
    if (!response.ok) throw new Error()
    const data = await response.json()
    if (pending !== request) return
    if (data.workspace !== workspace || data.week !== week) throw new Error()
    show(data)
  } catch {
    if (pending !== request) return
    byId('status').textContent = 'Usage is unavailable.'
    byId('retry').hidden = false
  }
}

for (const choice of Object.keys(dates)) {
  byId(choice).addEventListener('click', () => {
    if (choice === week) return
    byId(week).setAttribute('aria-pressed', 'false')
    week = choice
    byId(week).setAttribute('aria-pressed', 'true')
    load()
  })
}
byId('workspace').addEventListener('change', load)
byId('retry').addEventListener('click', load)
load()
