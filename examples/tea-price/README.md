# Check a tea price after a database restart

A café sells tea for $3. If the database goes away, a visitor sees “Menu unavailable. Try again.” When the database returns and the café changes the price to $4, the next visitor sees $4. The menu server stays open.

**Source preview after 0.8.0.** [Build Blasto from source](../../README.md#install-from-source). Run the following commands from the repository root with Node.js 24. The first native build needs Cargo access to the SQL and HTTP dependencies.

## Try it with SQLite

```sh
target/release/blasto test examples/tea-price/menu.blasto
target/release/blasto build examples/tea-price/menu.blasto --emit=server -o tea-server
node examples/tea-price/test.mjs ./tea-server
```

Expect ten Blasto tests to pass and the last command to print `Checked 12 replies from one menu server`. The [test](test.mjs) uses a temporary SQLite file. It ignores any database address you have set.

The [route](menu.blasto) reads up to two prices. A second match means someone needs to fix a duplicate. A single price must be a whole number of dollars from 0 to 65,535. The server returns HTTP 200 with one message for the visitor.

| What happened | Reply to `GET /tea` |
| --- | --- |
| Tea costs $3 | `{"message":"Tea costs $3."}` |
| Tea is free | `{"message":"Tea costs $0."}` |
| No tea row | `{"message":"Tea is off the menu."}` |
| Two rows or an invalid price | `{"message":"Check the price."}` |
| The query failed | `{"message":"Menu unavailable. Try again."}` |

## Restart a disposable database

Use your own **disposable local** PostgreSQL or MySQL instance. Start with an empty test database. Use its SQL console to create the menu.

```sql
CREATE TABLE menu (name VARCHAR(20), price INTEGER);
INSERT INTO menu VALUES ('Tea', 3);
```

Set `DATABASE_URL` privately in the terminal running the test. See [choose a database](../../docs/language/sql.md#choose-a-database). The server only needs to read the menu. Keep the console for changes.

```sh
node examples/tea-price/test.mjs ./tea-server --restart
```

1. Wait for the first prompt. The test has read $3. Stop only your disposable database. Type `down` in the test terminal and press Enter.
2. Wait for the second prompt. The test has checked the unavailable message. Start the same database, reopen its SQL console and run `UPDATE menu SET price = 4 WHERE name = 'Tea';`. Commit the change.
3. Type `up` and press Enter. The first fresh read and 12 simultaneous requests must all show $4. Wait for the final prompt.
4. Restart the database once more. Set the price to 5, commit and type `ready`. This time there was no request during the outage. All 12 new requests must show $5. Expect `Checked 27 replies from one menu server`.

The test starts one local HTTP server. It never starts or stops a database in restart mode. Each visit makes one read. The [SQL pool](../../docs/language/sql.md#read-again-after-a-restart) can open a new connection. This check covers clean restarts between reads. It leaves interrupted transactions and network failover for separate tests.
