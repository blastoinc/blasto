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
statement is `SELECT "id", "label" FROM "pots" WHERE "label" = ? LIMIT ?`.
The apostrophe stays in the bound value. Use `pots.insert({ id: 1, label: 'Cup' })`
for a full row. Passing `'id'` as the second argument adds
`ON CONFLICT ("id") DO NOTHING` when the database has that unique key.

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
in the [booking worker](../../examples/booking/worker.mts). A cursor skips
all ties at the boundary. Each query sees the rows available at that time.
Editing a sort key can move a row across the boundary.

To jump ahead in a stable list, use `{ orderBy: 'id', offset: 2 }` to skip
two rows. The offset is a nonnegative safe integer and defaults to zero.
Inserts or deletions can shift the next page. Use either `offset` or
`after` in a query. Both are bound as parameters.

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
text up to 4,096 UTF-16 code units without NUL. Filters combine equalities
with `AND`. Select limits range from 1 to 100. A query without `orderBy`
has no guaranteed order. Decode checks a complete row at runtime. Update
the table definition alongside each migration that changes its columns.

Run `npm test` in `examples/booking` after following its setup steps.
The [tests](../../examples/booking/test.mts) exercise compile-time checks
and execute generated queries against SQLite.
