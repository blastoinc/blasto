# Time a market order

Three bags of apples cost 375 cents. The [market program](../../examples/market/) imports its price calculation from a second file. Build the same program four ways and try all six quantities. A failed build or a wrong answer stops the run.

**Source preview.** The released Blasto 0.5.0 lacks named imports. Use this checkout with Rust 1.88, a native linker, Python 3.9+ and Node 24. On Linux, install a C compiler (`cc`) for the memory probe. Run from the repository root.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
python3 -I benchmarks/market/run.py > target/market.json
```

The [runner](run.py) works offline with the installed tools. Pass `--blasto PATH` to select another source build. Keep the commit ID alongside the JSON, which includes the compiler digest, host, raw samples and medians. Repeat on the same idle machine when checking a change.

## One local run

Every target returned 125, 250, 375, 500, 625 and 750 cents for one through six bags. This run used Linux 6.18.64 x86-64 on an AMD EPYC 9V74, Rust 1.88.0, Node 24.22.3 and Python 3.12.14. The preview compiler at `85265c7` had a SHA-256 digest that began with `738d78743286`. Other jobs shared the host.

| Entry point | Build (ms) | Fresh process (ms) | Loaded call (ms) | Peak RSS (KiB) | Output (bytes) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Native command | 172.26 | 1.11 | — | 964 | 431056 |
| WASI command in Node | 141.20 | 32.88 | — | 31180 | 71644 |
| Browser API in Node | 198.70 | 34.36 | 0.044 | 31180 | 86835 |
| Worker in Node | 163.53 | 61.78 | 0.206 | 40268 | 84488 |

The host does different work for each entry point. These numbers include that work. They tell us little about multiplication speed, page load time in a browser or request latency on Cloudflare. No network request, deployment or model call runs.

## What each column covers

- **Build** takes the median wall time of four `blasto build --release` calls per target. This includes compiler startup and linking. Building the CLI itself happens separately. The first target rotates. System caches stay in place.
- **Fresh process** times startup through one order, output capture and exit. After one discarded pass, four passes give 24 samples per target. The first target rotates for each quantity. Native runs directly. Node runs the [WASI command](../../tests/wasi.mjs) or [loads a generated adapter](host.mjs) with its WebAssembly module.
- **Loaded call** keeps the adapter and compiled WebAssembly module in memory. After five warm-up passes, each of 20 samples times six calls with answer checks and divides by six. The table shows the median. The browser calls `apples(bags)`. The Worker creates a request for `GET /apples?bags=3` or the matching quantity, invokes `fetch`, checks the status and reads the JSON. Both adapters still create a Wasm instance per order. The commands exit after one order, so they have no loaded samples.
- **Peak RSS** comes from [a separate Linux process](peak.c) running the three-bag order once per target. It reads the child's resident memory high-water mark with `wait4`. This includes process startup and Node where used. Page accounting can vary across runs. Other systems report `null`.
- **Output** counts the uncompressed bytes of the final build. Browser and Worker totals include every emitted file, including scripts and configuration. The host runtime and benchmark code are excluded.

## Compare the same Wasm in three browsers and Node

Does the browser return 375 cents for three bags? Try the same six orders in Chromium, Firefox, Playwright WebKit and Node. This optional check uses the final browser bundle from the four builds above. The ordinary command still needs no browser installation.

Use the source build above and the [framework starter dependencies](../../examples/frameworks/compat/README.md#run-the-browser-checks). The install steps need network access. Run from the repository root.

```sh
(cd examples/frameworks && npm ci --ignore-scripts && npx playwright install chromium firefox webkit)
node benchmarks/market/orders.test.mjs
python3 -I benchmarks/market/run.py --browsers > target/market-browsers.json
```

The run uses the installed tools. It loads each page and its assets from local files through Playwright. No web server is needed. Set `CHROMIUM_PATH`, `FIREFOX_PATH` or `WEBKIT_PATH` for [compatible executables](../../examples/frameworks/compat/README.md#run-the-browser-checks). A missing engine or wrong price stops the whole run. WebKit here does not establish Safari or iPhone performance.

Look under `loaded_browser` for the Wasm digest, engine versions and timings. Each host runs the [same loop](orders.mjs).

1. Load the adapter and compile the Wasm once. Check that 0 and 7 bags raise range errors.
2. Run 100 passes of the six orders per batch. Check every answer, even during the five warm-up batches.
3. Record 20 more batches. Each entry in `samples_ms` is the elapsed time for 600 checked orders divided by 600. The median of these averages is `median_ms`.

This measures a synchronous call through the generated adapter, including a new Wasm instance and an answer check. It leaves out browser startup, downloads, page rendering and Wasm compilation. Compare rows within `loaded_browser`. The earlier `targets.browser.loaded_ms` field uses Node with six awaited calls per sample. The two measurements have different batch sizes and call patterns. Repeat on the same idle host before drawing conclusions.

### Two local runs

Each cell is the median time per checked order in milliseconds. Both runs used the market source from `c4a8d9e` and the same Wasm file (SHA-256 prefix `a6e53f543ffe`). The source compiler used Rust 1.88.0. The Linux x86-64 host reported an Intel Xeon Platinum 8573C and was shared with other work.

| Host | Run 1 (ms) | Run 2 (ms) |
| --- | ---: | ---: |
| Node 24.22.3 | 0.854 | 0.851 |
| Chromium 156.0.8078.79 | 0.323 | 0.349 |
| Firefox 162.0.1 | 0.291 | 0.383 |
| Playwright WebKit 27.2 | 2.655 | 2.537 |

Firefox took less time than Chromium in the first run. Chromium took less time in the second. A single run on this machine cannot predict the faster browser for a customer.

## Time the first price on a new page

How soon can the page calculate 375 cents for three bags? The same `--browsers` run also reports `page_startup`. Each [browser](browsers.mjs) stays open after the loaded calls. Each order gets a new page in its own browser context. Playwright serves the files from memory with the HTTP cache disabled.

For each browser, try one through six bags once to warm up, then repeat four times. Check all 30 prices. Keep the 24 timed orders in sequence under `samples`, with `bags` and `cents` for each. The median of their total times is `median_ms`.

The [page clock](startup.mjs) starts at navigation. Each sample breaks `total_ms` into four parts.

| Field | What happens |
| --- | --- |
| `page_ms` | Read the page and start the measurement script. |
| `import_ms` | Import the generated browser adapter. |
| `load_ms` | Run `Blasto.load()`, including fetching and compiling the local Wasm. |
| `call_ms` | Call `apples` once and get the answer. |

A short step can take less than one clock tick and read zero. The [checks](orders.test.mjs) reject a clock that goes backwards or gives zero for the whole order. The total includes local request handling. It excludes launching the browser, creating the context, sending the answer back to the test and drawing a price on screen. A fresh page can still benefit from a running browser and system caches.

### Two local runs on fresh pages

Each cell is the median time from navigation to the first answer on a shared Linux x86-64 host with an Intel Xeon Platinum 8573C. Both runs used the market source at `16b11f2`, Rust 1.88.0, Node 24.22.3 and Playwright 1.66.1. The Wasm digest began with `c62e5efc49c8`.

| Browser | Run 1 (ms) | Run 2 (ms) |
| --- | ---: | ---: |
| Chromium 156.0.8078.79 | 80.3 | 75.4 |
| Firefox 162.0.1 | 77.5 | 73.0 |
| Playwright WebKit 27.2 | 29.0 | 27.0 |

All 180 pages returned the expected price. Use these results as a local baseline. A customer loading the files over a mobile connection can see different times.
