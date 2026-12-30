# Plan the seating with React, Vue, Svelte or Next.js

Four guests fit in one row. Move the slider to five and the page shows **Two rows**.
All four apps call the same [Blasto function](../browser/client/rows.blasto) on your device.
The framework draws the controls and keeps track of the guest count. No AI or API server is involved.

For typed props, server rendering and retry after a failed load, try the [React 19 hook and component factory](../../tools/react/README.md) with the same seating rule.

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

Edit [rows.blasto](../browser/client/rows.blasto), update its tests and restart the app.
Each start compiles the rule into the ignored `kit/` folder.
[seating.js](seating.js) loads the module once per page. The literal
`new URL('./kit/program.wasm', import.meta.url)` lets Vite and webpack include the
file in production builds. Next.js can return a path starting with a slash, so
the loader resolves it against the page address. The components wait until they
mount before loading it.
This also lets Next.js render the initial page without fetching a browser asset on the server.

Keep the Wasm file on the same origin as the page. The rule is public.
Keep secrets and final booking decisions on the server.

## Check all four apps

```sh
npx playwright install chromium
npm test
```

If you already have Chromium, set `CHROMIUM_PATH` to its executable path and skip the install.
The test builds each app, serves its production files on the local machine and
checks one, four, five and eight guests in a headless browser. It also blocks
the Wasm request and checks that the page reports the problem and disables the slider.
Use `npm run build` to produce the three Vite `dist/` folders and the Next.js static export in `next/out/` without running Chromium.
