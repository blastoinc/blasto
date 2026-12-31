import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { setTimeout } from 'node:timers/promises'
import { table } from '../../tools/sql-builder/index.mts'
import { changes, migrate } from './migrate.mts'
import { openPool } from './pool.mts'
import { openStudio } from './server.mts'

async function temporary(run: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-'))
  try {
    await run(join(dir, 'test.sqlite'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('typed queries bind all values and check every returned field', () => {
  const orders = table('order', { id: 'integer', label: 'text' })
  const db = new DatabaseSync(':memory:')
  const label = "Maya's kiln ?"
  const row = { id: 1, label }
  try {
    db.exec('CREATE TABLE "order" (id INTEGER PRIMARY KEY, label TEXT NOT NULL) STRICT')
    const insert = orders.insert(row)
    assert.equal(insert.sql.includes(label), false)
    assert.deepEqual(insert.params, [1, label])
    db.prepare(insert.sql).run(...insert.params)
    const query = orders.select({ label }, 1)
    assert.deepEqual(query.params, [label, 1])
    assert.deepEqual(orders.decode(db.prepare(query.sql).get(...query.params)), row)
  } finally {
    db.close()
  }
  assert.throws(() => table('two words', { id: 'integer' }))
  assert.throws(() => table('orders', { id: 'integer', ID: 'text' }))
  assert.throws(() => orders.select({}, 101))
  assert.throws(() => orders.insert({ id: 1.5, label }))
  assert.throws(() => orders.insert({ id: 1, label: 'a\0b' }))
  assert.throws(() => orders.decode({ id: 1, label: 9 }))
  // @ts-expect-error Filters must name a column.
  assert.throws(() => orders.select({ other: 1 }, 1))
  // @ts-expect-error Require an integer ID.
  assert.throws(() => orders.insert({ id: '1', label }))
  // @ts-expect-error Require every field.
  assert.throws(() => orders.insert({ id: 1 }))
  // @ts-expect-error Only named columns can be conflict targets.
  assert.throws(() => orders.insert(row, 'other'))
})

test('migrations upgrade once, detect drift and roll back an entire failed batch', () => temporary(async path => {
  migrate(path, [changes[0]])
  const first = new DatabaseSync(path)
  first.exec("INSERT INTO bookings VALUES (1, 'Maya', 2, 4)")
  first.close()
  migrate(path)
  migrate(path)
  assert.throws(() => migrate(path, [changes[0]]), /changed or removed/)
  assert.throws(() => migrate(path, ['SELECT 1', changes[1]]), /changed or removed/)
  const pending = [...changes, 'DELETE FROM bookings', 'CREATE TABLE extra(id INTEGER)']
  assert.throws(() => migrate(path, [...pending, 'SELECT * FROM missing']), /no such table/)
  assert.throws(() => migrate(path, [...pending, 'COMMIT']), /not authorized/)
  const check = new DatabaseSync(path, { readOnly: true })
  try {
    assert.equal(check.prepare('SELECT createdAt FROM bookings WHERE slot = 1').get()?.createdAt, '')
    assert.equal(check.prepare('SELECT count(*) AS n FROM versions').get()?.n, 2)
    assert.equal(check.prepare("SELECT name FROM sqlite_master WHERE name = 'extra'").get(), undefined)
  } finally {
    check.close()
  }
}))

test('two occupied connections admit eight waiting jobs and recover from contention', () => temporary(async path => {
  const pool = await openPool(path)
  const lock = new DatabaseSync(path)
  try {
    lock.exec('BEGIN IMMEDIATE')
    const writes = ['Maya', 'Owen'].map(guest => pool.run({
      type: 'book', row: { slot: 1, people: 1, blocks: 2, guest, createdAt: '2026-01-03' },
    }))
    const reads = Array.from({ length: 8 }, () => pool.run({ type: 'list' }))
    assert.deepEqual(await pool.run({ type: 'list' }), { unavailable: true })
    await setTimeout(50)
    lock.exec('ROLLBACK')
    const results = await Promise.all(writes)
    assert.equal(results.filter(r => 'booked' in r && r.booked).length, 1)
    assert.equal(results.filter(r => 'booked' in r && !r.booked).length, 1)
    for (const reply of await Promise.all(reads)) assert.ok('rows' in reply && reply.rows.length === 1)
  } finally {
    lock.close()
    await pool.close()
  }
  assert.deepEqual(await pool.run({ type: 'list' }), { unavailable: true })
}))

function post(url: string, body: unknown, origin = url, type = 'application/json') {
  return fetch(url + '/api/book', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': type },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

const sample = { slot: 1, guest: 'Maya', people: 2 }

test('bad input and oversized requests never reserve a table', () => temporary(async path => {
  const app = await openStudio(path)
  try {
    const url = app.url
    assert.equal((await post(url, sample, 'null')).status, 403)
    assert.equal((await post(url, sample, url, 'text/plain')).status, 415)
    assert.equal((await post(url, 'x'.repeat(513))).status, 413)
    assert.equal((await post(url, '{')).status, 400)
    assert.equal((await post(url, { ...sample, people: '2' })).status, 400)
    assert.equal((await post(url, { ...sample, blocks: 1 })).status, 400)
    assert.equal((await post(url, { ...sample, people: 3 })).status, 422)
    assert.equal((await post(url, { ...sample, guest: 'Sam' })).status, 422)
    assert.equal((await fetch(url + '/data/studio.sqlite')).status, 404)
    for (const session of await (await fetch(url + '/api/sessions')).json()) assert.equal(session.booking, null)
  } finally {
    await app.close()
  }
}))

test('two independent servers race for one slot and preserve the winner on restart', () => temporary(async path => {
  const first = await openStudio(path)
  let winner
  try {
    const second = await openStudio(path)
    try {
      const responses = await Promise.all([post(first.url, sample), post(second.url, { ...sample, guest: 'Owen' })])
      assert.deepEqual(responses.map(r => r.status).sort(), [201, 409])
      const index = responses.findIndex(r => r.status === 201)
      winner = await responses[index].json()
      assert.equal(winner.guest, index === 0 ? 'Maya' : 'Owen')
      assert.equal(winner.blocks, 4)
    } finally {
      await second.close()
    }
  } finally {
    await first.close()
  }
  const next = await openStudio(path)
  try {
    const sessions = await (await fetch(next.url + '/api/sessions')).json()
    assert.equal(sessions.length, 3)
    assert.deepEqual(sessions[0].booking, winner)
    assert.equal(sessions[1].booking, null)
    assert.equal(sessions[2].booking, null)
    assert.equal((await post(next.url, { ...sample, slot: 3, people: 6 })).status, 201)
  } finally {
    await next.close()
  }
}))

test('a timed out write leaves the table available for a later attempt', () => temporary(async path => {
  const app = await openStudio(path)
  try {
    const lock = new DatabaseSync(path)
    try {
      lock.exec('BEGIN IMMEDIATE')
      assert.equal((await post(app.url, sample)).status, 503)
    } finally {
      lock.close()
    }
    assert.equal((await post(app.url, sample)).status, 201)
  } finally {
    await app.close()
  }
}))
