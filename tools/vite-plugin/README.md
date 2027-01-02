# Use a Blasto function in Vite

Three tickets at $4 each cost $12. Import the calculation directly into a Vite 7 or 8 client module.

```js
import { price } from './price.blasto'

console.log(price(3)) // 12
```

**Source preview.** This plugin lives in the Blasto repository. Use Node.js 22.12+ and a local Blasto compiler with the `wasm32-wasip1` target. From the repository root, run the following in Bash.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
```

## Try it in a Vite project

Copy this folder into your project as `tools/vite-plugin`. The plugin uses Node's built-in modules and the project's Vite installation.

1. Save this as `src/price.blasto`.

   ```blasto
   export function price(count: u32): u32 {
       return count * 4;
   }

   function main(): void {
       console.log(price(3));
   }
   ```

   ```output
   12
   ```

2. Add the plugin to `vite.config.mjs`. Keep your existing React, Vue or Svelte plugin if you have one.

   ```js
   import { defineConfig } from 'vite'
   import blasto from './tools/vite-plugin/index.mjs'

   export default defineConfig({
     plugins: [
       blasto({ modules: { 'src/price.blasto': ['price'] } }),
     ],
   })
   ```

3. Save the following as `src/main.js`. Run `npm run dev` and open the browser console. You should see `12`. Change the multiplier to 5 in `price.blasto` and save. You should see `15`.

   ```js
   import { price } from './price.blasto'

   function showPrice() {
     console.log(price(3))
   }

   showPrice()
   if (import.meta.hot) import.meta.hot.on('vite:afterUpdate', showPrice)
   ```

4. Run `npm run build`. Vite places a hashed WebAssembly file beside the compiled JavaScript assets. Serve them from the same origin.

## Stop waiting for a stalled download

Add `loadTimeoutMs` to give each Wasm download a time limit. The [React preset](../react/README.md#add-the-preset-to-a-react-app) takes the same option.

```js
blasto({
  modules: { 'src/price.blasto': ['price'] },
  loadTimeoutMs: 8000,
})
```

Use a whole number from 1 to 2147483647 milliseconds. Omit the option for no plugin deadline. Use a current source compiler with [abort support](../../src/browser.mjs.template) and a browser with `AbortSignal.timeout`. The timer counts active time and can pause while the page is suspended.

In development and production, the timer starts when the browser calls `Blasto.load`. It can cancel the Wasm fetch and body read. It cannot interrupt compilation, but the loader discards a result that arrives after cancellation. The timer does not cover downloading the JavaScript or running your calculation.

A failed first load rejects the import. To show a message in your page, catch the error from a dynamic import as in the [React starter](../../templates/react/App.tsx). Reload the page to try again.

## Reduce the Wasm download

The [tour price](../browser-size/example/tour.blasto) gave the same answers for all 256 guest counts with a smaller download. To try this with your own app, build once and note the size of the `.wasm` file under `dist/assets`. Then enable `stripSymbols` in the plugin options and run `npm run build` again.

```js
blasto({
  modules: { 'src/price.blasto': ['price'] },
  stripSymbols: true,
})
```

The plugin removes the optional `name` and `producers` sections before Vite names the asset. It keeps the instructions, exported functions and Blasto browser signature. The savings depend on the compiler and the app. A file without those sections stays the same size.

Leave the option off to keep names for debugging. The development server always keeps the original module. The [React preset](../react/README.md#add-the-preset-to-a-react-app) accepts the same option. Choose only the functions your app needs in `modules`. For automatic selection from static imports on a plain JavaScript page, use the [Rollup example](../browser-size/README.md).

## Edit a calculation without losing form input

With Vite's hot module replacement enabled, editing a calculation or a local Blasto dependency updates the imported functions in place. Existing click handlers use the new calculation on their next call. A value you already displayed stays the same until you calculate it again. The example above calls `showPrice` after every Vite update. In a component, use your framework's usual state update to refresh a displayed result.

If an edit fails to compile, fix the error and save again. The last working calculation remains available in the meantime. If a successful edit changes the generated JavaScript adapter, the plugin reloads the page. This includes changes to the selected functions' input or result types, even a change from `u8` to `u16` where both use JavaScript numbers. Production builds call the generated functions directly.

[Astro](../../examples/web-more/README.md#keep-the-guest-count-while-editing-in-astro) can reload the page on the save after a compiler error. To show the error in the page, set `hotErrors: 'event'` in the plugin options. The default is `'overlay'`.

With `hotErrors: 'event'`, the page can keep using the last working functions when a live edit fails to compile or the replacement Wasm fails to load. For example, if the browser gets a 404 while you change the price, show a warning beside the old total. Restore the download and save again. The next compatible update clears the warning without resetting the form.

Listen on `window` for `blasto:error` on each failed edit and `blasto:recovered` on the first successful in-place replacement after a failure. Both events carry only the entry path relative to the Vite root in `event.detail`. Use it to choose which message to update if you import several modules. See the [Astro page](../../templates/astro/index.astro) for an example. Check the terminal for compiler errors and the browser’s Network panel for failed requests.

This option only affects browser development with hot updates enabled. It covers errors from `Blasto.load`, including timeouts. A failed JavaScript import can prevent that call entirely. Without a working module the import fails. Fix the problem and reload. Invalid production builds still fail.

Try a live edit in [React, Vue or Svelte](../../examples/frameworks/README.md#keep-the-guest-count-while-editing) or [SolidJS](../../examples/web-more/README.md#keep-the-guest-count-while-editing-in-solidjs).

## Check imports in TypeScript

To catch an error such as `price("three")`, use a source compiler that generates `blasto.d.mts`. Set `declarations: true` in the plugin options.

```js
blasto({
  modules: { 'src/price.blasto': ['price'] },
  declarations: true,
})
```

In TypeScript 5 or 6, set `moduleResolution` to `"bundler"` and enable `allowArbitraryExtensions`. Run `vite build` before `tsc --noEmit` on a fresh checkout. During development, open the page that imports the entry to generate its types.

When Vite loads `src/price.blasto`, the plugin writes `src/price.d.blasto.ts` beside it. This file describes the selected functions as direct imports. It keeps the compiler's types, including `bigint` and any nested record fields or read-only lists in your build.

Generation is off by default. You can keep your own declaration with that setting. If you opt in, the plugin updates its own unchanged files when signatures change. It refuses to replace a handwritten, edited or linked declaration. Move your file aside before opting in, or keep generation off. Remove a stale generated declaration yourself if you rename an entry or stop importing it.

## What the plugin does

- List trusted entry files relative to Vite's root and the functions to share. Additional names in the same array use one browser module. The compiler checks each named function. Keep secrets and permission checks on the server.
- The default command is `blasto`. Pass `compiler: '/absolute/path/to/blasto'` alongside `modules` to pick another executable.
- The plugin runs a release browser build in Vite's cache. It loads WebAssembly once using top-level `await`. After loading, calls return synchronously and can block the page. Use a modern browser and a client-side entry. Server-side rendering is unsupported.
- A change to a local `.blasto` file refreshes entries in that directory and its parents. Use the dev server only with reviewed projects on a trusted computer. Like other files under the Vite root, local source files may be available to anyone who can reach the dev server.

## Run the tests

For Vite 7, start in this directory with `blasto` on your path. Run `npm ci --ignore-scripts` followed by `npm test`. Set `BLASTO` to an absolute compiler path to override it. The tests start a loopback server, update a shared calculation and run the built JavaScript with an external Wasm asset. They also check direct imports in strict TypeScript, change a function signature and check that handwritten files are preserved.

Run `npx playwright install chromium` followed by `npm run test:hmr` for the browser check. Run as a regular user with the Chromium sandbox available. If you already have a compatible Chromium installation, set `CHROMIUM_PATH` to the executable and skip the download. The test changes an imported helper and its entry, checks that form input survives, recovers from a compile error, a missing Wasm file and a timeout, and checks that a type change causes a page reload.

Run `npm run test:standalone` with the current source compiler to check a plain Vite project that imports the generated `blasto.mjs` directly. This separate regression test verifies that Vite copies the Wasm file and that `Blasto.load()` finds the hashed asset without the plugin.

For Vite 8, use [the React compatibility check](../react/README.md#check-vite-8). It also runs the plugin tests above in a separate app.
