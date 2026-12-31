import { lstatSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { append, decode } from './history.mjs'

// The whole room is at most 20 short notes. Store it as a single snapshot
// so a reader always sees the same order and the same history limit.
export function sharedHistory(directory) {
  if (!isAbsolute(directory) || !lstatSync(directory).isDirectory()) {
    throw new Error('Choose an existing private directory with an absolute path.')
  }
  const path = join(directory, 'studio.sqlite')
  const file = lstatSync(path, { throwIfNoEntry: false })
  if (file && !file.isFile()) throw new Error('Expected a regular room database.')
  const db = new DatabaseSync(path, { timeout: 250 })
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS studio (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      notes TEXT NOT NULL CHECK (length(CAST(notes AS BLOB)) <= 24576)
    ) STRICT`)
    const load = db.prepare('SELECT notes FROM studio WHERE id = 1')
    const save = db.prepare('INSERT OR REPLACE INTO studio (id, notes) VALUES (1, ?)')
    let cached, raw
    function read() {
      const json = load.get()?.notes ?? '[]'
      if (json !== raw) {
        cached = decode(json)
        raw = json
      }
      return cached
    }
    read()

    function post(input) {
      // Serialize the duplicate check with the write. Publish after commit.
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = append(read(), input)
        if (result.note) save.run(JSON.stringify(result.notes))
        db.exec('COMMIT')
        return result
      } catch (error) {
        if (db.isTransaction) db.exec('ROLLBACK')
        throw error
      }
    }
    return { read, post, close: () => db.close() }
  } catch (error) {
    db.close()
    throw error
  }
}
