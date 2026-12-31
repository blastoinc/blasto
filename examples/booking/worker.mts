import { DatabaseSync } from 'node:sqlite'
import { parentPort, workerData } from 'node:worker_threads'
import { table } from '../../tools/sql-builder/index.mts'
import type { BlastoExports } from './kit/blasto.mjs'

const bookings = table('bookings', {
  slot: 'integer', guest: 'text', people: 'integer', blocks: 'integer', createdAt: 'text',
})
const receipts = table('receipts', { confirmation: 'integer', requestId: 'text', slot: 'integer' })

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
const issue = db.prepare('INSERT INTO receipts (requestId, slot) VALUES (?, ?)')

function claim(row: Booking) {
  const insert = bookings.insert(row, 'slot')
  return db.prepare(insert.sql).run(...insert.params).changes === 1
}

function bookOnce(row: Booking, requestId: string): Reply {
  const query = receipts.select({ requestId }, 1)
  const previous = db.prepare(query.sql).get(...query.params)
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
  const confirmation = Number(issue.run(requestId, row.slot).lastInsertRowid)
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
