# Use a Blasto function in Vite

Three tickets at $4 each cost $12. Import the calculation directly into a Vite 7 client module.

```js
import { price } from './price.blasto'

console.log(price(3)) // 12
```

**Source preview.** This plugin lives in the Blasto repository. Use Node.js 22.12+ and a local Blasto compiler with the `wasm32-wasip1` target. From the repository root, run the following in Bash.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
```

## Try it in a Vite project

Copy this folder into your project as `tools/vite-plugin`. The plugin uses Node's built-in modules and the project's Vite installation.

1. Save this as `src/price.blasto`.

   ```blasto
   export function price(count: u32): u32 {
       return count * 4;
   }

   function main(): void {
       console.log(price(3));
   }
   ```

   ```output
   12
   ```

2. Add the plugin to `vite.config.mjs`. Keep your existing React, Vue or Svelte plugin if you have one.

   ```js
   import { defineConfig } from 'vite'
   import blasto from './tools/vite-plugin/index.mjs'

   export default defineConfig({
     plugins: [
       blasto({ modules: { 'src/price.blasto': ['price'] } }),
     ],
   })
   ```

3. Paste the import and call from the top of this page into `src/main.js`. Run `npm run dev` and open the browser console. Change the multiplier to 5 and save. The page should print 15.
4. Run `npm run build`. Vite places a hashed WebAssembly file beside the compiled JavaScript assets. Serve them from the same origin.

For TypeScript 5, enable `allowArbitraryExtensions` with `moduleResolution: "bundler"` and add a declaration next to the entry as `src/price.d.blasto.ts`.

```ts
export declare function price(count: number): number
```

Keep the declaration in sync with your function. A declaration for the generated `blasto.mjs` module describes a different import shape.

## What the plugin does

- List trusted entry files relative to Vite's root and the functions to share. Additional names in the same array use one browser module. The compiler checks each named function. Keep secrets and permission checks on the server.
- The default command is `blasto`. Pass `compiler: '/absolute/path/to/blasto'` alongside `modules` to pick another executable.
- The plugin runs a release browser build in Vite's cache. It loads WebAssembly once using top-level `await`. After loading, calls return synchronously and can block the page. Use a modern browser and a client-side entry. Server-side rendering is unsupported.
- A change to a local `.blasto` file refreshes entries in that directory and its parents. Use the dev server only with reviewed projects on a trusted computer. Like other files under the Vite root, local source files may be available to anyone who can reach the dev server.

## Run the tests

From this directory with `blasto` on your path, run `npm ci` followed by `npm test`. Set `BLASTO` to an absolute compiler path to override it. The tests start a loopback server, update a shared calculation and run the built JavaScript with an external Wasm asset.

Run `npm run test:standalone` with the current source compiler to check a plain Vite project that imports the generated `blasto.mjs` directly. This separate regression test verifies that Vite copies the Wasm file and that `Blasto.load()` finds the hashed asset without the plugin.
