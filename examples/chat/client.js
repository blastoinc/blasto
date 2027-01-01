const form = document.querySelector('form')
const log = document.querySelector('ol')
const empty = document.querySelector('#empty')
const statusText = document.querySelector('#status')
const error = document.querySelector('#error')
const guest = document.querySelector('#guest')
const draft = document.querySelector('#draft')
const button = form.querySelector('button')
const latest = document.querySelector('#latest')
const count = document.querySelector('#count')
const clock = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' })

function append(note) {
  const item = document.createElement('li')
  item.dataset.id = note.id
  const badge = document.createElement('b')
  badge.setAttribute('aria-hidden', 'true')
  badge.textContent = note.author[0]
  if (note.author === 'Owen') badge.className = 'owen'
  const name = document.createElement('strong')
  name.textContent = note.author
  const time = document.createElement('time')
  time.dateTime = note.time
  time.textContent = clock.format(new Date(note.time))
  name.append(time)
  const text = document.createElement('bdi')
  text.textContent = note.text
  item.append(badge, name, text)
  log.append(item)
  if (log.children.length > 20) log.firstElementChild.remove()
}

// Scroll positions can be fractional even though the heights are integers.
function atEnd() {
  return log.scrollHeight - log.clientHeight - log.scrollTop <= 2
}

function updateJump() {
  latest.hidden = atEnd()
}

log.addEventListener('scroll', updateJump)
new ResizeObserver(updateJump).observe(log)
latest.onclick = () => {
  log.focus()
  log.scrollTop = log.scrollHeight
  updateJump()
}

// The browser may round scrollTop to whole pixels. Keep the original
// offset across updates so the rounding never adds up while reading.
let reading
function readingPosition() {
  if (atEnd()) return null
  const top = log.getBoundingClientRect().top + log.clientTop
  const first = Array.from(log.children).find(item => item.getBoundingClientRect().bottom > top)
  if (!first) return null
  const id = first.dataset.id
  const offset = first.getBoundingClientRect().top - top
  if (reading?.id === id && reading.scrollTop === log.scrollTop &&
      Math.abs(reading.offset - offset) <= 1) return reading
  return { id, offset }
}

function showNotes(notes, replace) {
  reading = readingPosition()
  if (replace) log.replaceChildren()
  for (const note of notes) append(note)
  empty.hidden = log.childElementCount > 0

  if (!reading) {
    log.scrollTop = log.scrollHeight
  } else {
    // Snapshots replace the elements. If the note expired, start at the oldest one left.
    const same = Array.from(log.children).find(item => item.dataset.id === reading.id)
    const top = log.getBoundingClientRect().top + log.clientTop
    log.scrollTop = same ? log.scrollTop + same.getBoundingClientRect().top - top - reading.offset : 0
    reading.scrollTop = log.scrollTop
  }
  updateJump()
}

let feed
let socket
let sending = false
let replyTimer
let pending
let delay = 500
const retryKey = 'studio-chat.pending.v1'
const retryMessage = 'Check the room before sending again.'

// Only keep a submitted note. A storage failure must not stop a live chat.
function remember(note) {
  try {
    if (note) sessionStorage.setItem(retryKey, JSON.stringify(note))
    else sessionStorage.removeItem(retryKey)
  } catch {
    // The in-memory retry still works while the page is open.
  }
}

function canRestore(text) {
  // In Unicode mode Cs matches lone surrogates, leaving emoji intact.
  return typeof text === 'string' && text.length <= draft.maxLength &&
    !/[\p{Cc}\p{Cs}]/u.test(text) && text.trim() !== '' && Array.from(text.trim()).length <= 120
}

function restore() {
  try {
    const raw = sessionStorage.getItem(retryKey)
    if (raw === null) return
    if (raw.length > 2048) return remember(null)
    const { author, text, sendId } = JSON.parse(raw)
    if ((author !== 'Maya' && author !== 'Owen') ||
        !canRestore(text) ||
        typeof sendId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(sendId)) {
      return remember(null)
    }
    pending = { author, text, sendId }
    guest.value = author
    draft.value = text
    error.textContent = retryMessage
  } catch {
    remember(null)
  }
}

function update() {
  const connected = socket?.readyState === WebSocket.OPEN && feed.readyState === EventSource.OPEN
  statusText.textContent = connected ? 'Connected' : 'Connecting…'
  statusText.classList.toggle('live', connected)
  const size = Array.from(draft.value.trim()).length
  count.textContent = size + ' / 120'
  button.disabled = sending || !connected || !size || size > 120
  draft.readOnly = sending
  guest.disabled = sending
}

function receive() {
  feed = new EventSource('/events')
  feed.addEventListener('snapshot', event => showNotes(JSON.parse(event.data), true))
  feed.addEventListener('note', event => showNotes([JSON.parse(event.data)], false))
  feed.onopen = update
  feed.onerror = () => {
    update()
    // Browsers resume a broken stream with Last-Event-ID. A refused
    // connection (for example a full room) can close the source for good.
    if (feed.readyState === EventSource.CLOSED) setTimeout(receive, 3000)
  }
}

function reconnect(previous) {
  // Stop listening before closing. A late reply must not clear a newer draft.
  if (previous !== socket) return
  socket = null
  clearTimeout(replyTimer)
  previous.close()
  if (sending) error.textContent = retryMessage
  sending = false
  update()
  setTimeout(connect, delay)
  delay = Math.min(8000, delay * 2)
}

function connect() {
  socket = new WebSocket('ws://' + location.host + '/send')
  socket.onopen = () => {
    delay = 500
    update()
  }
  socket.onclose = event => reconnect(event.target)
  socket.onmessage = event => {
    if (event.target !== socket) return
    const reply = JSON.parse(event.data)
    clearTimeout(replyTimer)
    sending = false
    if (reply.id) {
      draft.value = ''
      pending = undefined
      remember(null)
    }
    error.textContent = reply.error ?? ''
    update()
    draft.focus()
  }
}

function sameNote() {
  return pending && pending.author === guest.value && pending.text.trim() === draft.value.trim()
}

draft.oninput = guest.onchange = () => {
  if (pending && !sameNote()) remember(null)
  error.textContent = ''
  update()
}
form.onsubmit = event => {
  event.preventDefault()
  update()
  if (button.disabled) return
  // Compare the trimmed note, but send the current draft for server validation.
  const author = guest.value
  const text = draft.value
  pending = { author, text, sendId: sameNote() ? pending.sendId : crypto.randomUUID() }
  // A pasted control character must reach server validation without
  // replacing an earlier valid copy of the same note in storage.
  if (canRestore(text)) remember(pending)
  socket.send(JSON.stringify(pending))
  sending = true
  // The note may already have been saved. Leave the retry to the sender.
  replyTimer = setTimeout(reconnect, 10_000, socket)
  update()
}

restore()
receive()
connect()
