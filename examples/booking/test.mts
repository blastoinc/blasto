import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { setTimeout } from 'node:timers/promises'
import { table } from '../../tools/sql-builder/index.mts'
import { changes, migrate } from './migrate.mts'
import { openPool } from './pool.mts'
import { assertBookingSchema } from './schema.mts'
import { openStudio } from './server.mts'

async function temporary(run: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-'))
  try {
    await run(join(dir, 'test.sqlite'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const selectedLabel = 'CASE WHEN instr("label", char(0)) THEN NULL ELSE "label" END AS "label"'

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
    assert.equal(query.sql, `SELECT "id", ${selectedLabel} FROM "order" WHERE "label" = ? LIMIT ?`)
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

test('a stored NUL cannot turn into a shorter label when selecting a page', () => {
  const pots = table('pots', { id: 'integer', label: 'text', note: 'text' })
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT NOT NULL, note TEXT NOT NULL) STRICT')
    db.exec("INSERT INTO pots VALUES (1, 'Cup' || char(0) || ' set', 'Tea'), (2, 'Cup', char(0)), (3, '', '茶')")
    const all = pots.select({}, 3, { orderBy: 'id' })
    const rows = db.prepare(all.sql).all(...all.params)
    assert.equal(rows.length, 3)
    assert.throws(() => pots.decode(rows[0]), /Invalid value for label/)
    assert.throws(() => pots.decode(rows[1]), /Invalid value for note/)
    assert.deepEqual(pots.decode(rows[2]), { id: 3, label: '', note: '茶' })
    const plain = pots.select({ id: 1 }, 1)
    assert.throws(() => pots.decode(db.prepare(plain.sql).get(...plain.params)), /Invalid value for label/)
  } finally {
    db.close()
  }
})

test('order by the stored text collation on both sides of a cursor', () => {
  const pots = table('pots', { id: 'integer', label: 'text' })
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT COLLATE NOCASE NOT NULL) STRICT')
    db.exec("INSERT INTO pots VALUES (1, 'Bag'), (2, 'apple'), (3, 'APPLE'), (4, 'cup')")
    const order = { orderBy: 'label', thenBy: 'id' } as const
    const first = pots.select({}, 2, order)
    const rows = db.prepare(first.sql).all(...first.params).map(pots.decode)
    assert.deepEqual(rows.map(row => row.id), [2, 3])
    const last = rows[1]
    const next = pots.select({}, 2, { ...order, after: [last.label, last.id] })
    assert.deepEqual(db.prepare(next.sql).all(...next.params).map(pots.decode).map(row => row.id), [1, 4])
  } finally {
    db.close()
  }
})

test('an exact lookup uses the binary key even when ordinary filters fold case', () => {
  const orders = table('order', { id: 'integer', label: 'text' })
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE "order" (id INTEGER PRIMARY KEY, label TEXT COLLATE NOCASE NOT NULL) STRICT')
    db.exec('CREATE UNIQUE INDEX exact ON "order"(label COLLATE BINARY)')
    const find = orders.prepareExactLookup(db, 'label')
    assert.equal(find('Maya'), undefined)
    const labels = ['Maya', 'maya', "Maya's kiln ?", 'Maya ', '', '🍵'.repeat(2048)]
    for (const [id, label] of labels.entries()) {
      const insert = orders.insert({ id, label })
      db.prepare(insert.sql).run(...insert.params)
    }
    const ordinary = orders.select({ label: 'MAYA' }, 5, { orderBy: 'id' })
    assert.deepEqual(db.prepare(ordinary.sql).all(...ordinary.params).map(row => row.id), [0, 1])
    assert.equal(find('MAYA'), undefined)
    for (const [id, label] of labels.entries()) {
      const row = find(label)
      const foundId: number | undefined = row?.id
      assert.equal(foundId, id)
      assert.deepEqual(row, { id, label })
    }
    // @ts-expect-error Only text columns can be looked up by exact spelling.
    assert.throws(() => orders.prepareExactLookup(db, 'id'), /text column/)
    // @ts-expect-error The column must be in the schema.
    assert.throws(() => orders.prepareExactLookup(db, 'missing'), /Unknown column/)
    // @ts-expect-error A number must not be converted to text.
    assert.throws(() => find(0), /value for label/)
    for (const text of ['A\0B', '\ud800', 'a'.repeat(4097)]) {
      assert.throws(() => find(text), /value for label/)
    }
  } finally {
    db.close()
  }
})

test('an exact lookup rejects duplicate matches and validates the entire row', () => {
  const pots = table('pots', { id: 'integer', code: 'text', label: 'text' })
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE pots (id INTEGER PRIMARY KEY, code TEXT COLLATE RTRIM NOT NULL, label TEXT NOT NULL) STRICT')
    db.exec("INSERT INTO pots VALUES (1, 'A', 'Cup'), (2, 'A ', 'Vase')")
    db.prepare("INSERT INTO pots VALUES (3, 'B', ?)").run('x'.repeat(4097))
    const find = pots.prepareExactLookup(db, 'code')
    assert.equal(find('A')?.label, 'Cup')
    assert.equal(find('A ')?.label, 'Vase')
    assert.throws(() => find('B'), /value for label/)
    db.exec("INSERT INTO pots VALUES (4, 'A', 'Bowl')")
    assert.throws(() => find('A'), /multiple rows/)
    assert.equal(find('A ')?.id, 2)
    // An older driver can turn this label into an apparently valid 'Cup'.
    db.exec("INSERT INTO pots VALUES (5, 'C', 'Cup' || char(0) || 'board')")
    assert.throws(() => find('C'), /value for label/)
  } finally {
    db.close()
  }
})

test('the SQLite schema check accepts different column order and rejects incompatible empty tables', () => {
  const pots = table('pots', { id: 'integer', label: 'text' })
  const db = new DatabaseSync(':memory:')
  try {
    assert.throws(() => pots.assertSchema(db), /STRICT table named pots/)
    db.exec('CREATE TABLE pots (label TEXT NOT NULL, id INTEGER PRIMARY KEY) STRICT')
    pots.assertSchema(db)
    db.exec('CREATE TEMP TABLE pots (label TEXT NOT NULL, id INTEGER PRIMARY KEY) STRICT')
    assert.throws(() => pots.assertSchema(db), /STRICT table named pots/)
    db.exec('DROP TABLE temp.pots')
    pots.assertSchema(db)
    db.exec('DROP TABLE pots')
    for (const [definition, message] of [
      ['(id INTEGER PRIMARY KEY, label TEXT NOT NULL)', /STRICT table named pots/],
      ['(id INTEGER PRIMARY KEY, label INTEGER NOT NULL) STRICT', /pots.label/],
      ['(id INTEGER PRIMARY KEY, label TEXT) STRICT', /pots.label/],
      ['(id INTEGER PRIMARY KEY, Label TEXT NOT NULL) STRICT', /pots.label/],
      ['(id INTEGER PRIMARY KEY, label TEXT AS (id) STORED NOT NULL) STRICT', /pots.label/],
      ['(id INTEGER PRIMARY KEY, label TEXT NOT NULL, extra TEXT) STRICT', /Unexpected columns/],
    ] as const) {
      db.exec('CREATE TABLE pots ' + definition)
      assert.throws(() => pots.assertSchema(db), message)
      db.exec('DROP TABLE pots')
    }
  } finally {
    db.close()
  }
})

test('ordered pages filter before sorting and bind limits and offsets', () => {
  const pots = table('pots', { id: 'integer', label: 'text' })
  const db = new DatabaseSync(':memory:')
  const label = "Maya's cup"
  try {
    // Store rows out of order. There is no index on the ID to sort them for us.
    db.exec('CREATE TABLE pots (id INTEGER, label TEXT) STRICT')
    for (const id of [3, 5, 1, 2, 4]) {
      const insert = pots.insert({ id, label: id === 2 ? 'Bowl' : label })
      db.prepare(insert.sql).run(...insert.params)
    }
    const ids = (query: ReturnType<typeof pots.select>) =>
      db.prepare(query.sql).all(...query.params).map(pots.decode).map(row => row.id)
    const first = pots.select({ label }, 2, { orderBy: 'id' })
    const second = pots.select({ label }, 2, { orderBy: 'id', offset: 2 })
    assert.deepEqual(ids(first), [1, 3])
    assert.deepEqual(ids(second), [4, 5])
    assert.deepEqual(second.params, [label, 2, 2])
    assert.equal(second.sql.includes(label), false)
    assert.deepEqual(ids(pots.select({}, 3, { orderBy: 'id', direction: 'desc', offset: 1 })), [4, 3, 2])
    assert.deepEqual(ids(pots.select({}, 1, { orderBy: 'label', direction: 'asc' })), [2])
    assert.deepEqual(ids(pots.select({}, 1, { orderBy: 'id', offset: 5 })), [])
    assert.deepEqual(ids(pots.select({}, 1, { orderBy: 'id', offset: 0 })), [1])
  } finally {
    db.close()
  }
  // @ts-expect-error A sort key must be in this schema.
  assert.throws(() => pots.select({}, 1, { orderBy: 'missing' }), /column/)
  // @ts-expect-error Directions are a closed set.
  assert.throws(() => pots.select({}, 1, { orderBy: 'id', direction: 'sideways' }), /direction/)
  // @ts-expect-error A page offset needs an explicit sort key.
  assert.throws(() => pots.select({}, 1, { offset: 2 }))
  for (const offset of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => pots.select({}, 2, { orderBy: 'id', offset }), /offset/)
  }
})

test('oneOf keeps only the chosen pots before paging', () => {
  const pots = table('pots', { id: 'integer', label: 'text' })
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT COLLATE NOCASE NOT NULL) STRICT')
    const vase = "Maya's vase ?"
    for (const [i, label] of ['Cup', 'cup', 'Bowl', 'Cup', 'Cup', vase, 'Plate'].entries()) {
      const insert = pots.insert({ id: i + 1, label })
      db.prepare(insert.sql).run(...insert.params)
    }
    const ids = (query: ReturnType<typeof pots.select>) =>
      db.prepare(query.sql).all(...query.params).map(pots.decode).map(row => row.id)
    const oneOf = { column: 'id', values: [5, 3, 2, 5] } as const
    const cups = pots.select({ label: 'Cup' }, 10, { orderBy: 'id', oneOf })
    assert.deepEqual(ids(cups), [2, 5])
    assert.deepEqual(cups.params, ['Cup', 5, 3, 2, 5, 10, 0])
    assert.deepEqual(ids(pots.select({}, 1, { orderBy: 'id', direction: 'desc', oneOf, offset: 1 })), [3])
    assert.deepEqual(ids(pots.select({}, 5, { orderBy: 'id', oneOf: { column: 'id', values: [] } })), [])

    const next = pots.select({}, 10, {
      orderBy: 'label', thenBy: 'id', thenDirection: 'desc', after: ['Cup', 5],
      range: { column: 'id', min: 2, max: 7 },
      oneOf: { column: 'label', values: ['CUP', vase] },
    })
    assert.deepEqual(ids(next), [4, 2, 6])
    assert.deepEqual(next.params, [2, 7, 'CUP', vase, 'Cup', 'Cup', 5, 10])
    assert.equal(next.sql.includes(vase), false)
    const values = Array.from({ length: 100 }, (_, i) => i + 1)
    const all = pots.select({}, 10, { orderBy: 'id', oneOf: { column: 'id', values } })
    values.fill(0)
    assert.deepEqual(ids(all), [1, 2, 3, 4, 5, 6, 7])
  } finally {
    db.close()
  }
})

test('oneOf checks the column and every choice', () => {
  const pots = table('pots', { id: 'integer', label: 'text' })
  // @ts-expect-error Even an empty list needs a declared column.
  assert.throws(() => pots.select({}, 1, { orderBy: 'id', oneOf: { column: 'price', values: [] } }), /column/)
  // @ts-expect-error An integer column needs numbers throughout.
  assert.throws(() => pots.select({}, 1, { orderBy: 'id', oneOf: { column: 'id', values: [1, '2'] } }), /value/)
  // @ts-expect-error A text column needs strings.
  assert.throws(() => pots.select({}, 1, { orderBy: 'id', oneOf: { column: 'label', values: [2] } }), /value/)
  // @ts-expect-error A single string is not a list.
  assert.throws(() => pots.select({}, 1, { orderBy: 'id', oneOf: { column: 'label', values: 'Cup' } }), /array/)
  const byId = (values: number[]) => pots.select({}, 5, { orderBy: 'id', oneOf: { column: 'id', values } })
  assert.throws(() => byId(Array(101).fill(1)), /100/)
  assert.throws(() => byId(new Array(2)), TypeError)
  for (const value of [1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => byId([1, value]), /value/)
  }
  for (const value of ['a\0b', '\ud800', 'a'.repeat(4097)]) {
    const oneOf = { column: 'label', values: ['Cup', value] } as const
    assert.throws(() => pots.select({}, 1, { orderBy: 'id', oneOf }), /value/)
  }
})

test('a range includes both ends before filtering a page by cursor or offset', () => {
  const pots = table('pots', { id: 'integer', label: 'text', shelf: 'integer' })
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT COLLATE NOCASE, shelf INTEGER) STRICT')
    for (const [i, label] of ['Cup', 'Cup', 'Bowl', 'cup', 'Cup', "Maya's vase", 'Vase'].entries()) {
      const insert = pots.insert({ id: i + 1, label, shelf: i === 4 ? 2 : 1 })
      db.prepare(insert.sql).run(...insert.params)
    }
    const ids = (query: ReturnType<typeof pots.select>) =>
      db.prepare(query.sql).all(...query.params).map(pots.decode).map(row => row.id)
    const range = { column: 'id', min: 2, max: 4 } as const
    const cups = pots.select({ label: 'Cup' }, 5, { orderBy: 'id', range })
    assert.deepEqual(ids(cups), [2, 4])
    assert.deepEqual(cups.params, ['Cup', 2, 4, 5, 0])
    assert.deepEqual(ids(pots.select({}, 2, { orderBy: 'id', direction: 'desc', range, offset: 1 })), [3, 2])
    assert.deepEqual(ids(pots.select({}, 2, { orderBy: 'id', range, after: 3 })), [4])
    assert.deepEqual(ids(pots.select({}, 5, { orderBy: 'id', range: { ...range, min: 4 } })), [4])
    assert.deepEqual(ids(pots.select({}, 5, { orderBy: 'id', range: { ...range, min: 5 } })), [])

    const last = "Maya's vase"
    const next = pots.select({ shelf: 1 }, 10, {
      orderBy: 'label', thenBy: 'id', thenDirection: 'desc', after: ['Cup', 4],
      range: { column: 'label', min: 'CUP', max: last },
    })
    assert.deepEqual(ids(next), [2, 1, 6])
    assert.deepEqual(next.params, [1, 'CUP', last, 'Cup', 'Cup', 4, 10])
    assert.equal(next.sql.includes(last), false)
  } finally {
    db.close()
  }
})

test('a range requires a declared column and two matching bounds', () => {
  const pots = table('pots', { id: 'integer', label: 'text' })
  // @ts-expect-error The range column must belong to the table.
  assert.throws(() => pots.select({}, 1, { orderBy: 'id', range: { column: 'price', min: 0, max: 5 } }), /column/)
  // @ts-expect-error An integer column requires a numeric lower bound.
  assert.throws(() => pots.select({}, 1, { orderBy: 'label', range: { column: 'id', min: '1', max: 5 } }), /value/)
  // @ts-expect-error A text column requires a text upper bound.
  assert.throws(() => pots.select({}, 1, { orderBy: 'id', range: { column: 'label', min: '', max: 5 } }), /value/)
  // @ts-expect-error Both ends are required.
  assert.throws(() => pots.select({}, 1, { orderBy: 'id', range: { column: 'id', min: 1 } }), /value/)
  for (const min of [NaN, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => pots.select({}, 1, { orderBy: 'id', range: { column: 'id', min, max: 5 } }), /value/)
  }
  for (const max of ['a\0b', '\ud800', 'a'.repeat(4097)]) {
    assert.throws(() => pots.select({}, 1, { orderBy: 'id', range: { column: 'label', min: '', max } }), /value/)
  }
})

test('resume after the last cup even when earlier rows change', () => {
  const pots = table('pots', { id: 'integer', label: 'text' })
  const db = new DatabaseSync(':memory:')
  try {
    db.exec("CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT NOT NULL) STRICT")
    db.exec("INSERT INTO pots VALUES (1,'Cup'), (3,'Cup'), (4,'Cup'), (5,'Cup'), (6,'Bowl')")
    const ids = (query: ReturnType<typeof pots.select>) =>
      db.prepare(query.sql).all(...query.params).map(pots.decode).map(row => row.id)
    const filter = { label: 'Cup' }
    const first = ids(pots.select(filter, 2, { orderBy: 'id' }))
    assert.deepEqual(first, [1, 3])
    const next = pots.select(filter, 2, { orderBy: 'id', after: first[1] })
    assert.equal(next.sql, `SELECT "id", ${selectedLabel} FROM "pots" WHERE "label" = ? AND "id" > ? ORDER BY "pots"."id" ASC LIMIT ?`)
    assert.deepEqual(next.params, ['Cup', 3, 2])
    db.exec("INSERT INTO pots VALUES (2,'Cup')")
    assert.deepEqual(ids(pots.select(filter, 2, { orderBy: 'id', offset: 2 })), [3, 4])
    assert.deepEqual(ids(next), [4, 5])
    db.exec('DELETE FROM pots WHERE id IN (1, 3)')
    assert.deepEqual(ids(next), [4, 5])
    assert.deepEqual(ids(pots.select(filter, 2, { orderBy: 'id', after: 5 })), [])
    assert.deepEqual(ids(pots.select({}, 2, { orderBy: 'id', after: 0 })), [2, 4])
    assert.deepEqual(ids(pots.select({}, 2, { orderBy: 'id', direction: 'desc', after: 5 })), [4, 2])
  } finally {
    db.close()
  }
})

test('a cursor takes the type of its sort column and binds text unchanged', () => {
  const pots = table('pots', { id: 'integer', label: 'text' })
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT UNIQUE NOT NULL) STRICT')
    const label = "Maya's cup"
    for (const [id, name] of ['', 'Bowl', label, 'Vase'].entries()) {
      const insert = pots.insert({ id, label: name })
      db.prepare(insert.sql).run(...insert.params)
    }
    const next = pots.select({}, 3, { orderBy: 'label', direction: 'desc', after: label })
    assert.equal(next.sql, `SELECT "id", ${selectedLabel} FROM "pots" WHERE "label" < ? ORDER BY "pots"."label" DESC LIMIT ?`)
    assert.deepEqual(next.params, [label, 3])
    assert.deepEqual(db.prepare(next.sql).all(...next.params).map(pots.decode).map(row => row.label), ['Bowl', ''])
    const start = pots.select({}, 1, { orderBy: 'label', after: '' })
    assert.equal(pots.decode(db.prepare(start.sql).get(...start.params)).label, 'Bowl')
  } finally {
    db.close()
  }
  // @ts-expect-error A cursor needs a sort key.
  assert.throws(() => pots.select({}, 2, { after: 3 }), /column/)
  // @ts-expect-error A cursor and an offset cannot be combined.
  assert.throws(() => pots.select({}, 2, { orderBy: 'id', after: 3, offset: 0 }), /offset/)
  // @ts-expect-error The ID column requires a number.
  assert.throws(() => pots.select({}, 2, { orderBy: 'id', after: '3' }), /value for id/)
  // @ts-expect-error The label column requires text.
  assert.throws(() => pots.select({}, 2, { orderBy: 'label', after: 3 }), /value for label/)
  for (const after of [0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => pots.select({}, 2, { orderBy: 'id', after }), /value for id/)
  }
  for (const after of ['a\0b', '\ud800', 'x'.repeat(4097)]) {
    assert.throws(() => pots.select({}, 2, { orderBy: 'label', after }), /value for label/)
  }
})

test('a second sort column keeps all cups when a page ends in a tie', () => {
  const pots = table('pots', { id: 'integer', label: 'text', shelf: 'integer' })
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT COLLATE NOCASE NOT NULL, shelf INTEGER NOT NULL) STRICT')
    db.exec("INSERT INTO pots VALUES (3,'Cup',1), (4,'Vase',1), (2,'cup',1), (1,'Cup',1), (5,'Cup',2)")
    const read = (query: ReturnType<typeof pots.select>) =>
      db.prepare(query.sql).all(...query.params).map(pots.decode)
    const shelf = { shelf: 1 }
    const order = { orderBy: 'label', thenBy: 'id' } as const
    const first = read(pots.select(shelf, 2, order))
    assert.deepEqual(first.map(row => row.id), [1, 2])
    const last = first[1]
    const next = pots.select(shelf, 2, { ...order, after: [last.label, last.id] })
    assert.equal(next.sql, `SELECT "id", ${selectedLabel}, "shelf" FROM "pots" WHERE "shelf" = ? AND ("label", "id") > (?, ?) ORDER BY "pots"."label" ASC, "pots"."id" ASC LIMIT ?`)
    assert.deepEqual(next.params, [1, 'cup', 2, 2])
    assert.deepEqual(read(next).map(row => row.id), [3, 4])
    assert.deepEqual(read(pots.select(shelf, 2, { ...order, offset: 2 })), read(next))
    const reverse = { ...order, direction: 'desc' } as const
    assert.deepEqual(read(pots.select(shelf, 2, reverse)).map(row => row.id), [4, 3])
    assert.deepEqual(read(pots.select(shelf, 2, { ...reverse, after: ['Cup', 3] })).map(row => row.id), [2, 1])
    db.exec("DELETE FROM pots WHERE id = 2; INSERT INTO pots VALUES (0,'Bowl',1)")
    assert.deepEqual(read(next).map(row => row.id), [3, 4])
    assert.deepEqual(read(pots.select(shelf, 2, { ...order, after: ['Vase', 4] })), [])
  } finally {
    db.close()
  }
})

test('a second direction reverses ties while keeping the shelf filter on both pages', () => {
  const pots = table('pots', { id: 'integer', label: 'text', shelf: 'integer' })
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT COLLATE NOCASE NOT NULL, shelf INTEGER NOT NULL) STRICT')
    db.exec("INSERT INTO pots VALUES (3,'Cup',1), (4,'Vase',1), (2,'cup',1), (1,'Cup',1), (0,'Cup',2), (5,'Cup',2)")
    const ids = (query: ReturnType<typeof pots.select>) =>
      db.prepare(query.sql).all(...query.params).map(pots.decode).map(row => row.id)
    const shelf = { shelf: 1 }
    const order = { orderBy: 'label', thenBy: 'id', thenDirection: 'desc' } as const
    assert.deepEqual(ids(pots.select(shelf, 2, order)), [3, 2])
    const next = pots.select(shelf, 2, { ...order, after: ['cup', 2] })
    assert.deepEqual(next.params, [1, 'cup', 'cup', 2, 2])
    assert.deepEqual(ids(next), [1, 4])
    assert.deepEqual(ids(pots.select(shelf, 2, { ...order, offset: 2 })), [1, 4])
    assert.deepEqual(ids(pots.select(shelf, 2, { ...order, after: ['Vase', 4] })), [])
    const reverse = { ...order, direction: 'desc', thenDirection: 'asc' } as const
    assert.deepEqual(ids(pots.select(shelf, 2, reverse)), [4, 1])
    assert.deepEqual(ids(pots.select(shelf, 2, { ...reverse, after: ['Cup', 1] })), [2, 3])
    db.exec("DELETE FROM pots WHERE id = 2; INSERT INTO pots VALUES (6,'Cup',1)")
    assert.deepEqual(ids(next), [1, 4])
  } finally {
    db.close()
  }
})

test('a two-column cursor checks both names and values in order', () => {
  const pots = table('pots', { id: 'integer', label: 'text' })
  const order = { orderBy: 'label', thenBy: 'id' } as const
  const text = "Maya's cup"
  const query = pots.select({}, 2, { orderBy: 'id', thenBy: 'label', after: [0, text] })
  assert.deepEqual(query.params, [0, text, 2])
  assert.equal(query.sql.includes(text), false)
  const mixed = pots.select({}, 2, { ...order, thenDirection: 'desc', after: [text, 1] })
  assert.deepEqual(mixed.params, [text, text, 1, 2])
  assert.equal(mixed.sql.includes(text), false)
  // @ts-expect-error A second direction requires a second column.
  assert.throws(() => pots.select({}, 2, { orderBy: 'id', thenDirection: 'desc' }), /thenBy/)
  // @ts-expect-error Only asc and desc are accepted.
  assert.throws(() => pots.select({}, 2, { ...order, thenDirection: 'sideways' }), /direction/)
  // @ts-expect-error Null is not a direction.
  assert.throws(() => pots.select({}, 2, { ...order, thenDirection: null }), /direction/)
  // @ts-expect-error Only declared columns can break a tie.
  assert.throws(() => pots.select({}, 2, { orderBy: 'label', thenBy: 'other' }), /column/)
  // @ts-expect-error Repeating the first key cannot break a tie.
  assert.throws(() => pots.select({}, 2, { orderBy: 'label', thenBy: 'label' }), /different/)
  // @ts-expect-error Both positions must be present.
  assert.throws(() => pots.select({}, 2, { ...order, after: 'Cup' }), /two values/)
  // @ts-expect-error Only two values are allowed.
  assert.throws(() => pots.select({}, 2, { ...order, after: ['Cup', 1, 2] }), /two values/)
  // @ts-expect-error The first value must be text.
  assert.throws(() => pots.select({}, 2, { ...order, after: [1, 2] }), /value for label/)
  // @ts-expect-error The second value must be a number.
  assert.throws(() => pots.select({}, 2, { ...order, after: ['Cup', '2'] }), /value for id/)
  // @ts-expect-error A cursor replaces the offset.
  assert.throws(() => pots.select({}, 2, { ...order, after: ['Cup', 2], offset: 0 }), /offset/)
  assert.throws(() => pots.select({}, 2, { ...order, after: ['Cup', NaN] }), /value for id/)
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
    assert.equal(check.prepare('SELECT count(*) AS n FROM versions').get()?.n, changes.length)
    assert.equal(check.prepare('SELECT count(*) AS n FROM receipts').get()?.n, 0)
    assert.equal(check.prepare("SELECT name FROM sqlite_master WHERE name = 'extra'").get(), undefined)
  } finally {
    check.close()
  }
}))

test('startup checks actual columns even when the migration history matches', () => temporary(async path => {
  migrate(path)
  const db = new DatabaseSync(path)
  try {
    db.exec("INSERT INTO bookings (slot, guest, people, blocks) VALUES (1, 'Maya', 2, 4)")
    db.exec('ALTER TABLE bookings RENAME COLUMN guest TO visitor')
    await assert.rejects(openPool(path), /bookings\.guest/)
    assert.equal(db.prepare('SELECT visitor FROM bookings').get()?.visitor, 'Maya')
    db.exec('ALTER TABLE bookings RENAME COLUMN visitor TO guest')
    migrate(path)
    assert.equal(db.prepare('SELECT guest FROM bookings').get()?.guest, 'Maya')
  } finally {
    db.close()
  }
}))

test('a column mismatch rolls back new steps, their versions and changes to rows', () => temporary(async path => {
  migrate(path)
  const db = new DatabaseSync(path)
  try {
    db.exec("INSERT INTO bookings (slot, guest, people, blocks) VALUES (1, 'Maya', 2, 4)")
    const pending = [...changes, 'DELETE FROM bookings', 'ALTER TABLE receipts RENAME COLUMN requestId TO key']
    assert.throws(() => migrate(path, pending), /receipts\.requestId/)
    assert.equal(db.prepare('SELECT count(*) AS n FROM versions').get()?.n, changes.length)
    assert.equal(db.prepare('SELECT guest FROM bookings').get()?.guest, 'Maya')
    db.prepare('SELECT requestId FROM receipts')
    migrate(path)
  } finally {
    db.close()
  }
}))

test('startup checks saved bookings even with unchanged migrations', () => temporary(async path => {
  migrate(path)
  const db = new DatabaseSync(path)
  try {
    db.exec("INSERT INTO bookings (slot, guest, people, blocks) VALUES (1, 'Maya', 2, 4)")
    db.exec("INSERT INTO receipts (requestId, slot) VALUES ('first', 1)")
    for (const change of [
      'people = 3, blocks = 6',
      'blocks = 3',
      "guest = 'Sam'",
      "guest = 'Maya' || char(0) || 'x'",
      "createdAt = 'today' || char(0) || 'x'",
    ]) {
      db.exec('UPDATE bookings SET ' + change)
      assert.throws(() => migrate(path), /saved booking/, change)
      db.exec("UPDATE bookings SET guest = 'Maya', people = 2, blocks = 4, createdAt = ''")
    }
    migrate(path)
    assert.equal(db.prepare("SELECT confirmation FROM receipts WHERE requestId = 'first'").get()?.confirmation, 1)
  } finally {
    db.close()
  }
}))

test('an invalid group rolls back the pending steps and preserves the original receipt', () => temporary(async path => {
  migrate(path)
  const db = new DatabaseSync(path)
  try {
    db.exec("INSERT INTO bookings (slot, guest, people, blocks) VALUES (1, 'Maya', 2, 4)")
    db.exec("INSERT INTO receipts (requestId, slot) VALUES ('first', 1)")
    const steps = [...changes, "UPDATE receipts SET requestId = 'changed'", 'UPDATE bookings SET people = 3, blocks = 6']
    assert.throws(() => migrate(path, steps), /saved booking/)
    assert.equal(db.prepare('SELECT count(*) AS n FROM versions').get()?.n, changes.length)
    assert.equal(db.prepare('SELECT people FROM bookings').get()?.people, 2)
    assert.equal(db.prepare("SELECT confirmation FROM receipts WHERE requestId = 'first'").get()?.confirmation, 1)
  } finally {
    db.close()
  }
}))

test('a receipt needs a saved booking before the pool opens', () => temporary(async path => {
  migrate(path)
  // Simulate data copied by an external tool into this temporary database.
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: false })
  try {
    db.exec("INSERT INTO receipts (requestId, slot) VALUES ('first', 1)")
    await assert.rejects(async () => {
      const pool = await openPool(path)
      await pool.close()
    }, /receipt.*booking/)
    assert.equal(db.prepare('SELECT count(*) AS n FROM receipts').get()?.n, 1)
    db.exec("INSERT INTO bookings (slot, guest, people, blocks) VALUES (1, 'Maya', 2, 4)")
    migrate(path)
  } finally {
    db.close()
  }
}))

test('an unchanged history cannot hide a missing slot key at startup', () => temporary(async path => {
  migrate(path)
  const db = new DatabaseSync(path)
  try {
    db.exec('ALTER TABLE bookings RENAME TO original')
    db.exec(changes[0].replace('PRIMARY KEY', 'NOT NULL'))
    db.exec(changes[1])
    await assert.rejects(openPool(path), /bookings\.slot as the sole primary key/)
    db.exec('DROP TABLE bookings')
    db.exec('ALTER TABLE original RENAME TO bookings')
    migrate(path)
  } finally {
    db.close()
  }
}))

test('receipt numbers, separate unique keys and the slot reference are required', () => {
  const db = new DatabaseSync(':memory:')
  const receipt = changes[2]
  try {
    db.exec(changes[0])
    db.exec(changes[1])
    for (const [sql, message] of [
      [receipt.replace('PRIMARY KEY', 'NOT NULL'), /receipts\.confirmation as the sole primary key/],
      [receipt.replace('PRIMARY KEY', 'PRIMARY KEY DESC'), /SQLite rowid/],
      [receipt + ', WITHOUT ROWID', /SQLite rowid/],
      [receipt.replace('TEXT NOT NULL UNIQUE', 'TEXT NOT NULL COLLATE NOCASE UNIQUE'), /receipts\.requestId/],
      [receipt.replace('INTEGER NOT NULL UNIQUE', 'INTEGER NOT NULL'), /unique key on receipts\.slot/],
      [receipt.replace(' REFERENCES bookings(slot)', ''), /reference bookings\.slot/],
      [receipt.replace('bookings(slot)', 'bookings(people)'), /reference bookings\.slot/],
    ] as const) {
      db.exec(sql)
      assert.throws(() => assertBookingSchema(db), message)
      db.exec('DROP TABLE receipts')
    }
    db.exec(receipt.replace('TEXT NOT NULL UNIQUE', 'TEXT NOT NULL').replace('bookings(slot)', 'bookings'))
    db.exec('CREATE UNIQUE INDEX pair ON receipts(requestId, slot)')
    db.exec('CREATE UNIQUE INDEX morning ON receipts(requestId) WHERE slot = 1')
    assert.throws(() => assertBookingSchema(db), /unique key on receipts\.requestId/)
    db.exec('CREATE UNIQUE INDEX requests ON receipts(requestId)')
    assertBookingSchema(db)
  } finally {
    db.close()
  }
})

test('a lost receipt key rolls back the batch and preserves the original confirmation', () => temporary(async path => {
  migrate(path)
  const db = new DatabaseSync(path)
  try {
    db.exec("INSERT INTO bookings (slot, guest, people, blocks) VALUES (1, 'Maya', 2, 4)")
    db.exec("INSERT INTO receipts (requestId, slot) VALUES ('first', 1)")
    const replacement = changes[2].replace('TEXT NOT NULL UNIQUE', 'TEXT NOT NULL')
    assert.throws(() => migrate(path, [...changes, 'DROP TABLE receipts', replacement]), /receipts\.requestId/)
    assert.equal(db.prepare('SELECT count(*) AS n FROM versions').get()?.n, changes.length)
    assert.equal(db.prepare("SELECT confirmation FROM receipts WHERE requestId = 'first'").get()?.confirmation, 1)
    migrate(path)
  } finally {
    db.close()
  }
}))

test('the booking pool lists the morning in time order', () => temporary(async path => {
  const pool = await openPool(path)
  try {
    for (const slot of [3, 1, 2]) {
      const row = { slot, guest: 'Maya', people: 1, blocks: 2, createdAt: '2026-01-03' }
      assert.deepEqual(await pool.run({ type: 'book', row }), { booked: true })
    }
    const reply = await pool.run({ type: 'list' })
    assert.ok('rows' in reply)
    assert.deepEqual(reply.rows.map(row => row.slot), [1, 2, 3])
  } finally {
    await pool.close()
  }
}))

test('both callers wait for active writes when the pool closes', () => temporary(async path => {
  const pool = await openPool(path)
  const lock = new DatabaseSync(path)
  const row = { slot: 1, guest: 'Maya', people: 1, blocks: 2, createdAt: '2026-01-03' }
  try {
    lock.exec('BEGIN IMMEDIATE')
    const first = pool.run({ type: 'book', row, requestId: 'morning' })
    const second = pool.run({ type: 'book', row: { ...row, slot: 2 }, requestId: 'noon' })
    const waiting = pool.run({ type: 'list' })
    const stopped = pool.close()
    const again = pool.close()
    assert.deepEqual(await waiting, { unavailable: true })
    assert.deepEqual(await pool.run({ type: 'list' }), { unavailable: true })
    lock.exec('ROLLBACK')
    await again
    assert.equal(lock.prepare('SELECT count(*) AS n FROM receipts').get()?.n, 2)
    await stopped
    for (const result of await Promise.all([first, second])) {
      assert.ok('receipt' in result && result.created)
    }
  } finally {
    lock.close()
    await pool.close()
  }

  const reopened = await openPool(path)
  try {
    const retry = await reopened.run({ type: 'book', row, requestId: 'morning' })
    assert.ok('receipt' in retry && !retry.created)
  } finally {
    await reopened.close()
  }
}))

test('a worker exiting without a reply during close settles its job', () => temporary(async path => {
  const worker = once(process, 'worker')
  const pool = await openPool(path)
  const [first] = await worker
  // Stop the first connection before it reads the next message.
  void first.terminate()
  const lost = pool.run({ type: 'list' })
  const other = pool.run({ type: 'list' })
  await pool.close()
  assert.deepEqual(await lost, { unavailable: true })
  assert.deepEqual(await other, { rows: [] })
}))

test('an unexpected exit stops the pool and releases queued jobs', () => temporary(async path => {
  const worker = once(process, 'worker')
  const pool = await openPool(path)
  const [first] = await worker
  const lock = new DatabaseSync(path)
  try {
    lock.exec('BEGIN IMMEDIATE')
    void first.terminate()
    const lost = pool.run({ type: 'list' })
    const active = pool.run({
      type: 'book', row: { slot: 1, guest: 'Maya', people: 1, blocks: 2, createdAt: '2026-01-03' },
    })
    const waiting = pool.run({ type: 'list' })
    assert.deepEqual(await lost, { unavailable: true })
    assert.deepEqual(await waiting, { unavailable: true })
    assert.deepEqual(await pool.run({ type: 'list' }), { unavailable: true })
    lock.exec('ROLLBACK')
    await pool.close()
    await active
  } finally {
    lock.close()
    await pool.close()
  }
}))

test('a worker exiting before ready rejects startup', () => temporary(async path => {
  process.once('worker', worker => { void worker.terminate() })
  await assert.rejects(openPool(path), /exited before ready/)
}))

test('repeated studio shutdown waits for the database workers', () => temporary(async path => {
  const worker = once(process, 'worker')
  const studio = await openStudio(path)
  const [first] = await worker
  const closing = studio.close()
  await studio.close()
  const thread = first.threadId
  await closing
  assert.equal(thread, -1)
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

function submit(url: string, key: string, body = sample) {
  return fetch(url + '/api/book', {
    method: 'POST', headers: { Origin: url, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(body),
  })
}

test('an exact retry recovers one receipt across workers, servers and restarts', () => temporary(async path => {
  const first = await openStudio(path)
  const second = await openStudio(path)
  const key = 'Saturday-1'
  let original
  try {
    for (const invalid of ['', 'a b', 'a,b', 'x'.repeat(65)]) {
      assert.equal((await submit(first.url, invalid)).status, 400)
    }
    const attempts = await Promise.all([submit(first.url, key), submit(second.url, key)])
    assert.deepEqual(attempts.map(r => r.status).sort(), [200, 201])
    original = await attempts[0].json()
    assert.equal(original.confirmation, 1)
    assert.equal(original.blocks, 4)
    assert.equal(typeof original.createdAt, 'string')
    assert.deepEqual(await attempts[1].json(), original)
    assert.equal((await submit(second.url, 'another-request')).status, 409)
  } finally {
    await Promise.all([first.close(), second.close()])
  }
  const app = await openStudio(path)
  try {
    for (const change of [{ slot: 3 }, { people: 1 }, { guest: 'Owen' }]) {
      assert.equal((await submit(app.url, key, { ...sample, ...change })).status, 409)
    }
    const again = await submit(app.url, key, { people: 2, guest: 'Maya', slot: 1 })
    assert.equal(again.status, 200)
    assert.deepEqual(await again.json(), original)
    const sessions = await (await fetch(app.url + '/api/sessions')).json()
    assert.deepEqual(sessions.map((s: { booking: unknown }) => s.booking), [
      { ...sample, blocks: 4, createdAt: original.createdAt }, null, null,
    ])
    const next = await submit(app.url, 'x'.repeat(64), { ...sample, slot: 3 })
    assert.equal(next.status, 201)
    assert.equal((await next.json()).confirmation, 2)
  } finally {
    await app.close()
  }
}))

test('receipt lookup follows the binary index even with a case-insensitive column', () => temporary(async path => {
  migrate(path)
  const db = new DatabaseSync(path)
  try {
    db.exec('DROP TABLE receipts')
    db.exec(changes[2].replace('TEXT NOT NULL UNIQUE', 'TEXT COLLATE NOCASE NOT NULL'))
    db.exec('CREATE UNIQUE INDEX requests ON receipts(requestId COLLATE BINARY)')
    db.exec('CREATE UNIQUE INDEX folded ON receipts(requestId)')
    assert.throws(() => migrate(path), /binary comparison for receipts\.requestId/)
    db.exec('DROP INDEX folded')
  } finally {
    db.close()
  }
  const app = await openStudio(path)
  try {
    for (const status of [201, 200]) {
      for (const [key, slot] of [['Maya', 1], ['maya', 2]] as const) {
        const response = await submit(app.url, key, { ...sample, slot })
        assert.equal(response.status, status)
        assert.equal((await response.json()).confirmation, slot)
      }
    }
  } finally {
    await app.close()
  }
}))

test('racing different times under one request ID saves only one table', () => temporary(async path => {
  const app = await openStudio(path)
  try {
    const attempts = await Promise.all([1, 2].map(slot => submit(app.url, 'shared', { ...sample, slot })))
    assert.deepEqual(attempts.map(r => r.status).sort(), [201, 409])
    const sessions = await (await fetch(app.url + '/api/sessions')).json()
    assert.equal(sessions.filter((s: { booking: unknown }) => s.booking).length, 1)
  } finally {
    await app.close()
  }
}))

test('a confirmation must survive an exact read before the table is reserved', () => temporary(async path => {
  const app = await openStudio(path)
  const db = new DatabaseSync(path)
  try {
    db.exec("INSERT INTO bookings (slot, guest, people, blocks) VALUES (1, 'Maya', 2, 4)")
    db.prepare('INSERT INTO receipts (confirmation, requestId, slot) VALUES (?, ?, ?)')
      .run(Number.MAX_SAFE_INTEGER - 1, 'first', 1)
    const last = { ...sample, slot: 2 }
    const created = await submit(app.url, 'last', last)
    assert.equal(created.status, 201)
    const receipt = await created.json()
    assert.equal(receipt.confirmation, Number.MAX_SAFE_INTEGER)

    const next = { ...sample, slot: 3 }
    const failed = await submit(app.url, 'next', next)
    assert.equal(failed.status, 503)
    assert.equal(await failed.text(), '')
    assert.equal(db.prepare('SELECT slot FROM bookings WHERE slot = 3').get(), undefined)
    assert.equal(db.prepare("SELECT slot FROM receipts WHERE requestId = 'next'").get(), undefined)
    const retry = await submit(app.url, 'last', last)
    assert.equal(retry.status, 200)
    assert.deepEqual(await retry.json(), receipt)
    assert.equal((await post(app.url, next)).status, 201)
  } finally {
    db.close()
    await app.close()
  }
}))

for (const keyed of [false, true]) {
  test('a new booking must still match after all writes, ' + (keyed ? 'with ID' : 'without ID'), () => temporary(async path => {
    const app = await openStudio(path)
    const db = new DatabaseSync(path)
    const reserve = () => keyed ? submit(app.url, 'again') : post(app.url, sample)
    try {
      const table = keyed ? 'receipts' : 'bookings'
      for (const change of [
        "UPDATE bookings SET guest = 'Owen'",
        'UPDATE bookings SET people = 1, blocks = 2',
        'UPDATE bookings SET blocks = 1',
        "UPDATE bookings SET createdAt = createdAt || char(0) || 'x'",
        ...(keyed ? [] : ['DELETE FROM bookings']),
      ]) {
        db.exec('CREATE TRIGGER changed AFTER INSERT ON ' + table + ' BEGIN ' + change + '; END')
        const result = await reserve()
        assert.equal(result.status, 503, change)
        assert.equal(await result.text(), '')
        assert.equal(db.prepare('SELECT count(*) AS n FROM bookings').get()?.n, 0)
        assert.equal(db.prepare('SELECT count(*) AS n FROM receipts').get()?.n, 0)
        db.exec('DROP TRIGGER changed')
      }
      const success = await reserve()
      assert.equal(success.status, 201)
      const retry = await reserve()
      assert.equal(retry.status, keyed ? 200 : 409)
      if (keyed) assert.deepEqual(await retry.json(), await success.json())

      // A failed claim must also undo any work done before the conflict.
      db.exec("CREATE TRIGGER changed BEFORE INSERT ON bookings BEGIN UPDATE bookings SET guest = 'Owen'; END")
      const conflict = await (keyed ? submit(app.url, 'other') : post(app.url, sample))
      assert.equal(conflict.status, 409)
      assert.equal(db.prepare('SELECT guest FROM bookings').get()?.guest, 'Maya')
    } finally {
      db.close()
      await app.close()
    }
  }))
}

test('a failed receipt write rolls back the claim and leaves the request reusable', () => temporary(async path => {
  const app = await openStudio(path)
  const db = new DatabaseSync(path)
  try {
    // Leave a second table in place so a receipt can point to the wrong booking.
    assert.equal((await post(app.url, { ...sample, slot: 2 })).status, 201)
    for (const trigger of [
      "BEFORE INSERT ON receipts BEGIN SELECT RAISE(ABORT, 'failed'); END",
      'BEFORE INSERT ON receipts BEGIN SELECT RAISE(IGNORE); END',
      'AFTER INSERT ON receipts BEGIN UPDATE receipts SET slot = 2 WHERE slot = 1; END',
    ]) {
      db.exec('CREATE TRIGGER fail ' + trigger)
      assert.equal((await submit(app.url, 'again')).status, 503)
      assert.equal(db.prepare('SELECT slot FROM bookings WHERE slot = 1').get(), undefined)
      assert.equal(db.prepare('SELECT count(*) AS n FROM receipts').get()?.n, 0)
      db.exec('DROP TRIGGER fail')
    }
    assert.equal((await submit(app.url, 'again')).status, 201)
    assert.equal((await post(app.url, sample)).status, 409)
  } finally {
    db.close()
    await app.close()
  }
}))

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
