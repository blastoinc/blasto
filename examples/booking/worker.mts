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
const lookup = db.prepare('SELECT confirmation, requestId, slot FROM receipts WHERE requestId COLLATE BINARY = ?')
const issue = db.prepare('INSERT INTO receipts (requestId, slot) VALUES (?, ?)')

function claim(row: Booking) {
  const insert = bookings.insert(row, 'slot')
  return db.prepare(insert.sql).run(...insert.params).changes === 1
}

function bookOnce(row: Booking, requestId: string): Reply {
  if (!isRequestId(requestId)) throw new TypeError('Invalid request ID')
  const previous = lookup.get(requestId)
  if (previous) {
    const { slot, confirmation } = receipts.decode(previous)
    const saved = bookings.select({ slot }, 1)
    const booking = bookings.decode(db.prepare(saved.sql).get(...saved.params))
    if (slot !== row.slot || booking.guest !== row.guest || booking.people !== row.people) {
      return { booked: false }
    }
    return { receipt: { ...booking, confirmation }, created: false }
  }
  if (!claim(row)) return { booked: false }
  issue.run(requestId, row.slot)
  // A retry must read this exact receipt. lastInsertRowid can round a large
  // integer or refer to an earlier insert if SQLite skipped the write.
  const { confirmation, slot } = receipts.decode(lookup.get(requestId))
  if (slot !== row.slot) throw new Error('Receipt does not match the reserved slot')
  return { receipt: { ...row, confirmation }, created: true }
}

function run(job: Job): Reply {
  if (job.type === 'list') return { rows: list.all(...select.params).map(bookings.decode) }
  if (job.requestId === undefined) return { booked: claim(job.row) }
  // Serialize the lookup and both writes across connections and servers.
  db.exec('BEGIN IMMEDIATE')
  try {
    const reply = bookOnce(job.row, job.requestId)
    db.exec('COMMIT')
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
