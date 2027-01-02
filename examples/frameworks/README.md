# Plan the seating with React, Vue, Svelte or Next.js

Four guests fit in one row. Move the slider to five and the page shows **Two rows**.
All four apps call the same [Blasto function](../browser/client/rows.blasto) on your device.
The framework draws the controls and keeps track of the guest count. No AI or API server is involved.

**Source preview after 0.8.0.** Create a separate TypeScript app with [React](../../docs/language/cli.md#start-a-react-project), [Vue](../../docs/language/cli.md#start-a-vue-project), [Svelte](../../docs/language/cli.md#start-a-svelte-project) or [SolidJS](../../docs/language/cli.md#start-a-solidjs-project). Each app includes the local Vite plugin.

To check the generated projects after installing this example’s dependencies, set `BLASTO` to the absolute path of your source build. From this directory run `node react/starter.test.mjs chromium`, `node vue/starter.test.mjs chromium`, `node svelte/starter.test.mjs chromium` or `node solid/starter.test.mjs chromium`. Append `firefox webkit` to include those engines. The [shared test](starter.mjs) installs the generated project’s dependencies in a temporary folder. It checks the build, a type error, a missing Wasm file and a live edit.

For an [Angular app](../../docs/language/cli.md#start-an-angular-project), a [static Astro page](../../docs/language/cli.md#start-an-astro-project) or a [Nuxt project](../../docs/language/cli.md#start-a-nuxt-project), use Node.js 24.15 or newer in the 24.x series. Run [the Angular test](angular/starter.test.mjs) with `node angular/starter.test.mjs chromium firefox webkit`, [the Astro test](astro/starter.test.mjs) with `node astro/starter.test.mjs chromium firefox webkit` or [the Nuxt test](nuxt/starter.test.mjs) with `node nuxt/starter.test.mjs chromium firefox webkit`. All three [check](static-starter.mjs) the generated site, a missing Wasm file and recovery after a broken edit.

All seven generated framework projects [check live edits](static-starter.mjs) with a broken rule and a missing replacement Wasm file. The slider keeps working through both errors. Save a working rule and the warning disappears without a reload.

The tests also check what happens when the server leaves the first Wasm request unanswered. After eight seconds the page asks you to reload. Once the file is available again, reloading enables the slider.

For a [plain HTML page](../../docs/language/cli.md#choose-a-starter), run `node browser/starter.test.mjs chromium firefox webkit` with the same setup. The [test](browser/starter.test.mjs) checks **Try again** after a missing file and a stalled download. It uses the keyboard to move the slider after the file returns. The generated page itself needs no npm packages.

To calculate the rows on a Node.js server, try the [Next.js Server Component](#calculate-the-rows-on-the-server).

For typed props, server rendering and retry after a failed load, try the [React 18 and 19 hook and component factory](../../tools/react/README.md) with the same seating rule.

To build JSX and TSX components that import a calculation directly, try the [React Vite preset](../../tools/react/README.md#build-jsx-and-tsx-with-vite). Its production build checks props against the latest Blasto types.

## Start one app

Use Node.js 22.12 or later, npm, Rust 1.88 or later and the Blasto compiler.
From the top of this repository, build the compiler and put it on your path in Bash.

```sh
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
rustup target add wasm32-wasip1
cd examples/frameworks
npm ci --ignore-scripts
npm run react
```

Open the local address printed in the terminal. Press Ctrl+C to stop the app.
You can also set `BLASTO` to the full path of your compiler.

| To try | Run | Open the component |
| --- | --- | --- |
| React | `npm run react` | [Seating.jsx](react/Seating.jsx) |
| Vue | `npm run vue` | [Seating.vue](vue/Seating.vue) |
| Svelte | `npm run svelte` | [Seating.svelte](svelte/Seating.svelte) |
| Next.js | `npm run next` | [App Router page](next/app/page.jsx) using the React component |

## Change the rule

### Keep the guest count while editing

**Source preview after 0.8.0.** Stop the app. From `examples/frameworks`, run one of these commands.

| App | Command |
| --- | --- |
| [React](react/vite.live.mjs) | `npm run react:live` |
| [Vue](vue/vite.live.mjs) | `npm run vue:live` |
| [Svelte](svelte/vite.live.mjs) | `npm run svelte:live` |
| [Next.js with webpack](next/next.config.mjs) | `npm run next` |
| [Next.js with Turbopack](#edit-the-slider-with-turbopack) | `npm run next:turbo` |

Open the local address, focus the slider and press Right Arrow once. Five guests need **Two rows**.

Try a row with five seats. In [rows.blasto](../browser/client/rows.blasto), change `people <= 4` to `people <= 5` and change the expected result for `seating(5)` to `"One row"`. Save the file. The result changes to **One row** while the slider stays at five. Undo both edits and save to see **Two rows** again.

For React, Vue and Svelte, the [shared development configuration](vite.live.mjs) uses the [Vite plugin](../../tools/vite-plugin/README.md) to rebuild the rule on save. Each app draws the result again with the current guest count. If an edit fails to compile, the previous rule stays active. Fix the error and save again. A change to the function's input or result type can reload the page and reset the count. Keep development servers local and use trusted source files.

By default the Next.js client uses [webpack](next/seating.cjs) and Fast Refresh. It watches the seating rule and [local helpers](#edit-a-local-helper). A compile error opens the Next.js error panel. Fix the rule and save to continue. If you change the input or result type, stop and restart `npm run next` to rebuild the matching JavaScript loader. The [Server Component starter](#calculate-the-rows-on-the-server) also watches the rule during development.

Run `npm run test:live` with Chromium to start each app and check edits and recovery in [Vite](live.test.mjs) and [Next.js](next-live.test.mjs) on temporary copies. This check also runs in `npm test`. To repeat the same edits in all three browser engines, install the [compatibility test browsers](compat/README.md) and run the following from `examples/frameworks`.

```sh
node live.test.mjs chromium firefox webkit
node next-live.test.mjs chromium firefox webkit
```

Try the same edit in [Angular](../web-more/README.md#keep-the-guest-count-while-editing-in-angular), [Nuxt](../web-more/README.md#keep-the-guest-count-while-editing-in-nuxt), [SolidJS](../web-more/README.md#keep-the-guest-count-while-editing-in-solidjs) or [Astro](../web-more/README.md#keep-the-guest-count-while-editing-in-astro) from their shared npm project.

### Edit the slider with Turbopack

**Source preview after 0.8.0.** Start with a working rule. Stop the other app and run `npm run next:turbo` in `examples/frameworks`. Move the slider to five and [try the five-seat edit](#keep-the-guest-count-while-editing). The answer changes to **One row** without a page refresh. This also works when you [edit a local helper](#edit-a-local-helper).

Try changing `people <= 5` to `people <= missing`. The page shows `E0425` and keeps using the last working rule. Look in the terminal for details. A tab you open during the error shows **Unavailable** and disables the slider. Fix the name and save to update both tabs. If you change the input or result type, restart `npm run next:turbo` to rebuild the kit.

Only during Turbopack development does the [loader](next/seating.cjs) supply the new Wasm bytes or an error through [seating-preview.json](next/seating-preview.json). Leave that file set to `null`. The [static export](#export-the-nextjs-client-with-turbopack) serves a separate Wasm file.

### Rebuild the shared kit

For the regular `react`, `vue` and `svelte` commands, edit [rows.blasto](../browser/client/rows.blasto), update its tests and restart the app.
Each start, including `npm run next` and `npm run next:turbo`, compiles the rule into the ignored `kit/` folder.
[seating.js](seating.js) loads the module once per page in production. The literal
`new URL('./kit/program.wasm', import.meta.url)` lets Vite and webpack include the
file in production builds. Next.js can return a path starting with a slash, so
the loader resolves it against the page address. The components wait until they
mount before loading it.
This also lets Next.js render the initial page without fetching a browser asset on the server.

If the Wasm download stalls, the app gives it eight seconds. The slider stays
disabled and the page shows **Could not load seating.** Reload to try again
with four guests. A background tab or a slow compiler can delay the message.

Keep the Wasm file on the same origin as the page. The rule is public.
Keep secrets and final booking decisions on the server.

## Export the Next.js client with Turbopack

**Source preview after 0.8.0.** To serve the [slider](next/app/page.jsx) as static files, stop the development server. Use a compiler built from this checkout and the setup above. In `examples/frameworks`, run this command.

```sh
npm run build:next:turbo
```

Serve `next/out` over HTTP. Moving from four guests to five changes **One row** to **Two rows** in the browser. The [loader](seating.js) uses the Wasm file in the export. Keep the file on the same origin as the page.

To rebuild and [check the export](test.mjs) with Chromium, follow the [browser setup](#check-all-four-apps) and run `npm run test:next:turbo`. The test tries four guest counts and checks that a missing file disables the slider.

To see changes as you save, [start the live client](#edit-the-slider-with-turbopack). To calculate rows on the server instead, try the [Server Component](#calculate-the-rows-on-the-server).

## Calculate the rows on the server

**Source preview after 0.8.0.** Enter five guests and choose **Check rows**. The [Next.js page](next-server/app/page.jsx) returns **Two rows** in the HTML, even with JavaScript turned off in the browser. This separate starter uses the same [seating rule](../browser/client/rows.blasto).

After the setup above, run the following command in `examples/frameworks`.

```sh
npm run next-server
```

Open the local address printed in the terminal. Try `/?guests=4` and `/?guests=5`. The page reads the guest count on each request. It defaults to four when the parameter is missing. It accepts one digit from 1 to 8. A repeated or invalid value shows **Enter one number from 1 to 8.**

### Get the seating as JSON

Open `/api/seating?guests=5` on the same server. The [Route Handler](next-server/app/api/seating/route.js)
runs the [same check](next-server/app/seating.js) as the page. The Blasto
module stays on the Node.js server.

| Request | HTTP status | JSON body |
| --- | --- | --- |
| `GET /api/seating` | 200 | `{"guests":4,"rows":"One row"}` |
| `GET /api/seating?guests=5` | 200 | `{"guests":5,"rows":"Two rows"}` |
| `GET /api/seating?guests=5&guests=6` | 400 | `{"error":"Enter one number from 1 to 8."}` |

A missing or incomplete Wasm file on the first production load gives
HTTP 503 with `{"error":"Seating unavailable. Try again."}`. Retry the
same request after restoring the file. Each JSON reply asks clients to
skip caching with `Cache-Control: no-store`.

### Edit with Turbopack

**Source preview after 0.8.0.** Stop the other server first. To work on the [Server Component](next-server/app/page.jsx) with Turbopack, run this command in `examples/frameworks`.

```sh
npm run next-server:turbo
```

Open `/?guests=5` at the local address. Expect **Two rows**. Try the [edit below](#edit-the-server-rule) to change the answer without restarting the server. Both development commands use the same folder for generated files, so run one at a time.

The [Next.js configuration](next-server/next.config.mjs) includes the shared rule under `examples/browser/client` in Turbopack's project root. The [loader](next/seating.cjs) compiles that rule for the Node.js server during development. The client starter can [update the slider](#edit-the-slider-with-turbopack) or [export with Turbopack](#export-the-nextjs-client-with-turbopack).

### Edit the server rule

Leave the server running with `/?guests=5` open. In [rows.blasto](../browser/client/rows.blasto), change `people <= 4` to `people <= 5` and change the expected answer for `seating(5)` to `"One row"`. Save and refresh. Five guests now need **One row**. Undo both changes and refresh to see **Two rows** again. This also works with JavaScript turned off.

The development server listens on `127.0.0.1`. Both webpack and [Turbopack](#edit-with-turbopack) compile the edited rule and its local helpers on the server. A broken edit shows a compile error. Fix it and save again. If you change the input or result type, restart the same command (`npm run next-server` or `npm run next-server:turbo`) to regenerate the matching package. The [live test](next-live.test.mjs) checks HTML and React Server Component responses as the rule changes.

### Edit a local helper

Both Next.js starters watch the [rule folder](../browser/client/) and its subfolders in development. If you [split the calculation across files](../../docs/language/syntax.md#import-a-local-calculation), export `seating` from `rows.blasto` and import the helper there. Keep the public signature the same.

The [test](next-live.test.mjs) moves the comparison into `rules/space.blasto`. Changing four seats to five in that file alone gives five guests **One row**. The client keeps the slider at five. Refresh the server page to see the new answer. On the server, even removing the helper and restoring it works. Refresh after each save to see the import error and then the answer. A save anywhere in the rule folder can trigger a rebuild, so keep generated files outside it.

### Build the server app

For a production build, stop the development server and run these commands.

```sh
npm run build:server
npm run start:server -- --hostname 127.0.0.1
```

The [build script](build-kit.mjs) compiles the rule into a [private npm package](../../docs/language/cli.md#share-a-private-npm-package) in `next-server/node_modules/@tour/seating`. Nothing is published. The [server helper](next-server/app/seating.js) imports `server-only` so a Client Component cannot import it by mistake. Next.js [leaves the package for Node to load](next-server/next.config.mjs). Keep the package and its Wasm file together with the app. Production uses this package until you rebuild.

The server shares the compiled module and starts a fresh Wasm instance for each calculation. The helper runs synchronously once loaded. This example uses the Node.js runtime. The commands above use webpack. The Edge runtime and static export cannot run this server example. Use `npm run next` for the separate client app or [build its static export](#export-the-nextjs-client-with-turbopack).

### Build the server with Turbopack

**Source preview after 0.8.0.** To try the same Server Component with Next.js 16.5.3 and Turbopack, stop the other server first. Both builds write to `next-server/.next`. From `examples/frameworks`, run these commands.

```sh
npm run build:server:turbo
npm run start:server -- --hostname 127.0.0.1
```

Open `/?guests=5` at the local address. Expect **Two rows** even with JavaScript turned off. For live edits, use the [Turbopack development command](#edit-with-turbopack).

If you move the app, preserve the relative links inside `.next` and keep the [private package](#build-the-server-app) in the same place beside it. Otherwise the copy may still read the original app's seating rule. Keep the Node.js and Next.js dependencies available too.

Stop the server and run `npm run test:server:turbo` to rebuild and run the [three production checks](next-server/test.mjs). They check which files the browser receives, compare HTML with React Server Component responses and [retry a failed load](#retry-a-seating-check) in a separate copy. The checks ran on Linux. Other systems need support for creating symbolic links.

### Retry a seating check

**Source preview after 0.8.0.** You enter five guests and choose **Check rows**. If the production server cannot load the seating rule, the [form](next-server/app/page.jsx) keeps five in the box and shows **Seating unavailable. Try again.** After the server operator restores the matching `program.wasm`, choose **Check rows** again to see **Two rows**. This works with browser JavaScript turned off.

The [server helper](next-server/app/seating.js) retries on the next valid request. Once the rule loads, the server reuses it. A running process that already loaded the file can still answer if the file disappears. Keep the private package installed for new processes. Errors in the calculation and development build errors still surface separately.

To try this safely with webpack, run `npm run test:server`. For [Turbopack](#build-the-server-with-turbopack), run `npm run test:server:turbo`. The [production test](next-server/test.mjs) uses a temporary copy of the build. It removes the file from that copy, writes an incomplete file and then restores the original. See the [seating rules](../../spec/examples/next-seating.blastospec).

## Check all four apps

For keyboard, touch and recovery checks in Chromium, Firefox and WebKit, follow the [browser compatibility guide](compat/README.md). It also lists the checks that need Safari and physical devices.

```sh
npx playwright install chromium
npm test
```

If you already have Chromium, set `CHROMIUM_PATH` to its executable path and skip the install.
The test builds each app, serves its production files on the local machine and
checks one, four, five and eight guests in a headless browser. It also blocks
the Wasm request and checks that the page reports the problem and disables the slider.
Use `npm run build` to produce the three Vite `dist/` folders and the Next.js static export in `next/out/` without running Chromium.

The same test also builds the server starter and [checks the production responses](next-server/test.mjs) for concurrent requests, invalid inputs and React Server Component navigation. It checks that the server includes the Wasm package and the client assets omit it. To run just these checks without Chromium, use `npm run test:server`.

To check server edits with both bundlers and no browser, run the following command. The [two tests](next-live.test.mjs) use temporary copies and check both HTML and React Server Component responses.

```sh
node --test --test-name-pattern="updates HTML" next-live.test.mjs
```
