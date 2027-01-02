# Plan the seating with Angular, Astro, SolidJS or Nuxt

Move the slider from four guests to five. The page changes from **One row** to **Two rows**. All four apps call the same [Blasto rule](../browser/client/rows.blasto) in the browser.

For an [Angular app](../../templates/angular/README.md) with live edits and a production build, run [`blasto create banquet --template angular`](../../docs/language/cli.md#start-an-angular-project) with a compiler built from source after 0.8.0.

For a [Nuxt app](../../templates/nuxt/README.md) with its own rule and lockfile, run [`blasto create meetup --template nuxt`](../../docs/language/cli.md#start-a-nuxt-project) with a compiler built from source after 0.8.0.

To create a separate Astro site with a compiler built from source after 0.8.0, run [`blasto create hall --template astro`](../../docs/language/cli.md#start-an-astro-project). The [starter](../../templates/astro/README.md) includes its own copy of the rule.

For a standalone TypeScript app, try [`blasto create picnic --template solid`](../../docs/language/cli.md#start-a-solidjs-project) with a compiler built from source after 0.8.0. The [SolidJS starter](../../templates/solid/README.md) includes its own Vite plugin and lockfile.

## Start an app

**Source preview after 0.8.0.** Use Node.js 24.15 or later in the 24.x series, npm and a Rust toolchain. From the repository root, build the compiler and install the pinned packages in this folder.

```sh
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
rustup target add wasm32-wasip1
cd examples/web-more
npm ci --ignore-scripts
npm run angular
```

Open the address printed by the development server. Stop it with Ctrl+C before switching apps. If your compiler is elsewhere, set `BLASTO` to its absolute path.

| App | Start | How the result changes |
| --- | --- | --- |
| [Angular](angular/src/main.ts) | `npm run angular` | A computed signal reads the guest count and calls the typed helper. |
| [Astro](astro/src/pages/index.astro) | `npm run astro` | A browser script listens for slider changes on the static page. |
| [SolidJS](solid/src/main.jsx) | `npm run solid` | Signals hold the loaded module and the guest count. |
| [Nuxt](nuxt/app/app.vue) | `npm run nuxt` | A static page loads the module after mounting and computes the result from Vue refs. |

Each start runs the [kit builder](../frameworks/build-kit.mjs) in this folder. It compiles the seating rule to WebAssembly and writes the JavaScript loader and TypeScript declarations to `kit/`. Restart the app after editing the rule. Treat everything in the browser build as public.

[Angular CLI](angular.json) copies `program.wasm` to the site root. The component resolves it against the page's base URL. Astro, SolidJS and Nuxt use Vite to bundle the Wasm file referenced by the loader. Serve the file on the same origin as the app. If the module cannot load, the slider stays disabled and the page shows **Could not load seating.**

## Keep the guest count while editing in Angular

From `examples/web-more`, run `npm run angular:live`. Move the slider to five. In [rows.blasto](../browser/client/rows.blasto), change `people <= 4` to `people <= 5` and update the test for five guests to expect `"One row"`. Save and check that the answer changes to **One row** with five guests still selected.

A typo displays an error. Correct the rule and save again to continue on the same page. Undo your edits when you finish. Changing the function signature can reload the page.

The [Vite preview](angular/vite.live.mjs) uses Angular’s runtime compiler for local development. It runs the [same component](angular/src/main.ts) as the Angular CLI. The [live entry](angular/src/live.js) updates the signal after a rule change. `npm run angular` and the production build still use the CLI and the [generated kit](angular/seating.ts). Use the preview only with trusted local code.

## Keep the guest count while editing in SolidJS

Stop the app and run `npm run solid:live` from `examples/web-more`. Focus the slider and press Right Arrow once. Five guests need **Two rows**.

In [rows.blasto](../browser/client/rows.blasto), change `people <= 4` to `people <= 5` and update the test for `seating(5)` to expect `"One row"`. Save the file. The answer changes to **One row** while the slider stays at five. Undo both changes and save again.

The [live configuration](solid/vite.live.mjs) uses the [Vite plugin](../../tools/vite-plugin/README.md#edit-a-calculation-without-losing-form-input). When the plugin swaps the rule, [SolidJS](solid/src/main.jsx) updates the display with the current guest count. A compile error leaves the last working rule available. Changing the function signature can reload the page and reset the slider. Keep this development server local and edit only trusted files.

## Keep the guest count while editing in Astro

From `examples/web-more`, run `npm run astro:live`. Open the local page and move the slider to five. Make the same [seating edit](../browser/client/rows.blasto) described above. The display changes from **Two rows** to **One row** without moving the slider.

Try typing `missing` in place of `5` in the comparison. The page shows a warning. You can still move the slider and use the last working rule. Look in the terminal for the compiler message. Undo the edits and save to clear the warning. If the first build fails, fix the source and reload. Changing a function signature can also reload the page.

A missing Wasm file during a live edit shows the same warning. Check the request in the browser’s Network panel. Restore the file and save again.

The [live server](astro/live.mjs) starts Astro on loopback with its development toolbar off. Vite serves the shared rule and the [page](astro/src/pages/index.astro) updates the answer after each edit. An ordinary `npm run astro` or production build uses the [generated kit](astro/seating.js). Keep the live server local and use trusted sources.

## Keep the guest count while editing in Nuxt

Run `npm run nuxt:live` from `examples/web-more`. The server sends a disabled slider and a loading message. After the browser loads the rule, move the slider to five. In [rows.blasto](../browser/client/rows.blasto), change `people <= 4` to `people <= 5` and update the test for five guests to expect `"One row"`. Save and check that five guests now need one row.

If you mistype a name, the page shows a warning and the slider still works. Check the terminal, undo your edits and save again. Five guests need two rows again. Fix a failed first build and reload the page. A signature change can also reload the page.

A missing Wasm file during a live edit shows the same warning. Check the request in the browser’s Network panel. Restore the file and save again.

The [local server](nuxt/live.mjs) adds the [Blasto plugin](../../tools/vite-plugin/README.md) to Nuxt’s browser build. The [Vue component](nuxt/app/app.vue) recalculates with the current guest count after an update. The ordinary `npm run nuxt` command and the static build still use the [generated kit](nuxt/seating.js). Keep the development server local and use trusted sources.

## Test the live previews

Use `npm run test:live` with Chromium to start Angular, SolidJS, Astro and Nuxt and [test edits on a temporary copy](../frameworks/compat/live.mjs). With the other browsers installed, use `node live.test.mjs chromium firefox webkit`. The [React, Vue and Svelte previews](../frameworks/README.md#keep-the-guest-count-while-editing) have their own npm project.

## Check production builds

```sh
npx playwright install chromium
npm test
```

With an existing Chromium installation, set `CHROMIUM_PATH` to its executable and skip the install. The [test](test.mjs) serves each production build on a temporary loopback port. It checks keyboard and touch interaction in Chromium. Both `npm test` and `npm run test:compat` also run the SolidJS live edit checks.

### Include Firefox and WebKit

Run these commands from `examples/web-more` after installing this folder's npm dependencies. The [shared checks](../frameworks/compat/seating.mjs) use the Playwright and Vite versions pinned here. You do not need to install the other starters.

```sh
npx playwright install chromium firefox webkit
npm run test:compat
```

With a current build, run `node test.mjs firefox webkit` to check only those engines. A missing browser fails the run. See the [browser requirements and manual checks](../frameworks/compat/README.md) for compatible executables, Safari and physical devices.

Each engine tries a desktop keyboard and a 390 × 844 touch viewport. The checks start with four guests and move to five, eight and one. They verify the label, slider value, row count, page width and same-origin Wasm load. Both an interrupted request and a 404 must show **Could not load seating.** and disable the slider. The desktop check also holds the Wasm download open. Each app starts an eight-second timer when it calls the loader. A timeout shows the same message. A background tab or a slow compiler can delay it. Restoring the file and reloading must show **One row** with four guests and a working slider.

Use `npm run build` to build without launching browsers. The static sites are in `angular/dist/browser/`, `astro/dist/`, `solid/dist/` and `nuxt/.output/public/`. Serve each folder at the root of its own site.

## Update the build tools

The npm overrides select patched versions of indirect build dependencies. Some cross a major version. Keep the lockfile with this example. When updating the starters, check `npm ci --ignore-scripts`, `npm audit` and all four builds with `npm test`. Remove an override when its parent accepts a patched version and the checks still pass.
