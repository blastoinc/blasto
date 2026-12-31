import { isAbsolute, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { rules } from './rules.mjs'

const windowMs = 10000

// Each dashboard gets its own database unless the operator supplies the
// same private directory to multiple processes on this machine.
export function limits(directory, clock) {
  if (directory !== undefined && !isAbsolute(directory)) {
    throw new Error('Use an absolute path to a private directory')
  }
  const path = directory ? join(directory, 'usage-limits.sqlite') : ':memory:'
  const now = clock ?? (directory ? Date.now : () => Math.floor(performance.now()))
  const db = new DatabaseSync(path, { timeout: 250 })
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS dashboard_reads (
      workspace TEXT NOT NULL,
      accepted INTEGER NOT NULL
    ) STRICT`)
    const expire = db.prepare('DELETE FROM dashboard_reads WHERE accepted <= ?')
    const stats = db.prepare(`SELECT count(*) AS reads, min(accepted) AS oldest, max(accepted) AS latest
      FROM dashboard_reads WHERE workspace = ?`)
    const add = db.prepare('INSERT INTO dashboard_reads VALUES (?, ?)')

    function retryAfter(workspace) {
      // Take the write lock before reading the clock or checking for room.
      db.exec('BEGIN IMMEDIATE')
      try {
        const time = now()
        if (!Number.isSafeInteger(time) || time < 0) throw new Error('Invalid time')
        expire.run(time - windowMs)
        const { reads, oldest, latest } = stats.get(workspace)
        if (latest > time) throw new Error('Clock moved backwards')
        const remaining = reads ? windowMs - (time - oldest) : 0
        const wait = rules.retrySeconds(reads, remaining)
        if (!wait) add.run(workspace, time)
        db.exec('COMMIT')
        return wait
      } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK')
        throw error
      }
    }
    return { retryAfter, close: () => db.close() }
  } catch (error) {
    db.close()
    throw error
  }
}
