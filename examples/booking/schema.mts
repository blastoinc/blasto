import type { DatabaseSync } from 'node:sqlite'
import { table } from '../../tools/sql-builder/index.mts'

export const bookings = table('bookings', {
  slot: 'integer', guest: 'text', people: 'integer', blocks: 'integer', createdAt: 'text',
})
export const receipts = table('receipts', { confirmation: 'integer', requestId: 'text', slot: 'integer' })

export function isRequestId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value)
}

export function assertBookingSchema(db: DatabaseSync) {
  bookings.assertSchema(db)
  receipts.assertSchema(db)

  const primary = db.prepare("SELECT name FROM pragma_table_xinfo(?, 'main') WHERE pk > 0")
  for (const [tableName, column] of [['bookings', 'slot'], ['receipts', 'confirmation']]) {
    const keys = primary.all(tableName)
    if (keys.length !== 1 || keys[0].name !== column) {
      throw new Error(`Expected ${tableName}.${column} as the sole primary key`)
    }
  }

  // The worker issues a receipt without a confirmation and reads lastInsertRowid.
  // WITHOUT ROWID and INTEGER PRIMARY KEY DESC both have a separate primary index.
  if (db.prepare("SELECT 1 FROM pragma_index_list('receipts', 'main') WHERE origin = 'pk'").get()) {
    throw new Error('Expected receipts.confirmation to be the SQLite rowid')
  }

  // Each key must identify one receipt on its own, across the entire table.
  const unique = db.prepare(`
    SELECT part.name, idx.partial, upper(part.coll) AS collation
    FROM pragma_index_list('receipts', 'main') AS idx
    JOIN pragma_index_xinfo(idx.name, 'main') AS part ON part.key = 1
    WHERE idx.[unique] = 1 GROUP BY idx.name HAVING count(*) = 1
  `).all()
  for (const column of ['requestId', 'slot']) {
    if (!unique.some(key => key.name === column && key.partial === 0)) {
      throw new Error(`Expected a separate unique key on receipts.${column}`)
    }
  }
  if (unique.some(key => key.name === 'requestId' && key.collation !== 'BINARY')) {
    throw new Error('Expected binary comparison for receipts.requestId')
  }

  // An omitted parent column refers to the sole primary key checked above.
  const link = db.prepare(`
    SELECT id FROM pragma_foreign_key_list('receipts', 'main') GROUP BY id
    HAVING count(*) = 1 AND lower([from]) = 'slot' AND lower([table]) = 'bookings'
      AND ([to] IS NULL OR lower([to]) = 'slot')
  `).get()
  if (!link) throw new Error('Expected receipts.slot to reference bookings.slot')
}
