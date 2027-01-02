# Plan the seating

Four guests need one row. Move the slider to five and the page shows two rows.

Use Node.js 22.12 or newer, npm and a Blasto compiler built from source after 0.8.0.
Put the compiler on PATH or set BLASTO to its absolute path for Vite.
Install the Rust target with `rustup target add wasm32-wasip1` if needed.

```sh
blasto test
npm ci --ignore-scripts
npm run dev
```

Open the local address Vite prints. Keep the slider at five. In
`src/main.blasto`, change `people <= 4` to `people <= 5`.
Also change the test for five to expect `"One row"`. Save the file.
The count stays at five and the result changes to one row. An incompatible
signature change can reload the page.

If an edit fails to compile or the new Wasm file fails to load, a warning
appears. Move the slider to try the last working rule. Fix the problem and
save again to clear the warning.

Stop the server with Ctrl+C.

Run `blasto test` again to check all four cases. Run `npm run build` to
generate types for `src/App.tsx`, check them and build the site
in `dist`. Use `npm run preview` to try it locally. Keep the generated
JavaScript and Wasm files together. The page needs a modern browser.

The Vite plugin and React preset in `blasto/` came with the compiler.
Keep them with the project. The starter uses Vite 7. The plugin and preset
also work with Vite 8. Vite writes `src/main.d.blasto.ts` on first
load or build. Edit the calculation in `src/main.blasto` and let the
plugin update its types.

To reduce the Wasm download, add `stripSymbols: true,` beside `modules` in
`vite.config.mjs`. Run `npm run build` again. This drops optional names and
producer information from the built module. Leave it off for debugging.
The development server always keeps this information.

On first load, the page gives the Wasm download eight seconds. If it fails, the slider
stays disabled. Fix the problem and reload to try again. To change the
limit, edit `loadTimeoutMs` in `vite.config.mjs` (milliseconds).
