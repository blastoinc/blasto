# Plan the seating with Astro

Four guests fit in one row. Move the slider to five to see **Two rows**.
The browser runs the calculation on a static Astro page.

Use Node.js 24.15 or newer in the 24.x series, npm and a Blasto compiler
built from source after 0.8.0. Put the compiler on PATH or set BLASTO to
its absolute path. Install the Rust target with `rustup target add wasm32-wasip1`
if needed. The first npm install needs registry access or a populated cache.

```sh
blasto test
npm ci --ignore-scripts
npm run dev
```

Open the local address Astro prints. Leave the slider at five.
In `src/main.blasto`, change `people <= 4` to `people <= 5` and change
the test for five to expect `"One row"`. Save the file. The answer changes
to one row while the slider stays at five.

A broken edit shows a warning and keeps the last working calculation.
Fix the rule and save again. A change to the function signature can reload
the page.

The page gives the Wasm download eight seconds. If it fails, the slider
stays disabled. Fix the problem and reload to try again. To change the
limit, edit `loadTimeoutMs` in `astro.config.mjs` (milliseconds).

Stop the server with Ctrl+C. Run `blasto test` again and then `npm run build`.
Astro writes the site to `dist/`. TypeScript checks `src/seating.ts` against
the generated `src/main.d.blasto.ts`. Use `npm run preview` only after both
steps succeed. Keep the JavaScript and Wasm files together.

The project includes the local Vite plugin in `blasto/`. To omit optional
debugging names from the Wasm file, add `stripSymbols: true,` beside
`modules` in `astro.config.mjs`.
