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
