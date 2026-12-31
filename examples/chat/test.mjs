import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { WebSocket } from 'ws'
import { openRoom } from './server.mjs'

function directory(t) {
  const folder = mkdtempSync(join(tmpdir(), 'studio-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}

async function start(t, folder) {
  const room = await openRoom({ folder })
  t.after(() => room.close())
  return room.url
}

async function writer(url) {
  const ws = new WebSocket(url + '/send', { origin: url })
  await once(ws, 'open')
  return ws
}

async function post(ws, text, author = 'Maya') {
  const response = once(ws, 'message')
  ws.send(JSON.stringify({ author, text }))
  const [bytes] = await response
  return JSON.parse(bytes)
}

async function stream(url, id) {
  const response = await fetch(url + '/events', {
    headers: id ? { 'Last-Event-ID': id } : {},
    signal: AbortSignal.timeout(12000),
  })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /^text\/event-stream/)
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  return async () => {
    for (;;) {
      while (!buffer.includes('\n\n')) {
        const { value, done } = await reader.read()
        assert.ok(!done, 'unexpected end of stream')
        buffer += value
      }
      const end = buffer.indexOf('\n\n')
      const lines = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      if (!lines.startsWith('event: ')) continue
      const [type, cursor, data] = lines.split('\n')
      return { type: type.slice(7), id: cursor.slice(4), data: JSON.parse(data.slice(6)) }
    }
  }
}

test('two readers see the same accepted notes and resume after the last one', { timeout: 20000 }, async t => {
  const url = await start(t)
  const first = await stream(url)
  const second = await stream(url)
  for (const read of [first, second]) assert.deepEqual(await read(), { type: 'snapshot', id: '', data: [] })
  const maya = await writer(url)
  const owen = await writer(url)
  const opening = await post(maya, '  Try blue?  ')
  const note = await first()
  assert.equal(note.type, 'note')
  assert.equal(note.id, opening.id)
  assert.equal(note.data.text, 'Try blue?')
  assert.deepEqual(await second(), note)

  assert.match((await post(maya, 'Try blue?')).error, /just sent/)
  const next = await post(owen, 'Try blue?', 'Owen')
  const later = await post(maya, 'Good idea!')
  const replay = await stream(url, opening.id)
  for (const { id } of [next, later]) {
    const event = await first()
    assert.equal(event.id, id)
    assert.deepEqual(await replay(), event)
  }
  const live = await post(owen, 'See you soon.', 'Owen')
  assert.equal((await replay()).id, live.id)
})

test('invalid drafts stay out of the log and a valid send still works', async t => {
  const url = await start(t)
  const ws = await writer(url)
  const response = once(ws, 'message')
  ws.send('broken')
  assert.ok(JSON.parse((await response)[0]).error)
  for (const value of ['   ', 'bad\nline', 12, '\ud800', '🍎'.repeat(121)]) {
    assert.ok((await post(ws, value)).error)
  }
  assert.ok((await post(ws, 'Hello', 'Guest')).error)
  const text = '🍎'.repeat(120)
  const { id } = await post(ws, text)
  const { data } = await (await stream(url))()
  assert.deepEqual(data.map(note => [note.id, note.text]), [[id, text]])
})

test('restart reads only the last 20 notes and resets an expired cursor', async t => {
  const folder = directory(t)
  const room = await openRoom({ folder })
  const ids = []
  try {
    for (let i = 0; i < 3; i++) {
      const ws = await writer(room.url)
      for (let j = 0; j < 7; j++) ids.push((await post(ws, 'Note ' + ids.length)).id)
    }
  } finally {
    await room.close()
  }
  const url = await start(t, folder)
  const snapshot = await (await stream(url, ids[0]))()
  assert.equal(snapshot.type, 'snapshot')
  assert.equal(snapshot.id, ids.at(-1))
  assert.deepEqual(snapshot.data.map(note => note.id), ids.slice(1))
  const replay = await (await stream(url, ids.at(-2)))()
  assert.equal(replay.type, 'note')
  assert.equal(replay.id, ids.at(-1))
})

test('save failure cannot publish a note and a broken history cannot start', async t => {
  const folder = directory(t)
  const url = await start(t, folder)
  const ws = await writer(url)
  rmSync(folder, { recursive: true })
  writeFileSync(folder, 'unavailable')
  assert.match((await post(ws, 'Oops')).error, /save/)
  assert.deepEqual((await (await stream(url))()).data, [])
  const broken = directory(t)
  writeFileSync(join(broken, 'notes.json'), '[{}]')
  await assert.rejects(openRoom({ folder: broken }), /Invalid saved note/)
})

test('keep other origins, private files, binary and oversized frames out', async t => {
  const url = await start(t)
  for (const path of ['/kit/node.mjs', '/history/notes.json', '/room.blasto', '/events?extra']) {
    assert.equal((await fetch(url + path)).status, 404)
  }
  const origin = 'https://other.example'
  assert.equal((await fetch(url + '/events', { headers: { origin } })).status, 403)
  const foreign = new WebSocket(url + '/send', { origin })
  await assert.rejects(once(foreign, 'open'), /403/)
  for (const [message, code] of [[Buffer.from('bytes'), 1003], ['x'.repeat(2049), 1009]]) {
    const ws = await writer(url)
    const closed = once(ws, 'close')
    ws.send(message)
    assert.equal((await closed)[0], code)
  }
})

test('bound send bursts and the number of readers and writers', async t => {
  const url = await start(t)
  for (let i = 0; i < 8; i++) {
    const read = await stream(url)
    assert.equal((await read()).type, 'snapshot')
  }
  assert.equal((await fetch(url + '/events')).status, 503)
  const writers = await Promise.all(Array.from({ length: 8 }, () => writer(url)))
  await assert.rejects(writer(url), /503/)
  const fast = writers[0]
  const closed = once(fast, 'close')
  for (let i = 0; i < 9; i++) fast.send('not JSON')
  assert.equal((await closed)[0], 1008)
  assert.ok((await post(writers[1], 'Still here.')).id)
})
