const times = document.querySelector('#times')
const guest = document.querySelector('#guest')
const people = document.querySelector('#people')
const reserve = document.querySelector('#reserve')
const refresh = document.querySelector('#refresh')
const retry = document.querySelector('#retry')
const status = document.querySelector('[role=status]')
const form = document.querySelector('form')
const timeoutMs = 8000
let selected
let pending = restore()
if (pending) guest.value = pending.request.guest

// Keep the demo request on this history entry. A fresh visit to the same
// URL starts without it. Get the time label from the current schedule.
function restore() {
  const { id, request } = history.state?.studioAttempt ?? {}
  if (typeof id !== 'string' || !request) return
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) return
  const { slot, guest, people } = request
  if (!Number.isInteger(slot) || !Number.isInteger(people)) return
  if (guest !== 'Maya' && guest !== 'Owen') return
  return { id, request: { slot, guest, people } }
}

function remember(attempt) {
  pending = attempt
  try {
    const state = attempt ? { studioAttempt: { id: attempt.id, request: attempt.request } } : null
    history.replaceState(state, '')
  } catch {
    // If history writes are unavailable, retry still works on this page.
  }
}

function forget() {
  if (pending) remember(undefined)
  retry.disabled = retry.hidden = true
}

function show(message, tone = '') {
  status.textContent = message
  status.dataset.tone = tone
}

function choose(session) {
  selected = session
  reserve.disabled = people.disabled = !session
  for (const button of times.children) {
    button.setAttribute('aria-pressed', String(button.value === String(session?.slot)))
  }
  const size = Number(people.value) || 2
  people.replaceChildren()
  if (!session) return
  for (let n = 1; n <= session.capacity; n++) {
    people.add(new Option(n === 1 ? '1 person' : n + ' people', n))
  }
  people.value = Math.min(size, session.capacity)
}

function display(sessions) {
  // Offer a receipt only for a saved table that could be ours. The server
  // checks the request ID. Matching the guest's name alone proves nothing.
  const match = sessions.find(s => s.slot === pending?.request.slot)
  const saved = match?.booking
  retry.disabled = retry.hidden = !(pending && saved &&
    saved.guest === pending.request.guest && saved.people === pending.request.people)
  if (!retry.hidden) {
    pending.time = match.time
    retry.textContent = 'Retry confirmation for ' + match.time
  }
  times.replaceChildren()
  for (const session of sessions) {
    const { slot, time, capacity, booking } = session
    const button = document.createElement('button')
    button.type = 'button'
    button.value = slot
    button.textContent = time
    const detail = document.createElement('span')
    detail.textContent = booking ? 'Booked by ' + booking.guest : 'Up to ' + capacity + ' people'
    button.append(detail)
    button.disabled = Boolean(booking)
    button.onclick = () => {
      forget()
      choose(session)
      show('Ready to reserve ' + session.time + '.')
    }
    times.append(button)
  }
  const available = sessions.filter(s => !s.booking)
  // A refresh can keep the same time, but must never choose another one.
  choose(available.find(s => s.slot === selected?.slot))
  if (!retry.hidden) return 'Check your confirmation for ' + pending.time + '.'
  if (!available.length) return 'All tables are booked.'
  return selected ? 'Ready to reserve ' + selected.time + '.' : 'Choose a time for your group.'
}

async function load(message = '', tone = '') {
  for (const field of form.elements) field.disabled = true
  try {
    const response = await fetch('/api/sessions', { signal: AbortSignal.timeout(timeoutMs) })
    if (!response.ok) throw new Error()
    const prompt = display(await response.json())
    show(message || prompt, tone)
  } catch {
    display([])
    show((message + ' Could not load times. Try Refresh.').trim(), 'error')
  } finally {
    refresh.disabled = guest.disabled = false
  }
}

form.onsubmit = async event => {
  event.preventDefault()
  if (reserve.disabled || !selected) return
  const { slot, time } = selected
  const request = { slot, guest: guest.value, people: Number(people.value) }
  await submit({ id: crypto.randomUUID(), time, request })
}

function matchesReceipt(booking, request) {
  return booking?.slot === request.slot && booking.guest === request.guest &&
    booking.people === request.people && booking.blocks === request.people * 2 &&
    typeof booking.createdAt === 'string' && !booking.createdAt.includes('\0') &&
    Number.isSafeInteger(booking.confirmation)
}

async function submit(attempt) {
  const { id, time, request } = attempt
  for (const field of form.elements) field.disabled = true
  // Even a lost response can mean the table was saved. Require a fresh
  // choice before another submission, including after an interrupted read.
  selected = undefined
  if (pending !== attempt) remember(attempt)
  show('Reserving…')
  try {
    const response = await fetch('/api/book', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': id },
      body: JSON.stringify(request), signal: AbortSignal.timeout(timeoutMs),
    })
    if (response.status === 409) {
      forget()
      return load(time + ' was just booked by another guest.', 'error')
    }
    if (response.status !== 201 && response.status !== 200) throw new Error()
    const booking = await response.json()
    if (!matchesReceipt(booking, request)) throw new Error('Inconsistent receipt')
    forget()
    return load('Confirmed for ' + booking.guest + ' at ' + time + '. ' + booking.blocks +
      ' clay blocks set aside. Confirmation #' + booking.confirmation + '.', 'success')
  } catch {
    return load('Could not confirm. Check the schedule before trying again.', 'error')
  }
}

retry.onclick = () => {
  if (!retry.disabled && pending) return submit(pending)
}
guest.onchange = forget
refresh.onclick = () => load()
load()
