# Bind SQLite values from TypeScript

Use a short schema to check column names and values before running a query.
This source preview works with the [pottery workshop](../../examples/booking/README.md).
Its database driver is Node's built-in SQLite module. The builder has no
runtime packages.

```ts
import { table } from './index.mts'

const pots = table('pots', { id: 'integer', label: 'text' })
const query = pots.select({ label: "Maya's vase" }, 5)
const rows = db.prepare(query.sql).all(...query.params).map(pots.decode)
```

Here `db` is an open SQLite database with a matching `pots` table. The
statement ends with `WHERE "label" = ? LIMIT ?`.
The apostrophe stays in the bound value. Use `pots.insert({ id: 1, label: 'Cup' })`
for a full row. Passing `'id'` as the second argument adds
`ON CONFLICT ("id") DO NOTHING` when the database has that unique key.

## Read the whole label

If an imported label contains a NUL character between `Cup` and ` set`,
some versions of Node can return just `Cup`. The builder checks the text
in SQLite before Node reads it. Both `select` and `prepareExactLookup`
use this check for every text column.

Try this with an empty SQLite database and the same `table` import.

```ts
db.exec("CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT NOT NULL) STRICT")
db.exec("INSERT INTO pots VALUES (1, 'Cup' || char(0) || ' set')")
const pots = table('pots', { id: 'integer', label: 'text' })
const query = pots.select({}, 1)
const row = db.prepare(query.sql).get(...query.params)
console.log(row?.label) // null
pots.decode(row) // throws TypeError: Invalid value for label
```

Keep `decode` on every row. It rejects the affected field, even when
the NUL comes first. An empty string is still valid. The stored value
stays unchanged. Filters, sorting and [page boundaries](#read-the-next-page)
use the original column and its comparison rules.

## Find a receipt by its exact spelling

A guest who booked with `maya` should get receipt 2 even if someone
else used `Maya` first. Try this with a fresh SQLite connection.

```ts
db.exec(`
  CREATE TABLE receipts (id INTEGER PRIMARY KEY, code TEXT COLLATE NOCASE NOT NULL) STRICT;
  CREATE UNIQUE INDEX byCode ON receipts(code COLLATE BINARY);
  INSERT INTO receipts VALUES (1, 'Maya'), (2, 'maya');
`)
const receipts = table('receipts', { id: 'integer', code: 'text' })
const find = receipts.prepareExactLookup(db, 'code')
console.log(find('maya')?.id) // 2
console.log(find('MAYA')) // undefined
```

Prepare the lookup once per connection, as in the [booking worker](../../examples/booking/worker.mts).
Each call checks and binds one text value. SQLite compares it with
`COLLATE BINARY`, so case and trailing spaces matter. Ordinary `select`
filters still use the column's own comparison rule.

Use a unique binary index for the key. The lookup returns a decoded row
or `undefined` for a missing key. It throws if two rows match, a field
fails validation or the lookup column is missing from the declared schema
or has an integer type. The lookup checks for embedded NUL characters in
SQLite because some Node versions truncate text there. Close the connection
after the last lookup.

## Find cups in a range

The workshop wants cups numbered 2 through 4. Number 3 is a bowl.
This query returns `[2, 4]` with both ends included. Start with an empty
SQLite database and the same `table` import as above.

```ts
db.exec('CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT NOT NULL) STRICT')
db.exec("INSERT INTO pots VALUES (1,'Cup'), (2,'Cup'), (3,'Bowl'), (4,'Cup'), (5,'Cup')")
const pots = table('pots', { id: 'integer', label: 'text' })
const query = pots.select({ label: 'Cup' }, 10, {
  orderBy: 'id',
  range: { column: 'id', min: 2, max: 4 },
})
const cups = db.prepare(query.sql).all(...query.params).map(pots.decode)
console.log(cups.map(cup => cup.id))
```

Choose one range column on an ordered page. It can differ from the sort
column. Use two safe integers for an integer column or two strings for a
text column. SQLite compares text using the column’s collation. Equal
bounds select matching values. Reversed bounds return no rows, even
when sorting in descending order.

The builder binds both values in `BETWEEN ? AND ?`. It combines the
range with the equality filters before applying a cursor, offset or limit.
Keep the same range and filters when requesting the next page.

## Pick cups from a list

A visitor picks pieces 5, 3 and 2 from the [same shelf](#find-cups-in-a-range).
Piece 3 is a bowl. Use the same `pots` and `db` to show the two cups
in number order. The result is `[2, 5]`.

```ts
const picked = pots.select({ label: 'Cup' }, 10, {
  orderBy: 'id',
  oneOf: { column: 'id', values: [5, 3, 2] },
})
const chosen = db.prepare(picked.sql).all(...picked.params).map(pots.decode)
console.log(chosen.map(cup => cup.id))
```

Pass up to 100 choices for one column. Use numbers for IDs or strings
for labels, such as `{ column: 'label', values: ['Cup', 'Bowl'] }`.
An empty list returns no rows. Repeating an ID does not repeat the row.
Leave out `oneOf` to skip this filter.

The builder binds each choice separately in an `IN` clause. SQLite
uses the column’s comparison rule for text. You can combine the list
with a range and equality filters. Keep all filters the same on each page.

## Read the next page

Show two cups at a time. Suppose the cups have IDs 1, 3, 4 and 5.
The first page shows 1 and 3. Pass the last ID to `after` to get 4 and 5,
even if someone adds cup 2 or removes cup 1 between reads.

```ts
const first = pots.select({ label: 'Cup' }, 2, { orderBy: 'id' })
const cups = db.prepare(first.sql).all(...first.params).map(pots.decode)
const last = cups.at(-1)
if (last) {
  const next = pots.select({ label: 'Cup' }, 2, { orderBy: 'id', after: last.id })
  const more = db.prepare(next.sql).all(...next.params).map(pots.decode)
  console.log(more.map(cup => cup.id)) // [4, 5]
}
```

Keep the filter, column and direction the same between pages. Stop when
a page is empty. By default, `after` selects larger values. For highest
to lowest, set `direction` to `'desc'` on both queries. Then `after` selects
smaller values. The cursor takes the column's type. SQLite compares text
using the column's collation.

Choose a unique, non-null column that stays fixed, like the slot number
in the [booking worker](../../examples/booking/worker.mts). A single value
skips all ties at the boundary. Each query sees the rows available at that time.
Editing a sort key can move a row across the boundary.

To jump ahead in a stable list, use `{ orderBy: 'id', offset: 2 }` to skip
two rows. The offset is a nonnegative safe integer and defaults to zero.
Inserts or deletions can shift the next page. Use either `offset` or
`after` in a query. Both are bound as parameters.

## Keep cups with the same label

Suppose cups 1, 2 and 3 all have the label `Cup` and pot 4 has the label
`Vase`. The first page ends at cup 2. Asking for labels after `Cup` would
skip cup 3. Use `thenBy` to put the cups in ID order within each label.

```ts
const order = { orderBy: 'label', thenBy: 'id' } as const
const page = pots.select({}, 2, order)
const items = db.prepare(page.sql).all(...page.params).map(pots.decode)
const end = items.at(-1)
if (end) {
  const next = pots.select({}, 2, { ...order, after: [end.label, end.id] })
  const more = db.prepare(next.sql).all(...next.params).map(pots.decode)
  console.log(more.map(item => item.id)) // [3, 4]
}
```

Choose two different columns whose **pair** is unique, fixed and non-null.
Use the same filters and sort order for every page. Pass both values from
the last row in column order. SQLite compares the label first, using its
collation, and uses the ID only when the labels compare equal. Setting
`direction: 'desc'` reverses both columns by default. You can also use `offset`
with this order if you leave out `after`.

## Show the highest ID first within each label

Keep labels in alphabetical order and show cup 3 before cup 2. With
the same four pots, the first page now shows 3 and 2. The second page
shows cup 1 and vase 4.

```ts
const byLabel = { orderBy: 'label', thenBy: 'id', thenDirection: 'desc' } as const
const morePots = pots.select({}, 2, { ...byLabel, after: ['Cup', 2] })
const rest = db.prepare(morePots.sql).all(...morePots.params).map(pots.decode)
console.log(rest.map(item => item.id)) // [1, 4]
```

Use `thenDirection` only with `thenBy`. It accepts `'asc'` or `'desc'`.
Leave it out to follow the first column's direction. Keep both directions
the same across pages. The [booking tests](../../examples/booking/test.mts)
also show how a shelf filter applies to both cups and vases.

## Check a table after a migration

Suppose a migration changes `label` to `title`. Check the actual columns
before the first order, even when the table is empty. Try this with the
`pots` definition above and a fresh Node SQLite database.

```ts
db.exec('CREATE TABLE pots (id INTEGER PRIMARY KEY, label TEXT NOT NULL) STRICT')
pots.assertSchema(db)
```

The check finishes quietly. Rename the column with
`db.exec('ALTER TABLE pots RENAME COLUMN label TO title')` and repeat
`pots.assertSchema(db)`. It throws
`Expected a writable non-null TEXT column at pots.label`.

Call the check on the connection that applied the migration, before
`COMMIT`. That lets the [booking runner](../../examples/booking/migrate.mts)
roll back pending changes. The check reads SQLite metadata without reading
rows or changing the database.

- Use a single `STRICT` table of that name in the main database. A second
  table of the same name on the connection makes the lookup ambiguous.
- Match column names exactly in any order. Use `INTEGER` or `TEXT` with
  `NOT NULL`. An `INTEGER PRIMARY KEY` also qualifies. Extra, missing
  and generated columns fail the check.
- Check keys, indexes, defaults, constraints and existing data separately.
  The [studio](../../examples/booking/schema.mts) checks the keys needed
  to reserve each slot once and look up a receipt by its request ID.
  Keep `decode` when reading rows to enforce the builder's value limits.

## Limits

Declare schemas in trusted code. Each has 1 to 32 distinct column names.
Names start with an ASCII letter and contain up to 63 letters, digits and
underscores. The two supported types are safe integers and well-formed
text up to 4,096 UTF-16 code units without NUL. Filters combine equalities,
one optional range and one optional choice list with `AND`. The range
and list require an ordered page. Select limits range from 1 to 100.
A query without `orderBy` has no guaranteed order. Decode checks a complete row at runtime. Update
the table definition alongside each migration that changes its columns.

Run `npm test` in `examples/booking` after following its setup steps.
The [tests](../../examples/booking/test.mts) exercise compile-time checks
and execute generated queries against SQLite.
