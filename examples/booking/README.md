# Book a pottery table

Open the Saturday workshop in two tabs. Choose **11:00 AM** and **3 people**
in both. Leave Maya in the first tab and choose Owen in the second. Select
**Reserve table** in each tab without refreshing. One group gets the table
and six blocks of clay. The other learns that someone just booked it.
Refreshing shows the same guest in both tabs. Neither tab switches to
another time.

Choose a time to enable **Group size** and **Reserve table**. Refresh
keeps your group size if the time is still open. After a booking attempt
or a failed refresh, choose a time again. If the confirmation is lost,
check the schedule first. The table may already be yours.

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
   module locally. The browser sends only the slot, sample guest and group size.
2. The [server](server.mts) checks the request against the generated types
   and runs the rule. It passes a valid booking to a [pool](pool.mts) with
   two worker threads. Each [worker](worker.mts) reuses one SQLite connection.
   This example uses Node's built-in SQLite driver and a small
   [typed query builder](../../tools/sql-builder/README.md). The workers
   [read in slot order](../../tools/sql-builder/README.md#read-the-next-page)
   even when guests reserve the last table first.
3. A single insert claims the slot. SQLite's primary key prevents two winners
   even across separate servers. The winner gets HTTP 201 and the other
   request gets 409. If a response is lost, refresh to check the table.
4. On startup the [migration runner](migrate.mts) enables WAL mode and
   upgrades the schema before opening the pool. Append trusted SQL strings
   to `changes`. Keep old entries unchanged. The runner checks their SHA-256
   digests and applies pending steps together under `BEGIN IMMEDIATE`.
   A failure rolls back the batch and stops startup. Back up the database
   before schema changes. This example has no downgrade command.

The pool admits eight waiting jobs and waits up to two seconds for a locked
database per operation. A full queue or database failure returns 503.
The server limits connections to 32 and booking bodies to 512 bytes.
These limits suit a local exercise. The sample has no access control,
multi-day schedule or cancellation flow.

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

The Node tests [read the next page of cups](../../tools/sql-builder/README.md#read-the-next-page)
after earlier rows change. They also check type errors, bound values,
upgrades, rollback, queue limits, invalid requests and competing servers.
Each browser checks
two guests at desktop and phone widths. It interrupts a schedule read,
drops a confirmation after a real local save and interrupts a second request
before it reaches the server. Each time the guest has to choose again.
The small screen uses simulated touch. Check physical devices separately.
