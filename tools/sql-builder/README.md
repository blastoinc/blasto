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

Declare schemas in trusted code. Each has 1 to 32 distinct column names.
Names start with an ASCII letter and contain up to 63 letters, digits and
underscores. The two supported types are safe integers and well-formed
text up to 4,096 UTF-16 code units without NUL. Filters combine equalities
with `AND`. Select limits range from 1 to 100. Results have no guaranteed
order. Decode checks a complete row at runtime. Keep the schema in sync
with migrations by hand.

Run `npm test` in `examples/booking` after following its setup steps.
The [tests](../../examples/booking/test.mts) exercise compile-time checks
and execute generated queries against SQLite.
