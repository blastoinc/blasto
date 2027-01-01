# Plan the seating

Four guests fit in one row. Five need two rows. This Next.js project runs
the Blasto calculation on the Node.js server for both the page and the JSON route.

Use the source preview after Blasto 0.8.0 with the compiler on PATH, Rust,
the `wasm32-wasip1` target, Node.js 22.12 or newer and npm.
Set `BLASTO` to an absolute compiler path to select another build for npm.

```sh
blasto test
npm ci --ignore-scripts
npm run dev
```

Expect four passing tests. Open the local address Next.js prints. Enter
**5** and press **Check rows**. The page shows **Two rows**.
Open `/api/seating?guests=5` to see `{"guests":5,"rows":"Two rows"}`.

## Change the rule

In `src/main.blasto`, change `people <= 4` to
`people <= 5` and update the test for five guests to expect `"One row"`.
Save and check the same page and JSON address again. Both now give **One row**.
Run `blasto test` again. Restore both edits to try the original rule.

Turbopack watches the Blasto file and local helpers under `src/`.
Fix any compile errors and save again. Restart the development server after
changing the function signature or reinstalling dependencies.

## Try a production build locally

Stop the development server first. Run these commands in this directory.

```sh
npm run build
npm start
```

The `blasto/build.mjs` script creates a private package under
`node_modules/@tour/seating` before development or production builds.
Keep that folder with the server. Rebuild after editing a rule or running
`npm ci`. The browser receives the result. It never needs the Wasm file.

The page and JSON route use the same helper in `app/seating.js`. Without a count they use four guests.
The API returns 400 for repeated counts or anything other than a single
digit from 1 to 8. If the production server cannot load the rule, the
API returns 503. Restore the kit and try again.
