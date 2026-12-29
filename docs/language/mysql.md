# MySQL

**Source preview.** Your café keeps its stock in MySQL. A small program can show what is left and sell the last cup only once. The same program runs on your computer and in a Cloudflare Worker.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Read the menu

Save this program as `menu.blasto`.

```text
import { query } from "blasto:mysql";

function main(): void {
    console.log(query("SELECT name, cups FROM stock"));
}
```

```sh
target/release/blasto build menu.blasto -o menu
export MYSQL_URL='mysql://127.0.0.1:3306/cafe'
./menu
```

It prints the rows as JSON text.

```text
[{"name":"Coffee","cups":5},{"name":"Tea","cups":1}]
```

The address often holds a password, so it stays in a variable and never in the code. No AI is involved.

## Send values separately

Put a `?` in the SQL for each value. Send the values beside it in a list. Text from a visitor then stays text and cannot change your SQL.

```text
execute("UPDATE stock SET cups = ? WHERE name = ?", [5, name]);
```

A value can be text, a number, `true`, `false` or `null`.

## Sell the last cup once

Two people want the last cup of tea. `transaction` takes a cup and saves the sale together, or does neither. `changes` says how many rows a statement must change. Any other number undoes the whole list.

```text
import { transaction } from "blasto:mysql";

function main(name: string): void {
    const drink = JSON.stringify(name);
    const sale = `[
        {"sql": "UPDATE stock SET cups = cups - 1 WHERE name = ? AND cups > 0", "params": [${drink}], "changes": 1},
        {"sql": "INSERT INTO sales (name) VALUES (?)", "params": [${drink}]}
    ]`;
    if (const counts = transaction(sale)) {
        console.log(`Enjoy your ${name}`);
    } else (const reason) {
        console.log(`No ${name} today: ${reason}`);
    }
}
```

The first buyer sees `Enjoy your Tea`. The second sees this.

```text
No Tea today: statement 1: changed 0 rows instead of 1
```

`changes` counts the rows that match, even if a row already held the new value. Use the same idea to save a page only if nobody else changed it first. Keep a version number in the row, add `AND version = ?` to the `UPDATE` and set `"changes": 1`.

Send the whole list in one call. Two calls can use different connections. Leave out `BEGIN`, `COMMIT` and `ROLLBACK`, since `transaction` adds them. MySQL saves its work at once when a statement such as `CREATE TABLE` changes a table's shape, so leave those out too.

## Use it in a Cloudflare Worker

A Worker reaches MySQL through [Hyperdrive](https://developers.cloudflare.com/hyperdrive/get-started/), a Cloudflare service that keeps connections to your database ready. Create a Hyperdrive configuration, then add it to `wrangler.jsonc`.

```json
"hyperdrive": [
  { "binding": "HYPERDRIVE", "id": "your-hyperdrive-id" }
]
```

You do not need another package or the `nodejs_compat` flag. The [MySQL example](https://github.com/blastoinc/blasto/tree/main/examples/worker-mysql) runs both programs above on your computer with a practice database.

If you choose another binding name, give it to the call.

```text
query("SELECT name FROM stock", { binding: "CAFE_DB" })
```

A few things differ in a Worker.

- **Hyperdrive can return an older answer.** By default it remembers the reply to a `SELECT` for about a minute, even after you change the row. [Turn caching off](https://developers.cloudflare.com/hyperdrive/concepts/query-caching/) for stock, sign-in, prices and anything else that must be current.
- Dates and times use the time zone of the database, so a `TIMESTAMP` has no `Z` at the end. A native program asks MySQL for UTC and adds the `Z`.
- MySQL rounds a `FLOAT` column to six digits, so 1234567 arrives as 1234570. Write `size + 0e0` in the `SELECT` to get every digit, or use a `DOUBLE` or `DECIMAL` column. A native program gets every digit without this.
- Send text that contains a backslash as a value. A backslash inside quotes in the SQL fails when the call also has values.
- Use `CONCAT` to join text in SQL. `||` means "or" to MySQL, but joins text in a native program.

## Use it on your own Node.js server

**Source preview.** A program built with `--emit=worker-module` can also run [on your own server](worker.md#run-it-on-your-own-server). It uses the address in `MYSQL_URL`, since there is no Hyperdrive.

```js
await run(program, [], { MYSQL_URL: process.env.MYSQL_URL })
```

The connection is encrypted and Blasto checks the server's certificate before it signs in. A database on the same computer connects without encryption. End the address with one of these to choose for yourself.

| Ending | Connection |
| --- | --- |
| `?ssl-mode=VERIFY_IDENTITY` | Encrypted, and the certificate must match the address. |
| `?ssl-mode=REQUIRED` | Encrypted, but nobody checks who answers. Use it only on a network you trust. |
| `?ssl-mode=DISABLED` | Not encrypted. |

A server keeps its connections for the next calls, so most calls skip the sign-in.

- It keeps up to ten for each address that names a database. One closes after 30 seconds without work, or ten minutes in all.
- Calls at the same time never share one. Between two calls, Blasto undoes open work, goes back to your database and clears locks, temporary tables and settings.
- If the database closed a waiting connection, the next call opens another. If a connection breaks during a call, you get an error and Blasto never sends the statement again.
- Waiting connections do not keep your server from stopping.

Dates and columns follow the rules for a Worker above. Hyperdrive wins if both are set. It keeps the connections itself, so a Worker opens a short one to it for each call.

## Function reference

| Function | Result |
| --- | --- |
| `query(sql, params)` | Every row, as a JSON list of objects. |
| `queryOne(sql, params)` | The first row, as a JSON object. It fails if there is none. |
| `execute(sql, params)` | How many rows matched the change, as text such as `1`. |
| `transaction(statements)` | The count for each statement, as a JSON list. All of them take effect or none does. |

Each item in `statements` has `sql` and can have `params` and `changes`.

| Option | Default | Use |
| --- | --- | --- |
| `urlEnv` | `"MYSQL_URL"` | The variable with the database address. A Worker uses it only without Hyperdrive. |
| `binding` | `"HYPERDRIVE"` | The name of the Hyperdrive binding. Workers only. |
| `restEnv` | `"MYSQL_REST_URL"` | The variable with the address of your own web gateway. If it is set, every call goes there instead. |

Columns become JSON as they do in [`blasto:sql`](sql.md#what-each-column-becomes). Whole numbers are numbers, `BOOLEAN` is `true` or `false`, and `DECIMAL` is text so no digit is lost. In a Worker, text with a collation that ends in `_bin` arrives as text. In a native program it arrives as base64.

## Limits

- Send one SQL statement in each call. A statement with its values can hold up to 1 MiB. So can a reply.
- A call stops after 30 seconds, or after 4 seconds in a native server. Blasto never tries it again. A change that ran out of time may still have happened, so check before you repeat it.
- Hyperdrive signs in with `caching_sha2_password` or `mysql_native_password`.
- `blasto test` never opens a database. Every call fails with `the network is off in tests`.

| Reason | What to check |
| --- | --- |
| `missing environment variable NAME` | The variable is set where the native program runs. |
| `missing Hyperdrive binding NAME` | `wrangler.jsonc` lists the binding. A Worker that runs your own program must also pass it in `env`. On your own server, set `MYSQL_URL`. |
| `environment variable NAME needs ssl-mode ...` | The end of the address uses one of the three choices. |
| `NAME must point to a MySQL database` | The Hyperdrive configuration uses MySQL, not PostgreSQL. |
| `could not connect to the database` | The database is running and the address is right. |
| `the database refused the user name or password` | The user name and password. |
| `the database rejected the statement with code ...` | The SQL. Look up the code in the MySQL guide. |
| `the change breaks a rule of the table` | A repeated, missing or disallowed value. |
| `statement 2: ...` | That statement stopped the transaction. Nothing was saved. |

Reasons never include the address, your SQL or a value.
