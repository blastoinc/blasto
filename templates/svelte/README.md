# Plan the seating with Svelte

Four guests need one row. Move the slider to five and the page shows two rows.

Use Node.js 22.12 or newer, npm and a Blasto compiler built from source after 0.8.0.
Put the compiler on PATH or set BLASTO to its absolute path for Vite.
Install the Rust target with `rustup target add wasm32-wasip1` if needed.

```sh
blasto test
npm ci --ignore-scripts
npm run dev
```

Open the local address Vite prints. Leave the slider at five.
In `src/main.blasto`, change `people <= 4` to `people <= 5` and
update the test for five to expect `"One row"`. Save the file.
The count stays at five and the answer changes to one row.
A change to the function signature can reload the page.

If an edit fails to compile or the new Wasm file fails to load, a warning
appears. Move the slider to try the last working rule. Fix the problem and
save again to clear the warning.

Stop the server with Ctrl+C. Run `blasto test` again, then `npm run build`.
Vite generates `src/main.d.blasto.ts` from your Blasto code and runs
`svelte-check` to check `src/App.svelte` before writing the site to `dist`.
Use `npm run preview` to try it locally. Keep the JavaScript and Wasm files together.

The project includes a local copy of the Blasto plugin in `blasto/`.
Keep that directory with the app. The first install needs registry access
or a populated npm cache. To remove optional debugging names from the Wasm
download, add `stripSymbols: true,` beside `modules` in `vite.config.mjs`.

On first load, the page gives the Wasm download eight seconds. If it fails, the slider
stays disabled. Fix the problem and reload to try again. To change the
limit, edit `loadTimeoutMs` in `vite.config.mjs` (milliseconds).
