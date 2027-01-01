import { Blasto } from './kit/blasto.mjs'

const $ = selector => document.querySelector(selector)
const copy = selector => $(selector).content.cloneNode(true)
const money = cents => '$' + (cents / 100).toFixed(2)
const empty = () => ({ book: 0, pencils: 0, tape: 0 })
const draftKey = 'stationery.cart.v1'
const checkout = $('#checkout')
const retry = $('#retry')
const status = $('#status')
let rules, catalog, stock, pending, receipt, tabUpdate
let cart = empty()
let busy = false

function readDraft() {
  try {
    const raw = sessionStorage.getItem(draftKey)
    if (!raw || raw.length > 128) return empty()
    const saved = JSON.parse(raw)
    // The binding checks the exact fields and integer types. A valid draft
    // can exceed today's stock, but never the original shelf quantities.
    rules.quote(saved, stock)
    if (Object.keys(catalog).every(code => saved[code] <= catalog[code].quantity)) return saved
  } catch {
    // A damaged draft must not prevent opening the shop.
  }
  return empty()
}

function edit(code, delta) {
  cart[code] += delta
  try {
    // Drop the previous counts even if the replacement would exceed quota.
    sessionStorage.removeItem(draftKey)
    if (Object.values(cart).some(Boolean)) sessionStorage.setItem(draftKey, JSON.stringify(cart))
  } catch {
    return render('Cart changes could not be saved. Keep this page open.')
  }
  render()
}

function row(title, count, cents, code, unit) {
  const line = copy('#row')
  line.querySelector('strong').textContent = money(cents)
  line.querySelector('span').textContent = title
  const quantity = line.querySelector('.quantity')
  if (receipt) {
    quantity.textContent = count + ' × ' + money(unit)
  } else {
    quantity.querySelector('span').textContent = count
    const [minus, plus] = quantity.querySelectorAll('button')
    minus.setAttribute('aria-label', 'Remove one ' + title)
    plus.setAttribute('aria-label', 'Add one ' + title)
    minus.disabled = Boolean(pending)
    plus.disabled = Boolean(pending) || count >= stock[code]
    minus.onclick = () => edit(code, -1)
    plus.onclick = () => edit(code, 1)
  }
  $('#lines').append(line)
}

function render(message) {
  const active = document.activeElement?.getAttribute('aria-label')
  const quote = rules.quote(cart, stock)
  $('#lines').replaceChildren()
  for (const [code, product] of Object.entries(catalog)) {
    const card = $('#' + code)
    card.querySelector('small').textContent = stock[code] ? stock[code] + ' left' : 'Sold out'
    card.querySelector('button').disabled = Boolean(pending || receipt) || cart[code] >= stock[code]
    if (!receipt && cart[code]) row(product.title, cart[code], quote[code], code)
  }
  if (receipt) {
    for (const item of receipt.lines) row(item.title, item.count, item.cents, null, item.unit)
  }
  $('#title').textContent = receipt ? 'Receipt #' + receipt.id : 'Your cart'
  $('#total').textContent = money(receipt?.total ?? quote.total)
  status.textContent = message ?? (receipt ? 'Demo order saved. No payment taken.' : quote.problem || 'Demo order only. No payment needed.')
  if (tabUpdate) checkout.textContent = 'Retry tab update'
  else if (receipt) checkout.textContent = 'Shop again'
  else if (busy) checkout.textContent = 'Saving…'
  else checkout.textContent = pending ? 'Retry same order' : 'Place demo order'
  checkout.disabled = busy || (!pending && !receipt && Boolean(quote.problem))
  if (active) $('#lines').querySelector(`[aria-label="${active}"]`)?.focus()
}

// A known answer only needs local work. Keep the pending key until the
// other writes succeed so a reload can still recover the original order.
function updateTab() {
  const { error } = tabUpdate
  try {
    if (receipt) {
      sessionStorage.removeItem(draftKey)
      history.replaceState(null, '', '#receipt-' + receipt.id)
    }
    sessionStorage.removeItem('pending')
  } catch {
    const answer = receipt ? 'Order saved.' : error
    return render(answer + ' Retry the tab update. This will not send another order.')
  }
  if (receipt) cart = empty()
  pending = null
  tabUpdate = null
  render(error)
}

// Validate the whole reply before changing the shelf, receipt or pending order.
function checkShelf(left) {
  const quote = rules.quote(pending?.cart ?? empty(), left)
  if (Object.keys(catalog).some(code => left[code] > catalog[code].quantity)) throw new Error()
  return quote
}

function checkOrder(status, result) {
  if (result.key !== pending.key) throw new Error()
  const quote = checkShelf(result.stock)
  const { receipt: saved, error } = result
  if (status === 409 || status === 422) {
    const conflict = status === 409 && error === 'Order key already used.'
    const declined = status === (quote.total ? 409 : 422) && quote.problem && error === quote.problem
    if (saved !== undefined || !(conflict || declined)) throw new Error()
    return
  }
  if ((status !== 200 && status !== 201) || error !== undefined || !rules.validReceipt(saved)) {
    throw new Error()
  }
  // The server lists the chosen items in catalog order. A retry can return
  // an older receipt with the titles and prices in use at the time.
  const codes = Object.keys(catalog).filter(code => pending.cart[code])
  if (codes.length !== saved.lines.length) throw new Error()
  for (const [i, code] of codes.entries()) {
    const line = saved.lines[i]
    if (line.count !== pending.cart[code]) throw new Error()
    if (status === 201 && (line.title !== catalog[code].title || line.unit !== catalog[code].cents)) {
      throw new Error()
    }
  }
}

async function submit() {
  if (busy) return
  if (tabUpdate) return updateTab()
  if (receipt) {
    history.replaceState(null, '', '/')
    receipt = null
    cart = readDraft()
    return render()
  }
  // Record the exact request before sending it. If a reply is lost, even a
  // reload must retry the same key and counts before accepting a new draft.
  if (!pending) {
    const request = { key: crypto.randomUUID(), cart }
    try {
      sessionStorage.setItem('pending', JSON.stringify(request))
    } catch {
      return render('Allow tab storage to place a demo order.')
    }
    pending = request
  }
  busy = true
  render('Saving your demo order…')
  try {
    const response = await fetch('/api/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pending), signal: AbortSignal.timeout(8000),
    })
    const result = await response.json()
    checkOrder(response.status, result)
    receipt = result.receipt
    stock = result.stock
    tabUpdate = result
  } catch {
    busy = false
    return render('No confirmation. Retry to check the same order.')
  }
  busy = false
  updateTab()
}

async function get(path) {
  const response = await fetch(path, {
    mode: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error()
  return response.json()
}

function fillShelf() {
  for (const [code, product] of Object.entries(catalog)) {
    const card = copy('#product')
    card.querySelector('h3').textContent = product.title
    card.querySelector('span').textContent = money(product.cents)
    const add = card.querySelector('button')
    add.setAttribute('aria-label', 'Add ' + product.title)
    add.disabled = true
    add.onclick = () => edit(code, 1)
    $('#' + code).append(card)
  }
}

// Opening the page can retry reads. Only submit() may send an order.
async function openShop() {
  retry.disabled = true
  status.textContent = 'Opening the shop…'
  try {
    if (!rules) {
      rules = await Blasto.load(undefined, { signal: AbortSignal.timeout(8000) })
      catalog = rules.catalog()
      fillShelf()
    }
    const left = await get('/api/stock')
    checkShelf(left)
    stock = left
    pending = JSON.parse(sessionStorage.getItem('pending'))
    const number = /^#receipt-([1-9]\d*)$/.exec(location.hash)
    if (pending) cart = pending.cart
    else if (number) {
      const saved = await get('/api/receipts/' + number[1])
      if (!rules.validReceipt(saved) || saved.id !== Number(number[1])) throw new Error()
      receipt = saved
    } else cart = readDraft()
    render(pending ? 'No confirmation. Retry to check the same order.' : undefined)
    checkout.onclick = submit
    checkout.hidden = false
    $('#sum').hidden = false
    retry.hidden = true
  } catch {
    status.textContent = 'Cannot load this shop or receipt. Check the address or try again.'
    $('#sum').hidden = true
    checkout.hidden = true
    retry.hidden = false
    retry.disabled = false
  }
}

retry.onclick = openShop
openShop()
