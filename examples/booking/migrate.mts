import { createHash } from 'node:crypto'
import { constants, DatabaseSync } from 'node:sqlite'
import { bookings, receipts } from './schema.mts'

// Keep applied steps unchanged. Append new steps in order.
export const changes = [
  `CREATE TABLE bookings (
    slot INTEGER PRIMARY KEY CHECK (slot BETWEEN 1 AND 3),
    guest TEXT NOT NULL,
    people INTEGER NOT NULL CHECK (people BETWEEN 1 AND 6),
    blocks INTEGER NOT NULL CHECK (blocks BETWEEN 1 AND 12)
  ) STRICT`,
  "ALTER TABLE bookings ADD COLUMN createdAt TEXT NOT NULL DEFAULT ''",
  `CREATE TABLE receipts (
    confirmation INTEGER PRIMARY KEY,
    requestId TEXT NOT NULL UNIQUE,
    slot INTEGER NOT NULL UNIQUE REFERENCES bookings(slot)
  ) STRICT`,
] as const

export function migrate(path: string, steps: readonly string[] = changes) {
  const db = new DatabaseSync(path, { timeout: 2000 })
  try {
    db.exec('PRAGMA journal_mode = WAL')
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec('CREATE TABLE IF NOT EXISTS versions (id INTEGER PRIMARY KEY, digest TEXT NOT NULL) STRICT')
      const previous = db.prepare('SELECT id, digest FROM versions ORDER BY id LIMIT ?').all(steps.length + 1)
      const digests = steps.map(sql => createHash('sha256').update(sql).digest('hex'))
      if (previous.some((row, i) => row.id !== i + 1 || row.digest !== digests[i])) {
        throw new Error('An applied migration was changed or removed.')
      }
      const record = db.prepare('INSERT INTO versions (id, digest) VALUES (?, ?)')
      const forbidden = new Set<number>([
        constants.SQLITE_TRANSACTION, constants.SQLITE_SAVEPOINT,
        constants.SQLITE_ATTACH, constants.SQLITE_DETACH, constants.SQLITE_PRAGMA,
      ])
      for (let i = previous.length; i < steps.length; i++) {
        // Only the runner may end the transaction. Steps are trusted project SQL.
        db.setAuthorizer((code, name) => {
          // ALTER TABLE uses this read-only check for existing rows.
          if (code === constants.SQLITE_PRAGMA && name === 'quick_check') return constants.SQLITE_OK
          return forbidden.has(code) ? constants.SQLITE_DENY : constants.SQLITE_OK
        })
        try {
          db.exec(steps[i])
        } finally {
          db.setAuthorizer(null)
        }
        record.run(i + 1, digests[i])
      }
      // A shorter, unchanged prefix creates an old database for upgrade tests.
      // On every current startup, also check the tables when no step ran.
      const historical = steps.length < changes.length && steps.every((sql, i) => sql === changes[i])
      if (!historical) {
        bookings.assertSchema(db)
        receipts.assertSchema(db)
      }
      db.exec('COMMIT')
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK')
      throw error
    }
  } finally {
    db.close()
  }
}
