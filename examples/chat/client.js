const form = document.querySelector('form')
const log = document.querySelector('ol')
const empty = document.querySelector('#empty')
const statusText = document.querySelector('#status')
const error = document.querySelector('#error')
const guest = document.querySelector('#guest')
const draft = document.querySelector('#draft')
const button = document.querySelector('button')
const count = document.querySelector('#count')
const clock = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' })

function append(note) {
  const item = document.createElement('li')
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
  empty.hidden = true
  log.scrollTop = log.scrollHeight
}

let feed
let socket
let sending = false
let replyTimer
let pending
let delay = 500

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
  feed.addEventListener('snapshot', event => {
    log.replaceChildren()
    empty.hidden = false
    for (const note of JSON.parse(event.data)) append(note)
  })
  feed.addEventListener('note', event => append(JSON.parse(event.data)))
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
  if (sending) error.textContent = 'Check the room before sending again.'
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
    }
    error.textContent = reply.error ?? ''
    update()
    draft.focus()
  }
}

draft.oninput = () => {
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
  const retry = pending && pending.author === author && pending.text.trim() === text.trim()
  pending = { author, text, sendId: retry ? pending.sendId : crypto.randomUUID() }
  socket.send(JSON.stringify(pending))
  sending = true
  // The note may already have been saved. Leave the retry to the sender.
  replyTimer = setTimeout(reconnect, 10_000, socket)
  update()
}

receive()
connect()
