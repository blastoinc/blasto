# Edit a flower order with Tauri 2

Change **B1** from 6 to 9 and press **Enter**. The [shared worksheet](../README.md)
should change from 33 bunches at **$324.50** to 36 at **$368.00**.
Choose **Save sheet** and reopen the app to continue.

This is a source preview after Blasto 0.8.0. The Tauri configuration, Rust
navigation rules and staged worksheet have automated checks. The Linux
x86-64 debug and unsigned release builds ran offline with WebKitGTK
4.1 under Xvfb. Both restored the edited sheet after a restart. Repeat
the native checks on Windows and macOS before shipping.

## Prepare the host

Use Node 24.15 or newer with npm, Rust 1.92 or newer with Cargo, a native
linker and the [Tauri 2 desktop prerequisites](https://v2.tauri.app/start/prerequisites/).
Use a current system webview with WebAssembly support.

- **Linux** requires a graphical session and WebKitGTK 4.1, GTK 3 and
  librsvg development files. On Debian, check for `libwebkit2gtk-4.1-dev`,
  `libgtk-3-dev`, `librsvg2-dev`, `build-essential`, `pkg-config`,
  `libssl-dev`, `libayatana-appindicator3-dev` and `libxdo-dev`.
- **macOS** requires Xcode Command Line Tools and the system WebKit.
- **Windows** requires the MSVC Rust toolchain, Visual Studio Build Tools
  with Desktop development with C++, the Windows SDK and WebView2.

From the repository root, in a POSIX shell, run the following commands.
On Windows set `BLASTO` to the absolute path to `target\release\blasto.exe`
instead of exporting the path shown below.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
export BLASTO="$PWD/target/release/blasto"
cd examples/desktop-sheet/tauri
npm ci --ignore-scripts
npm run info
npm start
```

Setup and the first native build download dependencies. The window uses
local assets and runs offline. Restart after source edits. To compile an
unsigned standalone executable for the current host, run `npm run build`.
Look for `stemline-sheet` in `src-tauri/target/release/` with a `.exe`
extension on Windows. No installer is created.

## What runs locally

- Both launch and build call `npm run assets`. It compiles
  [order.blasto](../order.blasto) to a persistent browser module, stages the
  adapter and Wasm alongside the original HTML, CSS and JavaScript, and
  derives the window icon from the flower in the page. The build stops if
  `dist/` contains unrelated files.
- [Tauri](src-tauri/tauri.conf.json) embeds those five assets. There is
  no dev server, plugin, app command or shell or filesystem permission.
  The CSP allows same-origin scripts, styles and fetches plus Wasm compilation.
  The [host](src-tauri/src/main.rs) denies pop-ups and restricts navigation
  to the worksheet on the local Tauri origin.
- Saving replaces one unencrypted sheet in the webview's local storage.
  This app has a separate profile from the Electron example. Use sample
  data only. Restoring the sample changes the open sheet until you save.

## Check the worksheet

Run these commands from this directory. Skip the Chromium download if
`CHROMIUM_PATH` points to an installed Chromium executable.

```sh
npm exec -- playwright install chromium
npm test
```

The tests check the staged files, compile the navigation rules with
`rustc --test` and serve the actual `dist/` files under the configured CSP
on temporary loopback HTTP. Sandboxed Chromium checks keyboard edits,
invalid prices, safe display of markup, persistence across a browser
restart and recovery from a missing Wasm response. These checks run
without the native Tauri libraries.

For native verification, run `npm start` on each target, confirm the
opening total, try **8.999** in **C2** and check that saving is disabled.
Press **Esc**, make the B1 edit above, save, quit and reopen. Confirm the
**$368.00** total persists. Repeat with the executable from `npm run build`
while offline. This also checks the system webview, custom URL scheme,
packaged CSP and local storage.

### Run the Linux window check

On Linux x86-64, use a trusted executable from the build above. The
[window check](check-linux.py) needs Python 3.10 or newer with PyGObject,
GTK 3, AT-SPI 2, Xvfb, xauth, xdotool, a D-Bus session launcher and GNU timeout.
On Debian, check for `python3-gi`, `gir1.2-gtk-3.0`, `gir1.2-atspi-2.0`,
`at-spi2-core`, `xvfb`, `xauth`, `xdotool`, `dbus-daemon` and `coreutils`.

```sh
/usr/bin/python3 -I check-linux.py src-tauri/target/release/stemline-sheet
```

If you set `CARGO_TARGET_DIR`, use the executable in its `release`
directory. You can also pass the path to a debug build.

The check uses a virtual display with its own clipboard, a private D-Bus
session and a temporary home. It sends **Ctrl+V** to the native window
and reads all 18 inputs and the Save button through the accessibility
interface. Four launches share the same temporary profile.

1. Paste [two rows](../README.md#paste-several-cells) with a last price of
   `4.505`. The warning names C2. Every cell stays the same. Change B1 to
   9, type an invalid C2 price, check that saving is disabled, press
   **Esc** and save the **$368.00** order.
2. Reopen it. Paste the two rows with the correct price of `4.50`. Check
   for **24 bunches** at **$193.00** and close without saving.
3. Expect **$368.00** again. Repeat the paste and press **Ctrl+S**.
4. Expect the saved **$193.00** order, including both new prices.

The check leaves your normal sheet and clipboard alone. Use an offline
host to verify that the window works without a network connection.
