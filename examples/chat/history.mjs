import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Blasto } from './kit/node.mjs'

const { review } = await Blasto.load()
const limit = 20

function check(author, text, previous) {
  // Keep malformed strings and control characters outside the Wasm boundary.
  for (const value of [author, text]) {
    if (typeof value !== 'string' || !value.isWellFormed() || /\p{Cc}/u.test(value) ||
        Buffer.byteLength(value) > 2048) return { error: 'Send one line of plain text.' }
  }
  return review(author, text.trim(), previous?.author ?? '', previous?.text ?? '')
}

function read(path) {
  const file = lstatSync(path, { throwIfNoEntry: false })
  if (!file) return []
  if (!file.isFile() || file.size > 24 * 1024) throw new Error('Invalid history file.')
  return decode(readFileSync(path, 'utf8'))
}

export function decode(json) {
  const notes = JSON.parse(json)
  const ids = new Set()
  if (!Array.isArray(notes) || notes.length > limit) throw new Error('Invalid history size.')
  return notes.map(({ id, time, author, text }, index) => {
    const result = check(author, text, notes[index - 1])
    if (result.error || result.text !== text || typeof id !== 'string' ||
        !/^[a-f0-9-]{36}$/.test(id) || ids.has(id) ||
        typeof time !== 'string' || new Date(time).toISOString() !== time) {
      throw new Error('Invalid saved note.')
    }
    ids.add(id)
    return { id, time, author, text }
  })
}

// One process owns the folder. Replace the snapshot before announcing a note.
function save(folder, path, notes) {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const work = mkdtempSync(join(folder, '.write-'))
  try {
    writeFileSync(join(work, 'notes'), JSON.stringify(notes), { mode: 0o600 })
    renameSync(join(work, 'notes'), path)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

// Review against the last committed note, including notes from other writers.
export function append(notes, { author, text } = {}) {
  const result = check(author, text, notes.at(-1))
  if (result.error) return { error: result.error }
  const note = { id: randomUUID(), time: new Date().toISOString(), author, text: result.text }
  return { note, notes: [...notes, note].slice(-limit) }
}

export function history(folder) {
  const path = folder && join(folder, 'notes.json')
  let notes = path ? read(path) : []
  return {
    read: () => notes,
    post(input) {
      const result = append(notes, input)
      if (result.error) return result
      if (path) save(folder, path, result.notes)
      notes = result.notes
      return result
    },
  }
}
