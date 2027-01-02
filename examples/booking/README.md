# Book a pottery table

Open the Saturday workshop in two tabs. Choose **11:00 AM** and **3 people**
in both. Leave Maya in the first tab and choose Owen in the second. Select
**Reserve table** in each tab without refreshing. One group gets the table
and six blocks of clay. The other learns that someone just booked it.
Refreshing shows the same guest in both tabs. Neither tab switches to
another time.

Choose a time to enable **Group size** and **Reserve table**. Refresh
keeps your group size if the time is still open. After a booking attempt
or a failed refresh, choose a time again for a new reservation.

## Recover a lost confirmation

Suppose the studio saved your 2:00 PM table but the reply never arrived.
You can reload the same page. If the schedule shows the same guest and
group size at that time, choose **Retry confirmation for 2:00 PM**. The studio checks the
request ID and returns the original confirmation number. Another guest
with the same name and group size still needs their own confirmation.

If the schedule failed to load, use **Refresh** in the app. An open table
requires a new choice. Reloading never sends a booking. Changing the
guest, choosing a time, getting the confirmation or learning someone
else took the table clears the retry. The saved reservation stays in
the database.

This local demo saves the request ID, fictional guest, slot and group
size in the current browser history entry. Opening the address in a
fresh tab starts without them. Duplicating or restoring a tab can copy
its history. Keep real customer data out of this demo. If the browser
blocks history updates, stay on the page to retry.

## Check a confirmation

Maya books a table for two at 9:00 AM. The page should show four blocks
of clay for Maya. If the receipt names Owen or lists six blocks, the
page says **Could not confirm** and checks the schedule. Use **Retry
confirmation for 9:00 AM** if the studio saved the table for Maya.

The [page](client.js) checks the guest, time slot, group size and clay
count against the request. It also checks that the confirmation number
is a safe integer and the saved timestamp is text without a NUL character.
Older bookings can have an empty timestamp. These checks can catch a
mix-up. Only the studio can verify who owns the request ID.

Each schedule read and reservation request has its own eight-second
limit, including the time to read the reply. A background tab can take
longer. A reservation can still succeed after the browser stops waiting.
The page checks the schedule without sending another reservation.
If that read also stalls, use **Refresh**.

## Run locally

This source preview needs the compiler built from this checkout after
0.8.0. Use Rust with Cargo and Node 24.15 or newer. From the repository root
run the following commands.

```sh
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
rustup target add wasm32-wasip1
cd examples/booking
npm ci --ignore-scripts
blasto test studio.blasto
npm start
```

Visit <http://127.0.0.1:3132/>. Only the local computer can connect.
Maya and Owen are sample names. There are no accounts, payments or real
reservations. Stop with Ctrl+C. Restarting keeps the three tables in
`data/studio.sqlite`. To start over, stop the app and move the entire
`data` folder aside, including any SQLite journal files.

## Follow one reservation

See the [booking rules](../../spec/examples/studio-booking.blastospec) for the expected responses.

1. [Blasto](studio.blasto) sets table sizes, checks the group and assigns
   two blocks of clay per guest. The [build](build.mjs) generates WebAssembly,
   its loader and TypeScript declarations in `kit`. The server loads that
   module locally. The browser sends the slot, sample guest and group size
   as JSON and a fresh request ID in the `Idempotency-Key` header.
2. The [server](server.mts) checks the request against the generated types
   and runs the rule. It passes a valid booking to a [pool](pool.mts) with
   two worker threads. Each [worker](worker.mts) reuses one SQLite connection.
   This example uses Node's built-in SQLite driver and a small
   [typed query builder](../../tools/sql-builder/README.md). The workers
   [read in slot order](../../tools/sql-builder/README.md#read-the-next-page)
   even when guests reserve the last table first.
3. A single insert claims the slot. SQLite's primary key prevents two winners
   even across separate servers. The winner gets HTTP 201 and the other
   request gets 409. For a request with an ID, the worker saves the booking
   and its numbered receipt in one transaction. Before committing, the
   [worker](worker.mts) reads the receipt by the same ID a retry would use.
   It checks the slot and the confirmation number. With or without an ID,
   it also [checks the saved booking](#check-the-booking-before-replying).
4. On startup the [migration runner](migrate.mts) enables WAL mode and
   upgrades the schema before opening the pool. Append trusted SQL strings
   to `changes`. Keep old entries unchanged. The runner checks their SHA-256
   digests and applies pending steps together under `BEGIN IMMEDIATE`.
   Before committing, it checks the actual columns against the
   [tables used by the worker](schema.mts), even on a restart with no new
   steps. For example, renaming `guest` to `visitor` stops startup with
   an error naming `bookings.guest`. A failure rolls back pending steps.
   Changes made outside this transaction need a separate repair.
   Back up the database before schema changes. This example has no
   downgrade command.

After the [column checks](../../tools/sql-builder/README.md#check-a-table-after-a-migration),
the studio checks the keys it uses to reserve a table and find its receipt.

- The slot is the only primary key column in `bookings`. Without it the
  studio stops at startup before a guest can submit a reservation.
- SQLite assigns each confirmation number through its integer rowid.
  A receipt needs a separate unique key for its request ID and another
  for its slot. Each key must cover every row. Each receipt slot must
  reference the booking for that slot.
- Single-column unique indexes on request IDs use binary comparison.
  Each worker prepares one [exact lookup](../../tools/sql-builder/README.md#find-a-receipt-by-its-exact-spelling)
  for both the first confirmation and retries. Even if the column ignores
  case by default, `Maya` and `maya` can book two different times.
  Retrying either ID returns its original confirmation.

### Check saved bookings at startup

Three people cannot share the two seats at 9 AM. If a migration moves
that group to 9 AM, the studio stops and rolls back every pending step.
The earlier booking and receipt stay together.

On every start, the [runner](migrate.mts) checks each saved booking
with the same [Blasto function](studio.blasto) used for a new reservation.
It checks the guest, table size and number of clay blocks. Each receipt
must point to a booking. Older bookings can still have an empty timestamp
or no receipt.

If a bad row was already on disk, startup leaves it there. Back up the
database and test a correction on a copy before trying again. Check
triggers, other indexes, timestamp formats and receipt values separately.
The studio also checks confirmation numbers when issuing a receipt.

### When the pool is busy

The pool admits eight waiting jobs and waits up to two seconds for a locked
database per operation. A full queue or database failure returns 503.
The server limits connections to 32 and booking bodies to 512 bytes.
These limits suit a local exercise. The sample has no access control,
multi-day schedule or cancellation flow.

### Close the workshop

If Maya and Owen are booking different tables when the workshop closes,
both active writes can finish. Even if two callers ask the [server](server.mts)
to close, both wait for the HTTP server and both database workers to stop.

When closing the [pool](pool.mts) directly, new jobs and jobs still waiting
in line get an unavailable result. The HTTP API reports that result as 503.
If a worker exits before it is ready, startup fails. An unexpected exit
stops the pool. Reopen the studio to start a new pool.

A worker can stop after saving a booking but before sending the reply.
An unavailable result alone cannot tell you whether the table was saved.
[Retry with the original request ID](#retry-from-a-client) to check.
The pool never repeats a write on its own.

The [tests](test.mts) hold a SQLite write lock while two callers close
the pool, then release the lock and check both receipts. They also stop
a worker before startup finishes and while the pool is closing.

### Retry from a client

Keep the same `Idempotency-Key` and send the same three values to
`POST /api/book`. The key is case-sensitive and accepts 1 to 64 ASCII
letters, digits, underscores or hyphens. Use a different ID for each
new reservation. The browser uses `crypto.randomUUID()` on loopback.

| Request | Result |
| --- | --- |
| First successful reservation with a key | 201 with the booking and its `confirmation` number |
| Same saved key and details, including after restart | 200 with the original confirmation and `createdAt` |
| Same saved key with another valid time, guest or group size | 409 with all tables unchanged |
| Different key for a taken table | 409 |
| Invalid key | 400 |
| New booking changed or removed during the write | 503 with the booking and any new receipt rolled back |
| New receipt missing, unreadable or for a different slot | 503 with both writes rolled back |

Only successful claims save a key. The schedule omits keys and confirmation
numbers. Older clients can still omit the header. They get the original
201 response without a confirmation number and 409 if they repeat the claim.
Keep using sample data. A request ID does not establish identity.

### Check the booking before replying

Maya reserves a table for two. If the database changes the name to Owen
while saving the booking or issuing the receipt, the studio stops the
reservation and returns 503. The table and request ID stay available.

The [worker](worker.mts) compares the saved slot, guest, group size,
clay and timestamp before committing. It uses exact text comparisons
in SQLite. Even a change from Maya to maya matters. A second guest
trying to take a booked table still gets 409. That attempt rolls back
without changing the first booking.

The [tests](test.mts) use temporary SQLite triggers to simulate changes.
Review triggers separately for effects on other rows or later edits.

### Why read the receipt before replying?

If Maya gets a confirmation, she should get the same number after a lost reply.
SQLite can store larger integers than JavaScript can reliably distinguish.
The [receipt check](../../spec/examples/studio-booking.blastospec) requires
a safe integer. If it fails, the table stays open and the request ID stays
available. An operator needs to resolve a persistent numbering problem
before trying again. This check leaves existing receipts and migrations alone.

The [database tests](test.mts) issue the largest safe confirmation number
and check that the next claim rolls back. They also simulate SQLite skipping
the receipt or linking it to another table.

## Check the example

Run these commands inside this directory. The tests use temporary databases
and ephemeral loopback ports. They leave the workshop in `data` untouched.

```sh
blasto check studio.blasto
blasto test studio.blasto --target wasm32-wasip1
npm test
npx playwright install chromium
npm run test:browser
```

If Chromium is already installed, skip the download and set
`CHROMIUM_PATH` to its executable. Set `BLASTO` to a compiler path to
override `blasto` for npm scripts.

The browser check uses Chromium with its sandbox enabled. To include
Firefox and Playwright WebKit, run these commands in Bash. You can set
`FIREFOX_PATH` and `WEBKIT_PATH` to matching Playwright builds.

```sh
npx playwright install chromium firefox webkit
BLASTO_TEST_BROWSERS=chromium,firefox,webkit npm run test:browser
```

The Node tests [reject a shortened label](../../tools/sql-builder/README.md#read-the-whole-label)
and check that a case-insensitive list keeps its order across pages.
They [find cups in a range](../../tools/sql-builder/README.md#find-cups-in-a-range)
and keep both bounds when using an offset or a cursor.
They [pick cups from a list](../../tools/sql-builder/README.md#pick-cups-from-a-list)
and check that an empty selection returns no rows.
They [read the next page of cups](../../tools/sql-builder/README.md#read-the-next-page)
after earlier rows change. They [sort by label and ID](../../tools/sql-builder/README.md#keep-cups-with-the-same-label)
to include every cup when a label appears on two pages. They also
[show higher IDs first](../../tools/sql-builder/README.md#show-the-highest-id-first-within-each-label)
for each label and keep cups from other shelves off the list.
They also check type errors, bound values,
upgrades, rollback, queue limits, invalid requests and competing servers.
Each browser checks two guests at desktop and phone widths. It changes
eight replies after a save and [checks the confirmation](#check-a-confirmation)
again after a stalled retry and a reload. It interrupts
a schedule read after a lost confirmation and a full page reload. A
fresh tab in the same browser starts without a retry. The original page
recovers the same receipt on request. The test also interrupts a second request before it reaches
the server and checks that the table stays open.
The small screen uses simulated touch. Check physical devices separately.
