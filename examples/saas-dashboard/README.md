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

## Inspect a request

The [loader](rules.mjs) builds a WebAssembly module once at startup. The [Node host](server.mjs) passes only its own seven daily counts and plan allowance to Blasto on each accepted API request. The [client](client.js) hides stale results during a switch and offers **Try again** on failure.

Open `/api/usage?workspace=spruce&week=latest` on the same host. Expect `totals` to include `"used":700`, `"extra":100` and `"cents":800`. Use the exact parameter order shown. The workspace must be `harbor` or `spruce`, and the week must be `latest` or `previous`. Unknown, extra or duplicate parameters return HTTP 400. Only GET requests without a body are accepted.

Each workspace can make eight API requests in a rolling ten-second window shared by both weeks and all tabs. A ninth request gets HTTP 429 with the number of seconds to wait in `Retry-After`. Rejections never extend the wait. The server keeps two queues with at most eight timestamps each. Restarting it clears both queues.

Use a trusted local machine. This read-only example binds to IPv4 loopback, checks the host and any supplied origin, and serves three fixed files. Anyone with access to the local server can read either synthetic workspace. A workspace choice is a filter. The example includes no sign-in, tenant authorization, distributed rate limit or payment integration.

## Run the checks

From `examples/saas-dashboard`, run `npm test`. The [tests](test.mjs) run the inline checks on native and WASI, check both targets against the [six overage examples](usage.blastospec) and compare the loaded module. They also start temporary local servers to check all four reports, invalid requests, concurrent bursts and recovery at the exact ten-second boundary.

For the [browser checks](browser.mjs), install the pinned Playwright development dependency and point `CHROMIUM_PATH` at your installed Chromium executable. An npm cache with both packages lets you add `--offline` to the install command.

```sh
npm ci --ignore-scripts
CHROMIUM_PATH=/usr/bin/chromium npm run test:browser
```

The tests use a 320-pixel touch viewport and a 1200-pixel keyboard viewport. They switch both filters, check an empty week and an overage, recover from a failed request and rate limiting, and change weeks before an earlier response arrives.
