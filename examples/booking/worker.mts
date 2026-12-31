import { DatabaseSync } from 'node:sqlite'
import { parentPort, workerData } from 'node:worker_threads'
import { table } from '../../tools/sql-builder/index.mts'
import type { BlastoExports } from './kit/blasto.mjs'

const bookings = table('bookings', {
  slot: 'integer', guest: 'text', people: 'integer', blocks: 'integer', createdAt: 'text',
})

type Plan = BlastoExports['plan']
export type Request = Parameters<Plan>[0]
export type Booking = Request & Pick<ReturnType<Plan>, 'blocks'> & { createdAt: string }
export type Job = { type: 'list' } | { type: 'book', row: Booking }
export type Reply = { rows: Booking[] } | { booked: boolean } | { unavailable: true }

// Each worker owns exactly one connection for its lifetime.
const port = parentPort!
const db = new DatabaseSync(workerData, { timeout: 2000 })
const select = bookings.select({}, 3, { orderBy: 'slot' })
const list = db.prepare(select.sql)

function run(job: Job): Reply {
  if (job.type === 'list') return { rows: list.all(...select.params).map(bookings.decode) }
  // The primary key decides the winner, even across processes. A previous
  // availability check would race with a second insert.
  const insert = bookings.insert(job.row, 'slot')
  const result = db.prepare(insert.sql).run(...insert.params)
  return { booked: result.changes === 1 }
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
