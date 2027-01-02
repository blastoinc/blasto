# Plan the seating with Angular

Four guests fit in one row. Move the slider to five to see **Two rows**.
The browser runs the calculation and Angular displays the result.

Use Node.js 24.15 or newer in the 24.x series, npm and a Blasto compiler
built from source after 0.8.0. Put the compiler on PATH or set BLASTO to
its absolute path. Install the Rust target with `rustup target add wasm32-wasip1`
if needed. The first npm install needs registry access or a populated cache.

```sh
blasto test
npm ci --ignore-scripts
npm run dev
```

Open the local address Vite prints. Leave the slider at five.
In `src/main.blasto`, change `people <= 4` to `people <= 5` and change
the test for five to expect `"One row"`. Save the file. The answer changes
to one row while the slider stays at five.

If a rule fails to compile or its Wasm file fails to load during a live edit,
you see a warning. The slider keeps using the last working rule. Save a valid
rule again to retry the update and clear the warning.
A change to the function signature can reload
the page. If the initial Wasm download stalls, the slider stays disabled.
After eight seconds the page asks you to reload. Fix the error and try again.

Stop the server with Ctrl+C. Run `blasto test` again and then `npm run build`.
The build generates `src/main.d.blasto.ts` and a browser kit under `.angular/blasto/`.
If your editor reports a missing kit in `src/seating.ts`, run this build once.
The Angular CLI checks the component and its template, then writes the
site to `dist/browser/`. Use `npm run preview` after a successful build.
Keep `program.wasm` beside `index.html`.

Use the npm commands so the right loader runs. Vite uses `src/live-seating.js`
for live edits. The Angular build uses `src/seating.ts` and sets the same eight-second
limit as `loadTimeoutMs` in `vite.config.mjs`. To change the limit, edit both files. Keep the local plugin and build script in `blasto/`.
