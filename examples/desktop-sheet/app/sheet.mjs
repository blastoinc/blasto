const sample = [
  ['Garden roses', '6', '14.50'],
  ['Ranunculus', '8', '9.75'],
  ['Sweet peas', '5', '8.20'],
  ['Delphinium', '4', '12.00'],
  ['Poppies', '7', '7.50'],
  ['Eucalyptus', '3', '6.00'],
]
const labels = ['Variety', 'Bunches', 'Price in dollars']
const instructions = [
  'Enter a variety using 1 to 30 characters.',
  'Enter a whole number from 0 to 999.',
  'Enter a price from 0 to 999.99 with up to two decimal places.',
]
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const format = cents => money.format(cents / 100)
const storageKey = 'stemline.sheet.v1'
const $ = id => document.getElementById(id)
const notice = document.querySelector('[role=status]')
const rows = []
let selected = 0
let saved
let api

function message(text, error = false) {
  notice.textContent = text
  notice.classList.toggle('error', error)
}

function parse([name, bunches, price]) {
  const parts = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(price)
  const checks = [
    name.trim().length > 0 && name.length <= 30 && !/[\r\n]/.test(name),
    /^\d{1,3}$/.test(bunches),
    Boolean(parts),
  ]
  const cents = parts ? Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0')) : 0
  return { checks, item: { bunches: checks[1] ? Number(bunches) : 0, cents } }
}

function pasteCells(event, i, column) {
  const text = event.clipboardData?.getData('text/plain')
  if (!text || !/[\t\r\n]/.test(text)) return
  event.preventDefault()
  if (!api) return
  // Even six full rows with CRLF fit in 258 UTF-16 code units.
  if (text.length > 512) return message('Paste too large. Use cells A1:C6.', true)
  const lines = text.split(/\r\n?|\n/)
  if (lines.at(-1) === '') lines.pop()
  const block = lines.map(line => line.split('\t'))
  const width = block[0].length
  if (block.some(row => row.length !== width)) {
    return message('Paste a rectangle with the same number of cells in each row.', true)
  }
  if (i + block.length > rows.length || column + width > labels.length) {
    return message('Paste within A1:C6. Column D is calculated.', true)
  }

  // Check only the pasted fields so a block can repair part of an invalid row.
  const data = snapshot()
  const edits = []
  for (const [offset, fields] of block.entries()) {
    const row = i + offset
    data[row].splice(column, width, ...fields)
    const { checks } = parse(data[row])
    for (const [index, value] of fields.entries()) {
      const j = column + index
      const cell = rows[row].inputs[j]
      if (!checks[j]) return message('Paste canceled. ' + cell.id + ' · ' + instructions[j], true)
      edits.push({ cell, value })
    }
  }
  for (const { cell, value } of edits) cell.value = value
  event.currentTarget.select()
  update()
}

function readSaved() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey))
    if (Array.isArray(data) && data.length === sample.length &&
        data.every(row => Array.isArray(row) && row.length === 3 &&
          row.every(value => typeof value === 'string') && parse(row).checks.every(Boolean))) {
      saved = JSON.stringify(data)
      return data
    }
  } catch {
    // Storage can be unavailable or contain data from an earlier version.
  }
  return sample
}

function switchCell(event, i, column) {
  if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return
  const cell = event.currentTarget
  if (event.key === 'Escape') {
    cell.value = cell.dataset.original
    cell.select()
    update()
    return
  }
  const allSelected = cell.selectionStart === 0 && cell.selectionEnd === cell.value.length
  const movement = {
    ArrowUp: [-1, 0], ArrowDown: [1, 0], Enter: [event.shiftKey ? -1 : 1, 0],
    ArrowLeft: allSelected && [0, -1], ArrowRight: allSelected && [0, 1],
  }[event.key]
  if (!movement) return
  event.preventDefault()
  const [vertical, horizontal] = movement
  const next = rows[i + vertical]?.inputs[column + horizontal]
  if (next) next.focus()
}

for (const [i, values] of readSaved().entries()) {
  const row = document.querySelector('tbody').insertRow()
  const index = document.createElement('th')
  index.scope = 'row'
  index.textContent = i + 1
  row.append(index)
  const inputs = values.map((value, j) => {
    const cell = document.createElement('input')
    cell.id = 'ABC'[j] + (i + 1)
    cell.value = value
    cell.disabled = true
    cell.autocomplete = 'off'
    cell.inputMode = ['text', 'numeric', 'decimal'][j]
    cell.setAttribute('aria-label', cell.id + ' ' + labels[j])
    cell.addEventListener('focus', () => {
      cell.dataset.original = cell.value
      cell.select()
      selected = i
      $('address').textContent = cell.id
      formula()
    })
    cell.addEventListener('keydown', event => switchCell(event, i, j))
    cell.addEventListener('paste', event => pasteCells(event, i, j))
    cell.addEventListener('input', update)
    row.insertCell().append(cell)
    return cell
  })
  const line = row.insertCell()
  line.id = 'D' + (i + 1)
  rows.push({ inputs, line })
}

const snapshot = () => rows.map(row => row.inputs.map(cell => cell.value))
function formula() {
  const n = selected + 1
  $('formula').textContent = 'D' + n + ' = B' + n + ' × C' + n + ' = ' + rows[selected].line.textContent
}

function unavailable() {
  api = undefined
  for (const { inputs, line } of rows) {
    for (const cell of inputs) cell.disabled = true
    line.textContent = '—'
  }
  for (const id of ['quantity', 'count', 'amount', 'total', 'formula']) $(id).textContent = '—'
  $('save').disabled = $('restore').disabled = true
  $('retry').hidden = false
  message('Calculations unavailable. Check the local build and retry.', true)
}

function update() {
  const data = snapshot()
  const parsed = data.map(parse)
  const errors = []
  for (const [i, row] of rows.entries()) {
    row.inputs.forEach((cell, j) => {
      const valid = parsed[i].checks[j]
      cell.setAttribute('aria-invalid', String(!valid))
      cell.title = valid ? '' : instructions[j]
      if (!valid) errors.push(cell.id + ' · ' + instructions[j])
    })
  }
  try {
    // Invalid rows contribute nothing. Hide every aggregate until repaired.
    const order = api.quote(parsed.map(row => row.checks.every(Boolean) ? row.item : { bunches: 0, cents: 0 }))
    if (!order.valid) return unavailable()
    rows.forEach(({ line }, i) => {
      line.textContent = parsed[i].checks.every(Boolean) ? format(order.lines[i]) : '—'
    })
    $('count').textContent = $('quantity').textContent = errors.length ? '—' : order.bunches
    $('total').textContent = $('amount').textContent = errors.length ? '—' : format(order.cents)
    $('save').disabled = errors.length > 0
    $('state').textContent = saved === JSON.stringify(data) ? 'Saved locally' : 'Unsaved'
    message(errors[0] ?? 'Edit any variety, bunch count or price. Amounts update automatically.', errors.length > 0)
    formula()
  } catch {
    unavailable()
  }
}

$('save').onclick = () => {
  const data = JSON.stringify(snapshot())
  try {
    localStorage.setItem(storageKey, data)
    saved = data
    $('state').textContent = 'Saved locally'
    message('Saved on this device.')
  } catch {
    message('Could not save. Your edits are still open.', true)
  }
}
$('restore').onclick = () => {
  rows.forEach(({ inputs }, i) => inputs.forEach((cell, j) => { cell.value = sample[i][j] }))
  update()
  rows[0].inputs[1].focus()
}
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    $('save').click()
  }
})

async function load() {
  $('retry').hidden = true
  try {
    const { Blasto } = await import('./kit/blasto.mjs')
    const response = await fetch('./kit/program.wasm', { mode: 'same-origin', redirect: 'error' })
    if (!response.ok) throw new Error()
    api = await Blasto.load(await WebAssembly.compile(await response.arrayBuffer()))
    for (const { inputs } of rows) for (const cell of inputs) cell.disabled = false
    $('restore').disabled = false
    update()
    rows[0].inputs[1].focus()
  } catch {
    unavailable()
  }
}

$('retry').onclick = load
load()
