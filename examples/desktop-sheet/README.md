# Edit a flower order

The sample costs **$324.50** for 33 bunches. In the first row, change
**B1** from 6 to 9 and press **Enter**. The new total is **$368.00** for
36 bunches. Save the sheet, close the window and open it again to keep
working.

Try the same worksheet in [Tauri 2](tauri/README.md) with a current source build after 0.8.0. Electron and Tauri each save their own copy.

## Open the desktop app

This source preview after 0.8.0 uses Rust 1.88 or newer with Cargo,
Node 24.15 or newer, npm and a desktop that supports Electron. From the
repository root run the following commands.

```sh
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
rustup target add wasm32-wasip1
cd examples/desktop-sheet
npm ci --ignore-scripts
npm exec -- install-electron
npm start
```

Setup downloads build tools and the pinned Electron runtime. The window
runs offline. No account, server or AI service is involved. For a different
compiler location, set `BLASTO` to its executable path before running npm.

## Edit with the keyboard

- Columns A, B and C accept a variety, a whole bunch count from 0 to
  999 and a price from 0 to 999.99. Enter the price without a dollar sign.
  Column D updates automatically. The formula bar follows the selected row.
- Use **Tab** to move between inputs. Press **Enter** or **↓** to move
  down, **Shift+Enter** or **↑** to move up. With the entire cell selected,
  **←** and **→** move between columns. Press **Esc** to restore the value
  from when the cell received focus.
- A bad value hides the affected amount and totals. Correct the cell named
  in the message to enable saving again.
- Choose **Save sheet**, **Ctrl+S** or **Command+S** to replace the one
  local sheet in this app profile. **Restore sample** resets the open cells.
  The saved copy changes only when you save again. Closing discards
  unsaved edits. Use sample data only. Local storage is unencrypted.

## Paste several cells

Choose **Restore sample**, select **B1** and paste these two rows. Each
line has a tab between the bunch count and the price.

```text
2	10.00
3	4.50
```

The first two lines now cost **$20.00** and **$13.50**. The order has
**24 bunches** and costs **$193.00**. Press **Esc** while B1 still has
focus to restore B1 alone. Choose **Save sheet** to keep your edits.

The [worksheet](app/sheet.mjs) reads plain text from the paste event.
Use tabs between columns and line breaks between rows. One final line
break is fine. The block must fit in **A1:C6** and each row must have
the same number of cells. If any pasted field is invalid, the whole
block stays out. You can fix other errors separately before saving.
A single value without a tab or line break uses normal text editing.

The [shared tests](exercise.mjs) send sample text directly to the
worksheet so they leave your clipboard alone. To check the system
shortcut too, try the example with **Ctrl+V** or **Command+V**.
The [Linux Tauri check](tauri/README.md#run-the-linux-window-check)
uses **Ctrl+V** on a private display and reopens the sheet after both
a saved paste and an unsaved one.

## How the parts fit together

[Blasto](order.blasto) multiplies bunch counts by whole cents and sums
the six rows. The [build script](build.mjs) generates a browser module
with a persistent WebAssembly instance. The [renderer](app/sheet.mjs)
checks decimal input, passes a list of items into `quote` and displays the
returned line amounts, bunch count and total. It treats names as plain
text. The formulas are fixed.

[Electron](main.mjs) serves the five [local resources](resources.mjs)
under `sheet://local`. The renderer is sandboxed with context isolation.
It has no Node integration, preload bridge or direct file access.
The host blocks other destinations, popups, page navigation and permission
requests. The app ships as an example project without an installer.

## Test it

Inside this directory, run the following commands after setup. The browser
test uses a temporary loopback server. If Chromium is already installed,
set `CHROMIUM_PATH` to its executable and skip the browser download.

```sh
blasto check order.blasto
blasto test order.blasto
blasto test order.blasto --target wasm32-wasip1
npx playwright install chromium
npm test
npm run test:electron
```

On a headless Linux host with Xvfb and xauth, use
`xvfb-run -a npm run test:electron` for the last step. Both tests keep the
browser sandbox enabled and use temporary profiles.

[Chromium](test.mjs) exercises numeric limits, keyboard edits, local save
errors and recovery after a missing Wasm response. The
[Electron test](electron.test.mjs) checks the window's security settings,
runs the [same edits](exercise.mjs) and reopens the app to verify the
saved sheet survived a process restart.

## Compare JavaScript and Blasto in three browsers

How long does one total take when the sheet is already open? The
[comparison](benchmark.mjs) rebuilds the same persistent Wasm module as
the app. It runs the [six-row calculation](workload.mjs) in Chromium,
Firefox and WebKit. Each engine runs the plain JavaScript function and
the generated Blasto API on the same orders.

Use the toolchain and npm setup above. Electron is optional for this
comparison. In this directory install the Playwright browsers and save
the output to a new file. The comparison runs locally without opening
your saved sheet.

```sh
npx playwright install chromium firefox webkit
node benchmark.mjs > order-times.json
```

You can set `CHROMIUM_PATH`, `FIREFOX_PATH` or `WEBKIT_PATH` to a compatible
executable. Chromium needs its sandbox. Expect a JSON report with browser
versions, a Wasm digest, raw samples and median microseconds per order.

- Each batch covers 64 orders. It starts with the sample and its first
  edit. Every calculation must return the expected validity, line amounts,
  bunch count and total. Five extra cases cover empty, maximum and invalid
  orders before timing.
- After one warm-up sample per implementation, each of 12 pairs alternates
  which implementation runs first. A sample repeats whole batches for at
  least 30 milliseconds, so a faster version completes more orders.
- The times include checking the results. The Blasto API also validates
  and transfers records across the JavaScript and Wasm boundary. Both
  functions start with numeric cells. Timing excludes page load, compilation,
  parsing user input, painting and saving. This measures the cost of using
  these two implementations in a page. It cannot isolate arithmetic speed.

Compare results on the same idle machine and record the checkout revision.
Use [the tests](benchmark.test.mjs) to see how an incorrect total or a
misplaced line stops a run. The browser results do not establish native
Electron, Tauri or Safari performance.

## Check Wasm memory while editing

Does the same worksheet keep asking for more memory? Use the browser
setup above. Run this separate check from `examples/desktop-sheet`.

```sh
node benchmark.mjs --memory > order-memory.json
```

The [memory check](memory.mjs) builds the worksheet two ways. The app
reuses one Wasm instance. The other build creates a fresh instance for
each calculation. Each browser checks 64 orders, then repeats the batch
16 times. A wrong amount or an unexpected number of instances stops the
run. Look under `results` for `persistent` and `fresh` in each browser.

| Field | What it measures |
| --- | --- |
| `orders`, `warmupOrders` | Total orders and the first batch included in that total |
| `instances` | Wasm instances created during those calls |
| `initialBytes` | Size of the first instance’s linear memory at construction |
| `largestBytes` | Largest linear memory seen in any one instance after a call |
| `growthBytes` | Sum of increases across all calls, excluding the starting size of each instance |
| `growthAfterWarmupBytes` | Growth during the 1,024 orders after the first batch |

The test page counts instances by temporarily wrapping the WebAssembly
constructor. It reads the current memory buffer after each calculation.
A fresh instance starts its own count. Adding growth across many short
calls does not tell you how many bytes are live at once.

An unchanged buffer can still hold new allocations. This check cannot
establish a leak or measure the JavaScript heap, browser process or
desktop window. Use the [native allocation driver](../../benchmarks/allocations/README.md)
for individual heap requests in a command line program.
