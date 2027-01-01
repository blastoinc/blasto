# Check the seating apps in several browsers

Move from four guests to five. Each app should change from **One row** to **Two rows**. A missing calculation should disable the slider. Restoring the file and reloading the page should enable it again.

## Run the browser checks

Use the [starter requirements](../README.md#start-one-app). This source preview uses the compiler built from this checkout. Run these commands from the repository root.

```sh
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
rustup target add wasm32-wasip1
cd examples/frameworks
npm ci --ignore-scripts
npx playwright install chromium firefox webkit
npm run build
node compat/check.mjs
```

The [check](check.mjs) starts local servers for the production output only. Rerun `npm run build` after changing any app or the Blasto rule. Keep the browser binaries and host libraries required by the pinned Playwright version installed. A missing engine fails the run.

To check just one engine, use `node compat/check.mjs firefox`, `node compat/check.mjs webkit` or `node compat/check.mjs chromium`. To reuse a compatible Chromium executable, set `CHROMIUM_PATH` to its path. The optional `FIREFOX_PATH` and `WEBKIT_PATH` overrides require matching Playwright builds. The regular Firefox and Safari executables do not have the required Playwright interfaces.

For React, Vue, Svelte and Next.js, each engine runs a desktop keyboard check and a touch check at 390 × 844 CSS pixels. Firefox uses a narrow viewport with touch enabled. Chromium and WebKit also use Playwright's mobile layout setting. Each check covers the guest counts 4, 5, 8 and 1, horizontal overflow, a single same-origin Wasm response, an interrupted request, an intercepted 404 and recovery on reload. The desktop check also holds a download open until the app reports the timeout after eight seconds. The slider must stay disabled until a successful reload.

The [same checks](seating.mjs) run against [Angular, Astro, SolidJS and Nuxt](../../web-more/README.md#include-firefox-and-webkit) from their own folder. Use the production output paths listed there when checking those apps manually.

## Check Safari and physical devices

For a Mac already set up for Safari automation, try the [desktop Safari runner](../safari/README.md). It checks the production builds of either group of four starters.

Playwright WebKit exercises an engine build. Safari and physical devices need separate checks. Record the commit, device, OS, browser version and result for each app.

1. Serve the static build from a trusted test host. Use `react/dist`, `vue/dist`, `svelte/dist` or `next/out` as the web root. Serve Wasm on the same origin with the `application/wasm` content type. Keep source files and other project files private.
2. Open the page in Safari on macOS, Safari on an iPhone or iPad, and Chrome or Firefox on Android. Check that the slider starts at four guests. Move to five, eight and one using the keyboard or a finger. Expect **Two rows**, **Two rows** and **One row** respectively. Check that the result fits in portrait and landscape.
3. In a separate test copy, omit the Wasm asset. Open the page with a fresh browser cache. Expect **Could not load seating.** and a disabled slider. Restore the file and reload. Confirm the slider works again.
