# Track build minutes for two workspaces

Harbor Studio used **780 of its 1,000 minutes** in the latest sample week. Switch to Spruce Labs to see **100 extra minutes** and an **$8.00 estimate**. Choose **Previous week** to see a plan used exactly to its limit and a workspace with no builds.

The dashboard uses two weeks of synthetic data. It never reads a real account or issues a charge.

## Open the dashboard

**Source preview after 0.8.0.** Use Rust 1.88 or newer, Cargo, a native linker and Node.js 24.15 or newer. From the repository root, install the Rust WebAssembly target if needed and build the CLI.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
cd examples/saas-dashboard
npm start
```

Open the printed `http://127.0.0.1` address, including its port. Stop the server with **Ctrl+C**. To use another source build, set `BLASTO` to its absolute path. Starting the app and running the host tests need no npm dependencies. Once the toolchain is installed, both work offline.

| Workspace | Week in 2026 | Used | Included | Minutes left | Estimated overage |
| --- | --- | ---: | ---: | ---: | ---: |
| Harbor Studio | Nov 2–8 | 780 | 1,000 | 220 | $0.00 |
| Harbor Studio | Oct 26–Nov 1 | 1,000 | 1,000 | 0 | $0.00 |
| Spruce Labs | Nov 2–8 | 700 | 600 | 0 | $8.00 |
| Spruce Labs | Oct 26–Nov 1 | 0 | 600 | 600 | $0.00 |

The [Blasto rules](usage.blasto) add the daily counts and charge eight cents per minute above the weekly allowance. The meter shows the share of included minutes used, rounded down and capped at 100%. The estimate excludes the base plan. Daily bars use the same 240-minute scale for both teams.

## Check a weekly estimate

A week with no extra minutes should show $0.00. If the server sends a different price, the page hides the report and shows **Usage is unavailable**. Choose **Try again** to request the selected week again.

The [browser check](report.mjs) compares the weekly totals with seven daily counts and the included minutes. It checks the minutes used, left and over the limit, the cost and the percentage. Each day can have 0 to 65,535 whole minutes and the [plan allowance](usage.blastospec) can have 1 to 65,535. This checks that the numbers agree with each other. The host still supplies the counts and the allowance.

## Inspect a request

The [loader](rules.mjs) builds a WebAssembly module once at startup. The [Node host](server.mjs) passes only its own seven daily counts and plan allowance to Blasto on each accepted API request. The [client](client.js) hides stale results during a switch and offers **Try again** on failure.

Open `/api/usage?workspace=spruce&week=latest` on the same host. Expect `totals` to include `"used":700`, `"extra":100` and `"cents":800`. Use the exact parameter order shown. The workspace must be `harbor` or `spruce`, and the week must be `latest` or `previous`. Unknown, extra or duplicate parameters return HTTP 400. Only GET requests without a body are accepted.

Each workspace can make eight API requests in a rolling ten-second window shared by both weeks and all tabs. A ninth request gets HTTP 429 with the number of seconds to wait in `Retry-After`. Rejections never extend the wait. The [Blasto rule](usage.blasto) rounds the wait up to whole seconds. The [host](limits.mjs) uses Node’s built-in SQLite to store up to eight timestamps for each workspace. By default, each server keeps these in memory. Restarting it clears both limits.

When you reach the limit, **Try again** counts down the wait. You can still read the other workspace. Changing weeks or coming back to the same workspace keeps the original wait on this page. When the button becomes available, choose it to read the selected week. The page sends no request when the timer ends. Another tab may have used the next available read.

Use a trusted local machine. The dashboard binds to IPv4 loopback, checks the host and any supplied origin, and serves four fixed files. Anyone with access to the local server can read either synthetic workspace. A workspace choice is a filter. The example includes no sign-in, tenant authorization, distributed rate limit or payment integration.

## Share a limit across two servers

Use a private local folder on one machine. From `examples/saas-dashboard` in Bash, run these commands.

```sh
folder=$(mktemp -d)
echo "$folder"
npm start -- --shared "$folder"
```

In a second terminal in the same directory, run `npm start -- --shared /absolute/path` with the folder printed above. Open one address and refresh the page eight times within ten seconds. The ninth request shows a wait. Open the other address immediately to see the same limit. Spruce Labs still has its own allowance.

Both servers use `usage-limits.sqlite` in that folder. Each takes a write lock before checking the time and recording a read. Restarting either server keeps the window. Use one trusted clock and a dedicated local directory. If a workspace has a read in the future or the lock stays busy for 250 milliseconds, the report returns HTTP 503. Try again when the clock catches up or the lock clears. This small synchronous example can pause other requests during a lock wait. Keep the file off network drives. Multiple computers need a separate design.

## Run the checks

From `examples/saas-dashboard`, run `npm test`. The [tests](test.mjs) run the inline checks on native and WASI, check both targets against the [six overage examples](usage.blastospec) and compare the loaded module. They also start temporary local servers to check all four reports, invalid requests, concurrent bursts and recovery at the exact ten-second boundary. They compare the loaded module with [seven retry cases](retry.blastospec). Two child processes compete for one remaining request. A new server then checks the saved limit, a clock change and a locked database.

For the [browser checks](browser.mjs), install the pinned Playwright development dependency and point `CHROMIUM_PATH` at your installed Chromium executable. An npm cache with both packages lets you add `--offline` to the install command.

```sh
npm ci --ignore-scripts
CHROMIUM_PATH=/usr/bin/chromium npm run test:browser
```

Chromium runs with its sandbox enabled. To check Firefox and Playwright WebKit too, install the matching builds and select the browsers in Bash.

```sh
npx playwright install chromium firefox webkit
BLASTO_TEST_BROWSERS=chromium,firefox,webkit npm run test:browser
```

The [dashboard rules](dashboard.blastospec) cover inconsistent totals, stale results and retries. The host tests compare the browser check with the Blasto module. In each browser, the tests change one total at a time and retry until a valid report arrives. The tests use a 320-pixel simulated touch viewport and a 1200-pixel keyboard viewport. They switch both filters, check an empty week and an overage, recover from a failed request and rate limiting, and change weeks before an earlier response arrives. The browser clock advances to one millisecond before the wait ends, then to the deadline. A missing or invalid delay gives a general message and leaves **Try again** available.
