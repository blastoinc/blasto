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

Show two cups at a time, starting with the lowest ID. The first query
returns IDs 1 and 3 if the cups have IDs 1, 3, 4 and 5. The next query
returns 4 and 5.

```ts
const first = pots.select({ label: 'Cup' }, 2, { orderBy: 'id' })
const next = pots.select({ label: 'Cup' }, 2, { orderBy: 'id', offset: 2 })
const cups = db.prepare(next.sql).all(...next.params).map(pots.decode)
```

The optional third argument requires a column from the table. Set
`direction` to `'desc'` for the highest value first. The default is
`'asc'`. SQLite filters and sorts before skipping the offset and applying
the limit. The offset is a nonnegative safe integer, defaults to zero
and is bound as a parameter.

For repeatable pages, choose a unique column and read from a stable
set of rows. Ties can come back in either order. Inserts and deletions
between queries can shift rows across page boundaries. The [booking
worker](../../examples/booking/worker.mts) orders the three sessions by
their unique slot numbers.

## Limits

Declare schemas in trusted code. Each has 1 to 32 distinct column names.
Names start with an ASCII letter and contain up to 63 letters, digits and
underscores. The two supported types are safe integers and well-formed
text up to 4,096 UTF-16 code units without NUL. Filters combine equalities
with `AND`. Select limits range from 1 to 100. A query without `orderBy`
has no guaranteed order. Decode checks a complete row at runtime. Keep the schema in sync
with migrations by hand.

Run `npm test` in `examples/booking` after following its setup steps.
The [tests](../../examples/booking/test.mts) exercise compile-time checks
and execute generated queries against SQLite.
