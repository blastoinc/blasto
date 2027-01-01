# Send just the calculation a page uses

Five tickets cost **$20**. The [page](example/page.mjs) imports the price rule from [tour.blasto](example/tour.blasto). It never prints a receipt or calculates an average, so the builder leaves both functions out of the downloaded program.

**Source preview after 0.8.0.** This local production builder supports one JavaScript entry and one Blasto source entry. It uses Rollup to find which allowed functions the page uses. Blasto builds those functions and the helpers they need. For development with TypeScript or framework components, use the [Vite plugin](../vite-plugin/README.md).

## Try the page

From the repository root, use Node 22.12 or later, Rust and Python 3. Choose a new output folder for each build.

```sh
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
rustup target add wasm32-wasip1
cd tools/browser-size
npm ci --ignore-scripts
node build.mjs example/page.mjs example/tour.blasto \
  --function price --function receipt --function average -o public
cp example/index.html public/
python3 -m http.server 4173 --bind 127.0.0.1 --directory public
```

Open [the page](http://127.0.0.1:4173/). Check that the price is $20. The build prints a JSON report. Here is one result.

```json
{"functions":["price"],"releaseBytes":77165,"wasmBytes":62000,"gzipBytes":25912}
```

The report counts the Wasm program only. `releaseBytes` measures the selected release build before removing symbols. `wasmBytes` is the size of the final file. `gzipBytes` estimates its compressed size using Node's gzip defaults. No compressed file is written. JavaScript and HTTP headers add to the total download.

The builder shares its [metadata removal code](../vite-plugin/strip.mjs) with the Vite plugin. Keep both folders in the checkout. A framework project can [remove the same metadata](../vite-plugin/README.md#reduce-the-wasm-download) during a Vite build. Choose the functions explicitly in the Vite config.

## Apply a size limit

Pass `--max-wasm-bytes 80000` to require an uncompressed Wasm file no larger than 80,000 bytes. If the budget fails, the build exits before creating the output directory. Choose a limit for your own toolchain. Use `BLASTO` to select an absolute compiler path.

- Use reviewed local `.js` and `.mjs` modules with static relative imports and explicit file extensions. The builder does not copy other assets or resolve npm packages. Copy your HTML separately and load `main.mjs` with a module script.
- Repeat `--function` for the public helpers your client may use. Keep server rules and secrets out of client code. Never rely on tree shaking for privacy.
- Prefer named imports. Rollup follows aliases and re-exports. Access through a dynamic key on a namespace can require the entire allowed set. Dynamic `import()` is unsupported.
- If no Blasto call remains, only `main.mjs` is written. Otherwise serve it with the generated `blasto.mjs` and `program.wasm` on the same origin. Use a browser that supports top-level `await`.
- The builder removes the optional `name` and `producers` sections, which reduces debugging information. It preserves the code and data sections, target features and the [browser signature](../../docs/language/cli.md#call-blasto-from-javascript). Use a normal browser build to investigate problems with symbol names.

## Check the measurements

Run `npx playwright install chromium` and `npm test` in this folder with the source compiler on your path. To reuse an installed Chromium, set `CHROMIUM_PATH` to its executable and skip the download.

The [tests](test.mjs) build the same source with three functions and with one. They compare all 256 possible inputs to `price`, check invalid calls and mismatched signatures, confirm the receipt text is absent and run the final page in Chromium. The table shows the sizes measured on Linux x86-64 with Rust 1.93.1 and Node 24.22.3.

| Wasm program | Bytes |
| --- | ---: |
| Release with price, receipt and average | 126,698 |
| Release with price only | 77,165 |
| Price only, with names and producer information removed | 62,000 |

The first file compressed to 58,491 bytes with gzip. The final file compressed to 25,912 bytes. Actual savings depend on the selected calculations and compiler.
