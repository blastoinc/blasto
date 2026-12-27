# PostgreSQL

**Source preview.** Your café keeps the menu in PostgreSQL. This program reads the rows. On a native computer it talks to the database directly. In a Worker it uses a small REST gateway.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Read the menu

Save this program as `menu.blasto`.

```text
import { query } from "blasto:postgres";

function main(): void {
    console.log(query("SELECT name FROM menu"));
}
```

```sh
target/release/blasto build menu.blasto -o menu
export POSTGRES_URL='postgres://127.0.0.1:5432/cafe'
./menu
```

It prints the rows as JSON text. You can also use [`blasto:sql`](sql.md) for PostgreSQL, MySQL and SQLite in one module.

## Keep the address out of the code

The default variable is `POSTGRES_URL`. For tests, set `POSTGRES_REST_URL` to a local gateway. The compiler rejects an address in the source.

## Send values separately

Put `$1` and `$2` in the SQL and send a list of values beside it. Text from a visitor then stays text and cannot change your SQL.

```text
execute("INSERT INTO menu VALUES ($1, $2)", [name, price]);
```

## Where it runs

Native programs use `sqlx`. Workers call the REST gateway named by `POSTGRES_REST_URL`. `blasto test` stays offline.

## Send values separately

Put `$1`, `$2` and so on in the SQL and send one value for each. With too many or too few, the call fails with `give one value for each placeholder in the SQL` and no row changes. A value can be text, a number, `true`, `false` or `null`. PostgreSQL does not turn text into a date by itself. Name the type, as in `$1::date`.

In a native program, columns become JSON as they do in [`blasto:sql`](sql.md#what-each-column-becomes). Whole numbers are numbers, and `NUMERIC` is text such as `"12.50"` so no digit is lost. In a Worker, the gateway decides.

## Function reference

| Function | Result |
| --- | --- |
| `query(sql, params)` | Every row as a JSON list. |
| `queryOne(sql, params)` | The first row. It fails if there is none. |
| `execute(sql, params)` | How many rows changed. |
