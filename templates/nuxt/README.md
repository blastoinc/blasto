# Plan the seating with Nuxt

Four guests fit in one row. Move the slider to five to see **Two rows**.
Nuxt creates a static page with a disabled slider. The browser loads
the calculation and enables the slider.

Use Node.js 24.15 or newer in the 24.x series, npm and a Blasto compiler
built from source after 0.8.0. Put the compiler on PATH or set BLASTO to
its absolute path. Install the Rust target with `rustup target add wasm32-wasip1`
if needed. The first npm install needs registry access or a populated cache.

```sh
blasto test
npm ci --ignore-scripts
npm run dev
```

Open the local address Nuxt prints. Leave the slider at five.
In `src/main.blasto`, change `people <= 4` to `people <= 5` and change
the test for five to expect `"One row"`. Save the file. The answer changes
to one row while the slider stays at five.

If a rule fails to compile or its Wasm file fails to load during a live edit,
you see a warning. The slider keeps using the last working rule. Save a valid
rule again to retry the update and clear the warning.
A change to the function signature can reload
the page.

On first load, the page gives the Wasm download eight seconds. If it fails, the slider
stays disabled. Fix the problem and reload to try again. To change the
limit, edit `loadTimeoutMs` in `nuxt.config.ts` (milliseconds).

Stop the server with Ctrl+C. Run `blasto test` again and then `npm run build`.
Nuxt writes the site to `.output/public/`. The `vue-tsc` command checks
`app/app.vue` against the generated `src/main.d.blasto.ts`.
Run `npm run preview` after both steps succeed. Keep the JavaScript and Wasm
files together.

The project includes the local Vite plugin in `blasto/`. To omit optional
debugging names from the Wasm file, add `stripSymbols: true,` beside
`modules` in `nuxt.config.ts`.
