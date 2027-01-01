import { DatabaseSync } from 'node:sqlite'
import { parentPort, workerData } from 'node:worker_threads'
import { bookings, isRequestId, receipts } from './schema.mts'
import type { BlastoExports } from './kit/blasto.mjs'

type Plan = BlastoExports['plan']
export type Request = Parameters<Plan>[0]
export type Booking = Request & Pick<ReturnType<Plan>, 'blocks'> & { createdAt: string }
export type Job = { type: 'list' } | { type: 'book', row: Booking, requestId?: string }
export type Reply = { rows: Booking[] } | { booked: boolean } | { unavailable: true }
  | { receipt: Booking & { confirmation: number }, created: boolean }

// Each worker owns exactly one connection for its lifetime.
const port = parentPort!
const db = new DatabaseSync(workerData, { timeout: 2000 })
const select = bookings.select({}, 3, { orderBy: 'slot' })
const list = db.prepare(select.sql)
// Match the unique index even when the column has a different default collation.
const lookup = receipts.prepareExactLookup(db, 'requestId')
const issue = db.prepare('INSERT INTO receipts (requestId, slot) VALUES (?, ?)')

// Compare in SQLite so a default collation or a truncated string from the
// driver cannot hide a change to the guest or timestamp.
const matches = db.prepare(`
  SELECT 1 FROM bookings WHERE slot = ? AND guest COLLATE BINARY = ?
    AND people = ? AND blocks = ? AND createdAt COLLATE BINARY = ?
`)

function claim(row: Booking) {
  const insert = bookings.insert(row, 'slot')
  return db.prepare(insert.sql).run(...insert.params).changes === 1
}

function bookOnce(row: Booking, requestId?: string): Reply {
  if (requestId !== undefined && !isRequestId(requestId)) throw new TypeError('Invalid request ID')
  const previous = requestId === undefined ? undefined : lookup(requestId)
  if (previous) {
    const { slot, confirmation } = previous
    const saved = bookings.select({ slot }, 1)
    const booking = bookings.decode(db.prepare(saved.sql).get(...saved.params))
    if (slot !== row.slot || booking.guest !== row.guest || booking.people !== row.people) {
      return { booked: false }
    }
    return { receipt: { ...booking, confirmation }, created: false }
  }
  if (!claim(row)) return { booked: false }
  if (requestId !== undefined) issue.run(requestId, row.slot)
  // A receipt trigger can also change the booking. Check after both inserts.
  if (!matches.get(row.slot, row.guest, row.people, row.blocks, row.createdAt)) {
    throw new Error('Saved booking does not match the reservation')
  }
  if (requestId === undefined) return { booked: true }
  // A retry must read this exact receipt. lastInsertRowid can round a large
  // integer or refer to an earlier insert if SQLite skipped the write.
  const saved = lookup(requestId)
  if (saved?.slot !== row.slot) throw new Error('Receipt does not match the reserved slot')
  return { receipt: { ...row, confirmation: saved.confirmation }, created: true }
}

function run(job: Job): Reply {
  if (job.type === 'list') return { rows: list.all(...select.params).map(bookings.decode) }
  // Keep the write and its check together even without a request ID.
  db.exec('BEGIN IMMEDIATE')
  try {
    const reply = bookOnce(job.row, job.requestId)
    db.exec('booked' in reply && !reply.booked ? 'ROLLBACK' : 'COMMIT')
    return reply
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}

port.on('message', (job: Job | 'close') => {
  if (job === 'close') {
    db.close()
    port.close()
    return
  }
  try {
    port.postMessage(run(job))
  } catch {
    port.postMessage({ unavailable: true })
  }
})
port.postMessage('ready')
