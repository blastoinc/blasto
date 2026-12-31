const times = document.querySelector('#times')
const guest = document.querySelector('#guest')
const people = document.querySelector('#people')
const reserve = document.querySelector('#reserve')
const refresh = document.querySelector('#refresh')
const status = document.querySelector('[role=status]')
const form = document.querySelector('form')
let selected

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
      choose(session)
      show('Ready to reserve ' + session.time + '.')
    }
    times.append(button)
  }
  const available = sessions.filter(s => !s.booking)
  // A refresh can keep the same time, but must never choose another one.
  choose(available.find(s => s.slot === selected?.slot))
  if (!available.length) return 'All tables are booked.'
  return selected ? 'Ready to reserve ' + selected.time + '.' : 'Choose a time for your group.'
}

async function load(message = '', tone = '') {
  for (const field of form.elements) field.disabled = true
  try {
    const response = await fetch('/api/sessions')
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
  const body = JSON.stringify({ slot, guest: guest.value, people: Number(people.value) })
  for (const field of form.elements) field.disabled = true
  // Even a lost response can mean the table was saved. Require a fresh
  // choice before another submission, including after an interrupted read.
  selected = undefined
  show('Reserving…')
  try {
    const response = await fetch('/api/book', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    })
    if (response.status === 409) return load(time + ' was just booked by another guest.', 'error')
    if (response.status !== 201) throw new Error()
    const booking = await response.json()
    return load('Confirmed for ' + booking.guest + ' at ' + time + '. ' + booking.blocks + ' clay blocks set aside.', 'success')
  } catch {
    return load('Could not confirm. Check the schedule before trying again.', 'error')
  }
}

refresh.onclick = () => load()
load()
