# Compiler commands

Use [Blasto 0.7.0](README.md) unless a section calls for a source preview. Make a project called `hello`. Check the tools, check the code, then run it.

```sh
blasto --version
blasto doctor
blasto new hello
blasto check hello/src/main.blasto --json
blasto run hello/src/main.blasto
```

The check prints `{"ok":true}`. The program prints `Hello, Blasto!`. Use a new directory name each time. Inside the project, `blasto run` defaults to `src/main.blasto`.

**Source preview.** Give the entry file to `check`, `test`, `run`, `doc`, `build` or `serve` when you [share a calculation between files](syntax.md#import-a-local-calculation) or [import a package](packages.md). Blasto checks the local files together. In JSON, use the reported `file` to interpret a line number. Repair, change comparison and reading prompts still work on one file at a time. Use `--pkg-cache` to choose the package cache, or `--pkg-offline` to reuse `blasto.lock` without a download.

## Lower the loop limit

**Source preview.** The staircase example needs three turns to count six blocks. From the repository root, try the same limit in a test, a run and a build.

```sh
blasto test examples/steps.blasto --loop-limit 3
blasto run examples/steps.blasto --loop-limit 3
blasto build examples/steps.blasto --loop-limit 3 -o target/steps
```

Both tests pass. The run prints `6`. The built program uses the same limit each time it starts. Try `--loop-limit 2` on the run and the calculation stops on the third turn.

Use a whole number from 1 to 1000000. The default is 1000000. [Loops and helper calls share the allowance](syntax.md#loop-limits). Each test, browser call and web request starts with a full allowance. A WebSocket visit shares one allowance across messages. Use the same option with `blasto serve` to try a web limit locally. The option is unavailable with `--isolate` and `--live-hotfix`.

The limit counts loop iterations. Set separate host limits for time and memory. Recursion and work inside external libraries can still run for a long time.

## Pause a local program

**Source preview after 0.8.0.** In a trusted checkout, [pause a ticket sale](https://github.com/blastoinc/blasto/tree/main/tools/debugger). At the first prompt, enter `break 11 if guests === 3` and then `continue` to skip the two-ticket sale. Use `next` to step over the price calculation and `print total` to see 15. Inside a helper, `stack` shows the callers and `finish` runs to a stop in a caller. Inside a map loop, use both names from the entry. For example, [find the order for two teas](https://github.com/blastoinc/blasto/tree/main/tools/debugger#find-the-order-for-two-teas) with `break 6 if count === 2` and `print name` after continuing. The debugger uses a temporary native build. It supports small synchronous CLI files without imports or standard input.

To [stop once in a loop](../../tools/debugger/README.md#stop-once-in-a-loop), enter `tbreak 11` followed by `continue` in the ticket example. The first sale pauses with two guests. Enter `continue` again to print both totals. A condition such as `tbreak 11 if guests === 3` waits for the first match.

To [stop when a sale goes over 10](../../tools/debugger/README.md#stop-when-a-sale-goes-over-10), start a fresh session and enter `break 12 if total > 10` followed by `continue`. The first sale prints 10. At the pause, `print total` shows 15. Use `<`, `<=`, `>` or `>=` with a whole number. Use `===` for equality.

To [compare two names](../../tools/debugger/README.md#compare-guests-with-the-seats-left), run the debugger on [the seat count](../../tools/debugger/seats.blasto). Enter `break 5 if guests > seats` and then `continue`. It pauses when three guests have only two seats left. Both names must be visible at the chosen line.

To [catch any total above or below 10](../../tools/debugger/README.md#stop-when-a-total-differs-from-10), use `break 12 if total !== 10`. The debugger compares values of the same kind. To [stop for a drink by name](../../tools/debugger/README.md#stop-for-a-drink-by-name), use `break 6 if name === "Tea"` in the tea orders example. Keep the quotes and spaces shown by `print`. Both `===` and `!==` distinguish text from numbers and Booleans.

## Choose a starter

**Source preview after 0.8.0.** Run `blasto create` or `blasto new` to start a project. Both commands refuse to replace an existing directory. Try a seating app in a new folder with the source compiler on your PATH.

```sh
rustup target add wasm32-wasip1
blasto create seating --template browser
cd seating
blasto test
blasto build src/main.blasto --emit=browser --function seating --release -o public/kit
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Expect four passing tests. Open the [local page](http://127.0.0.1:8000/) and move the slider. Five guests need **Two rows**. Stop the server with Ctrl+C.

The [page](../../templates/browser/public/index.html) keeps the slider disabled until the calculation loads. If the Wasm download fails or stalls for eight seconds, choose **Try again**. After a successful retry, use the arrow keys to change the count. If the JavaScript file is missing, restore the kit and reload the page.

**Source preview.** Build with `cargo build --release --locked` and put the checkout’s `target/release` directory first on your PATH. Make a cafe API and check that two cups cost 500 cents.

```sh
blasto new --list-templates
blasto new my-app --template api
cd my-app
blasto check
blasto test
blasto run
```

Expect two passing tests and then `500`. Run `blasto serve` to try the JSON routes at `/` and `/total?cups=2`. Without `--template`, you still get the Hello program.

| Starter | What to try inside the new folder |
| --- | --- |
| `react` | [Change a seating rule](#start-a-react-project) while keeping the slider at five. |
| `vue` | [Edit a Vue planner](#start-a-vue-project) and check the component against the Blasto types. |
| `svelte` | [Build a Svelte planner](#start-a-svelte-project) and change the seating rule while the app is open. |
| `next` | [Start a Next.js project](#start-a-nextjs-project) that runs the same rule for a page and a JSON API. |
| `angular` | [Start an Angular project](#start-an-angular-project) and update a signal with a Blasto calculation. |
| `nuxt` | [Start a Nuxt project](#start-a-nuxt-project) with a Vue component on a static page. |
| `astro` | [Start an Astro project](#start-an-astro-project) with a static page and a calculation in the browser. |
| `solid` | [Start a SolidJS project](#start-a-solidjs-project) and check a TSX component against the Blasto rule. |
| `browser` | Move the guest slider from four to five. The result changes from **One row** to **Two rows**. |
| `api` | Change the price per cup and update the test. |
| `worker` | Install the `wasm32-wasip1` Rust target. Follow the build command in `wrangler.toml` with a fresh output folder, then run `wrangler dev --local`. |
| `cli` | Run `blasto run -- Ada` to print a greeting and the current time. With no argument it uses `GUEST` or “friend”. |
| `cgi` | Build with `blasto build src/main.blasto -o hello.cgi` for a page with an HTML header. With `--emit=cgi`, the GET route returns the escaped page in a JSON field named `html`. |
| `chat` | Print messages for two rooms. An empty room name selects the lobby. |
| `cron` | Schedule the executable with your own scheduler. Each run logs the time and a heartbeat. Set `JOB_CONFIG` to `{"task":"report"}` to change the label. |

With a source build after 0.8.0, the React, Vue, Svelte, SolidJS, Angular, Nuxt and Astro starters give the Wasm download eight seconds. If it stalls, the slider stays disabled and the page asks you to reload. To change the limit, see the [Vite option](../../tools/vite-plugin/README.md#stop-waiting-for-a-stalled-download) and the starter’s README.

From the repository root, run `node playground/server.mjs` to [try trusted examples locally](https://github.com/blastoinc/blasto/tree/main/playground). With a source build after 0.8.0, **Format** shows a copy and **Lint** reports layout issues. Both keep the draft unchanged. For a terminal session, run `node playground/repl.mjs` to [try an expression](https://github.com/blastoinc/blasto/tree/main/playground#try-an-expression-in-a-terminal). Use `:undo` to remove the last entry and `:redo` to [restore it](https://github.com/blastoinc/blasto/tree/main/playground#restore-a-line-you-removed) without running it. Use `:format` to preview the saved program, `:lint` to check its layout or `:lint --unused` to include [unused names](#find-a-missed-discount). These commands leave the program unchanged and do not run it. If a multiline entry exceeds 32 KiB, [finish discarding it](https://github.com/blastoinc/blasto/tree/main/playground#recover-from-a-long-paste) with `:end` or `:cancel`. Programs run with your computer’s permissions. The terminal repeats saved statements on every run.

### Start a React project

**Source preview after 0.8.0.** Use Node.js 22.12 or newer and npm. Build the compiler with `cargo build --release --locked` and put the checkout’s `target/release` directory first on PATH.

```sh
rustup target add wasm32-wasip1
blasto create planner --template react
cd planner
blasto test
npm ci --ignore-scripts
npm run dev
```

Expect four passing tests. Open the local address Vite prints. Move the slider to five guests and expect **Two rows**. In `src/main.blasto`, change `people <= 4` to `people <= 5` and update the test for five to expect `"One row"`. Save the file. The result changes to **One row** with the guest count still at five. A change to the function signature can reload the page.

If an edit fails to compile or the new Wasm download fails, the slider keeps using the last working rule. Fix the problem and save again to clear the warning.

Stop the server with Ctrl+C. Run `blasto test` and then `npm run build`. The build generates `src/main.d.blasto.ts`, checks the React component and writes the site to `dist`. Use `npm run preview` to try that build locally. Keep the Wasm file with the other assets.

The starter pins Vite 7. The included [plugin](../../tools/vite-plugin/README.md) and preset also support Vite 8. Creation writes local files only. The first npm install needs registry access or a populated cache. The project includes a copy of the [React preset](../../tools/react/README.md#build-jsx-and-tsx-with-vite) and Vite plugin in `blasto/`. Keep that directory with the app. The installed CLI does not update those copies. To use a different compiler for Vite, set `BLASTO` to its absolute path.

### Start a Vue project

**Source preview after 0.8.0.** Create a Vue 3 and TypeScript app with one seating rule. Use Node.js 22.12 or newer and npm. Build the compiler with `cargo build --release --locked` and put the checkout’s `target/release` directory first on PATH.

```sh
rustup target add wasm32-wasip1
blasto create workshop --template vue
cd workshop
blasto test
npm ci --ignore-scripts
npm run dev
```

Expect four passing tests. Open the local address Vite prints and move the slider to five. The page shows **Two rows**. In `src/main.blasto`, change `people <= 4` to `people <= 5`. Update the test for five to expect `"One row"` and save. The answer becomes **One row** and the count stays at five. Changing a function signature can reload the page.

If an edit fails to compile or the new Wasm download fails, the slider keeps using the last working rule. Fix the problem and save again to clear the warning.

Stop the server with Ctrl+C. Run `blasto test` and `npm run build`. Vite generates `src/main.d.blasto.ts` and `vue-tsc` checks the [Vue component](../../templates/vue/App.vue) before Vite writes the site. Try passing `"five"` instead of `guests` to `kit.seating`. The build should report that the rule expects a number. Undo the edit and build again. Use `npm run preview` to try the site in `dist`.

The starter pins Vite 7. Keep the bundled [Blasto plugin](../../tools/vite-plugin/README.md) in `blasto/` with the project. Creation writes local files only. The first npm install needs registry access or a populated cache. To use another Blasto compiler for Vite, set `BLASTO` to its absolute path.

### Start a Svelte project

**Source preview after 0.8.0.** Five guests need two rows. Change the seats per row in Blasto and see the answer change in Svelte. Use Node.js 22.12 or newer and npm. Build with `cargo build --release --locked` and put the checkout’s `target/release` directory first on PATH.

```sh
rustup target add wasm32-wasip1
blasto create studio --template svelte
cd studio
blasto test
npm ci --ignore-scripts
npm run dev
```

Expect four passing tests. At the local address Vite prints, move the slider to five guests. In `src/main.blasto`, change `people <= 4` to `people <= 5` and update the test for five to expect `"One row"`. Save both edits together. The count stays at five and **Two rows** becomes **One row**. Changing the function signature can reload the page.

If an edit fails to compile or the new Wasm download fails, the slider keeps using the last working rule. Fix the problem and save again to clear the warning.

Stop the server with Ctrl+C. Run `blasto test` and `npm run build`. The [build](../../templates/svelte/vite.config.mjs) generates `src/main.d.blasto.ts` before `svelte-check` checks the [component](../../templates/svelte/App.svelte). Passing `"five"` to `kit.seating` should fail the build because the rule expects a number. Keep the JavaScript and Wasm files together in `dist` and use `npm run preview` to try the site.

The starter uses Svelte 5, TypeScript and Vite 7. Keep the bundled plugin in `blasto/` with the project. Creation runs locally. The first npm install needs registry access or a populated cache. Set `BLASTO` to an absolute path to select another compiler for Vite.

### Start a Next.js project

**Source preview after 0.8.0.** Ask how many rows five guests need. The page and the API should both say **Two rows**. The Blasto rule runs on the Node.js server.

Use Node.js 22.12 or newer and npm. Build with `cargo build --release --locked` and put the checkout’s `target/release` directory first on PATH. The first install needs registry access or a populated npm cache.

```sh
rustup target add wasm32-wasip1
blasto create planner --template next
cd planner
blasto test
npm ci --ignore-scripts
npm run dev
```

Expect four passing tests. Open the local address Next.js prints, enter **5** and press **Check rows**. Open `/api/seating?guests=5` on the same server to see `{"guests":5,"rows":"Two rows"}`.

In `src/main.blasto`, change `people <= 4` to `people <= 5` and update the test for five to expect `"One row"`. Save both changes. Reload the page and the API. Both should say **One row**. Fix compile errors and save again. Restart the server after changing the function signature.

Stop the server with Ctrl+C. Run `blasto test`, `npm run build` and `npm start`. The [build script](../../templates/next/build.mjs) puts the Wasm and its loader together in `node_modules/@tour/seating`. Keep this folder with the server. Rebuild after reinstalling packages. The [starter guide](../../templates/next/README.md) covers invalid counts and a missing rule.

### Start a SolidJS project

**Source preview after 0.8.0.** Move the slider to five guests. The page shows **Two rows**. Change the rule to seat five in a row and SolidJS updates the answer without moving the slider.

Use Node.js 22.12 or newer and npm. Run `cargo build --release --locked` and put the checkout’s `target/release` directory first on PATH. The first install needs registry access or a populated npm cache.

```sh
rustup target add wasm32-wasip1
blasto create picnic --template solid
cd picnic
blasto test
npm ci --ignore-scripts
npm run dev
```

Expect four passing tests. Open the local address Vite prints and select five guests. In `src/main.blasto`, change `people <= 4` to `people <= 5` and update the test for five to expect `"One row"`. Save both edits together. The answer changes to **One row**. A signature change can reload the page.

If an edit fails to compile or the new Wasm download fails, the slider keeps using the last working rule. Fix the problem and save again to clear the warning.

Stop the server with Ctrl+C and run `blasto test` and `npm run build`. The [build](../../templates/solid/vite.config.mjs) generates `src/main.d.blasto.ts` before TypeScript checks [the component](../../templates/solid/App.tsx). Calling `kit.seating("five")` should fail because the rule expects a number. Keep the JavaScript and Wasm files together in `dist`. Try `npm run preview` to see the result locally.

### Start an Astro project

**Source preview after 0.8.0.** Four guests fit in one row. Move the slider to five to see **Two rows**. Astro builds a static page. Your browser runs the rule.

Use a Blasto compiler built from source on PATH, npm and Node.js 24.15 or newer in the 24.x series. Install the Rust target with `rustup target add wasm32-wasip1` if needed.

```sh
blasto create hall --template astro
cd hall
blasto test
npm ci --ignore-scripts
npm run dev
```

Open the local address Astro prints. Leave the slider at five. In [the rule](../../templates/browser/src/main.blasto), now at `src/main.blasto`, change `people <= 4` to `people <= 5`. Update the test for five to expect `"One row"`. Save the file. The answer changes to one row while the count stays at five. If the rule fails to compile or the new Wasm file fails to load, the [page](../../templates/astro/index.astro) warns you and keeps the last working rule. Fix the problem and save again.

Stop the server with Ctrl+C. Run `blasto test` again, then `npm run build`. Astro writes the site to `dist/` and generates `src/main.d.blasto.ts`. TypeScript then checks the [browser script](../../templates/astro/seating.ts). A string in place of the guest count should fail this check. Run `npm run preview` after a successful build. See the [starter guide](../../templates/astro/README.md) for setup and recovery.

### Start a Nuxt project

**Source preview after 0.8.0.** Open the page and move the slider to five guests. The answer changes from **One row** to **Two rows**. Nuxt builds the page in advance. The browser loads the rule and enables the slider.

Use a Blasto compiler built from source on PATH, npm and Node.js 24.15 or newer in the 24.x series. Install the Rust target with `rustup target add wasm32-wasip1` if needed.

```sh
blasto create meetup --template nuxt
cd meetup
blasto test
npm ci --ignore-scripts
npm run dev
```

Open the local address Nuxt prints. Leave the slider at five. In `src/main.blasto`, change `people <= 4` to `people <= 5` and update the test for five to expect `"One row"`. Save [the rule](../../templates/browser/src/main.blasto). The answer changes while the guest count stays at five. If the rule fails to compile or the new Wasm file fails to load, the slider keeps using the previous rule. Fix the problem and save again to clear the warning.

Stop the server with Ctrl+C. Run `blasto test` again and then `npm run build`. Nuxt writes the static site to `.output/public/`. The build checks [the Vue component](../../templates/nuxt/app.vue) against the generated `src/main.d.blasto.ts`. Run `npm run preview` after both steps pass. The [starter guide](../../templates/nuxt/README.md) covers setup and recovery.

### Start an Angular project

**Source preview after 0.8.0.** Four guests fit in one row. Move the slider to five and the [Angular component](../../templates/angular/main.ts) shows **Two rows**. A signal holds the count while you edit the rule.

Use a Blasto compiler built from source on PATH, npm and Node.js 24.15 or newer in the 24.x series. Install the Rust target with `rustup target add wasm32-wasip1` if needed.

```sh
blasto create banquet --template angular
cd banquet
blasto test
npm ci --ignore-scripts
npm run dev
```

Open the local address Vite prints. Leave the slider at five. In `src/main.blasto`, change `people <= 4` to `people <= 5` and update the test for five to expect `"One row"`. Save [the rule](../../templates/browser/src/main.blasto). The page now shows one row for five guests. If the rule fails to compile or the new Wasm file fails to load, the slider keeps using the previous rule. Fix the problem and save again to clear the warning.

Stop the server with Ctrl+C. Run `blasto test` again and then `npm run build`. The [build script](../../templates/angular/build.mjs) generates the browser kit and `src/main.d.blasto.ts`. The Angular CLI checks the component and its template. Run `npm run preview` after the build succeeds. Keep `program.wasm` beside `index.html` in `dist/browser/`. See the [starter guide](../../templates/angular/README.md) for the two loaders and how to recover from a failed download.

## Format a file and check its layout

**Source preview after 0.8.0.** Preview a copy or check a file without changing it.

```sh
cargo build --release --locked
target/release/blasto fmt examples/tickets.blasto
target/release/blasto fmt examples/tickets.blasto --check
target/release/blasto lint examples/tickets.blasto
```

The first command after the build prints the ticket program. The two checks finish quietly when the layout matches. If it differs they report line numbers and exit with status 1. Use a different filename when saving the output. A shell can truncate an input file if you redirect output to that same file.

The CLI uses four spaces per level of braces, brackets and parentheses. It trims trailing spaces and tabs and keeps line endings. Lines touching a multiline template stay intact. The editor's **Format Document** command uses its tab setting or one to eight spaces. Review the edit before saving.

To fix just one part, open [the ticket program](../../examples/tickets.blasto), move the `return` line to the left margin and select a word on that line. Choose **Format Selection**. The editor restores the indentation inside `seats` and leaves the other lines alone. It formats each line touched by the selection. Ending at the start of the next line leaves that line out. An empty selection makes no edit.

Use regular files up to 1 MiB. The formatter skips inline Rust, block comments, unfinished strings and unmatched delimiters. The CLI reports unsupported input and the editor offers no edits. Use `blasto check` for type and syntax errors. Layout checks do not resolve imports or run the program.

### Find a missed discount

**Source preview after 0.8.0.** The [discount example](../../examples/discount-price.blasto) subtracts 25 cents from 200 and prints `175`. Check for names that the calculation never uses.

```sh
target/release/blasto lint examples/discount-price.blasto --unused
target/release/blasto run examples/discount-price.blasto
```

Try changing the return line in a copy to `return cents;`. The program prints `200`. Plain `lint` still accepts the layout. With `--unused`, the compiler points to `discount` at line 2, column 28 and exits with status 1. The variable in `main` has the same name and is still in use.

- The extra check follows local variables, ordinary private helper inputs, callbacks and names in loops and patterns. It skips `_` and the inputs of `main`, routes, exported functions and dotted helpers.
- A reference counts even in a branch that never runs. An assignment, shorthand record field or use in `html.template` counts too. Plain text and comments do not count. Before removing a line, check whether you still need the call it makes. For example, a guard can check that JSON is valid without using the decoded list.
- Use `--unused` for one file without local or package imports. Both lint modes that check names parse the program without running or changing it. Check types with `blasto check` and verify the answer with `blasto test`.

## Find a missed cent in a helper

**Source preview after 0.8.0.** Two guests share a [USD 3.63 ticket](../../examples/calendar-money/README.md#split-the-ticket). Check the entry file and the calculations it imports.

```sh
target/release/blasto lint examples/calendar-money/split.blasto --project
target/release/blasto run examples/calendar-money/split.blasto -- USD 3.63 2
```

The check finishes quietly. The first guest pays the extra cent.

```text
USD 1.82
USD 1.81
```

Try a copy of the folder. In [shares.blasto](../../examples/calendar-money/shares.blasto), change `even + extra` to `even`. Both guests now pay USD 1.81. Run the check on the copied entry file. It points to the unused `extra` in `shares.blasto` at line 18, column 15 and exits with status 1.

- `--project` checks layout and unused names once per file. It follows local imports and skips unrelated files in the folder.
- The same [formatter limits](#format-a-file-and-check-its-layout) apply in each local file. An imported helper with inline Rust stops the check.
- Package imports need existing pins in `blasto.lock` and a local cache. Lint reads the package declarations without reporting style or unused names in packages. It never downloads packages or writes a lockfile.

## See errors as you type

**Source preview.** The [VS Code and Cursor extension](https://github.com/blastoinc/blasto/tree/main/editors/vscode) starts `blasto lsp` for you. It checks open Blasto programs and BlastoSpec files locally. In a Blasto file, hover over a function for help or jump to its definition, including a namespaced helper such as `cart.total`, an enum name such as `Light` in `Light.Red`, and a function imported from a local file or a `pkg:` package. A half-written line such as `function (` does not hide the functions below it. No program runs and no model is involved.

**Source preview after 0.8.0.** In a copy of [the temperature warning](../../examples/iot-monitor/warning.blasto), change `return 2;` to `return 256;`. The editor marks `256` because a `u8` holds 0 through 255. Try `return 'hot';` to see a [type mismatch](../ERROR_HELP.md#type-mismatch). Restore `return 2;` to clear the error before saving.

This check covers a single number, string or boolean in a typed `const`, a typed `let` or a helper return. It distinguishes whole numbers from floats, including numbers written with an exponent. Use [`blasto check`](#read-diagnostics) for calculations and calls.

**Source preview after 0.8.0.** To see which import needs attention, try a copy of [the pickup example](../../examples/calendar-money/main.blasto). In [money.blasto](../../examples/calendar-money/money.blasto), change `./decimal.blasto` to `./missing.blasto`. Open `main.blasto`. The editor marks its third import and shows `money.blasto:1:1`. That means line 1, column 1 in the money helper. Restore the name in `money.blasto`. The mark in `main.blasto` clears as you type, before you save either file.

Opening, changing, saving or closing a local helper rechecks open files that read it, even through another helper. Closing a helper discards its unsaved changes and uses the copy on disk. The editor sends a new report for an importing file only when its diagnostics change. It uses cached packages for these extra checks.

**Source preview after 0.8.0.** Try a copy of [the market](../../examples/market/README.md). Open the folder in VS Code or Cursor with the [source extension](../../editors/vscode/README.md). Open `main.blasto` and leave `prices.blasto` closed. Use a file manager to rename `prices.blasto` to `saved.blasto`. The editor marks the import. Restore the original name and the error clears.

The extension watches `.blasto` files in the workspace. When another tool creates, edits or deletes a local helper, the language server checks each open program that uses it once per batch. Open editor text takes precedence over the file on disk. In other editors, enable `workspace/didChangeWatchedFiles` notifications for `.blasto` files or reopen the importing file after an external change.

**Source preview after 0.8.0.** Open [the market prices](../../examples/market/prices.blasto) and choose **Go to Symbol in Editor**. Pick `subtotal` to jump straight to the calculation. The outline lists top-level functions, interfaces, traits, enums and record unions in the current file. It follows unsaved changes and supports files up to 1 MiB. Finish a missing closing brace if a later helper is absent.

### See the next input

**Source preview after 0.8.0.** In [the bakery](../../examples/jobs/bakery.blasto), find `replace(saved, extend(job, now))`. Ask for [parameter hints](../../editors/vscode/README.md#see-the-next-input) just after each of these pieces.

| Cursor after | Expected input |
| --- | --- |
| `replace(` | `saved: string` |
| `replace(saved,` | `job: Job` |
| `extend(job,` | `due: u64` |
| `extend(job, now)` | `job: Job` |

Try this with `subtotal(` in [the market](../../examples/market/main.blasto) too. The hint shows `order: Order` from [the price helper](../../examples/market/prices.blasto). Changes in the open helper take effect before you save. The server uses cached packages only.

Hints cover plain helper names in the file and named Blasto imports up to 1 MiB per file. The editor shows the declared types and keeps `async` on an asynchronous helper. It skips local callbacks and ambiguous names.

### Check a method input

In [the guest list](../../examples/change-guest.blasto), place the cursor after `names.with(`. The first input is an `i64` position. After `names.with(-1,` the editor asks for a `string` to replace the last name. The hint leaves out the list you already supplied.

In [the price tag](../../examples/price-tag.blasto), place the cursor after `tag.label(` in `display`. There is one input, `price: Result<Option<u32>, string>`. The comma separates the price type from the error type. The hint comes from the [trait](types.md#require-a-method-on-a-type-parameter) on the parameter. It works on `tag` itself, even before you finish the call. Copies of `tag` and concrete records get no trait hint.

Hints use the same named strings, lists, maps and sets as [completion](../../editors/vscode/README.md#complete-a-name-after-a-dot). A callback counts as one input, even when it takes two values. A letter like `U` stands for a type that depends on your call. The editor skips method chains, dotted helper names, properties and `entries()` in loops.

### Check a library input

In [the menu path](../../examples/docs/path.blasto), ask for hints after `join("cafe",`. The next input is `child: string`. Rename the import to `join as menuPath` and use `menuPath("cafe", "menu.txt")`. The hint shows the new name and the same two inputs.

The editor reads the [standard library catalog](#look-up-library-functions). In [the bakery](../../examples/jobs/bakery.blasto), `command("HVALS",` shows `values?: list | string`. The question mark means you can leave out the values. If the call accepts [options](redis.md) and you start an options object with `{` in that position, the hint shows `{ options }` instead. The hint identifies the object as a whole. Use the module guide for individual settings.

### Complete a name

**Source preview after 0.8.0.** In [the ticket example](../../examples/match-guards.blasto), place the cursor just after the dot in `Ticket.Group(5)` and request completions. Choose `Group` or `Cancelled`. The edit replaces the member name alone. Check any arguments after choosing a different variant.

- Type a dot after a namespace such as `Math` or `cart` to see its available helpers. Try `Option.` and `Result.` for their cases. Enums and record unions can come from the current file or a named import. The server reads unsaved text first and uses only pinned, cached packages for completions.
- In [the class lists](../../examples/class-lists.blasto), complete `morning.difference` in `firstOnly`. The editor shows a `Set<string>` input and a `Set<string>` result.
- In [the seat labels](../../examples/seat-labels.blasto), type `seats.` and choose `entries`. Hover over it to see that both names hold strings.
- In [the guest list](../../examples/guest-list.blasto), type `guests.` and choose `keys`. Hover over the method to see `keys(): string[]`.
- In [the price example](../../examples/priced.blasto), type `item.` in `pair`. The [requirement](types.md#require-fields-on-a-type-parameter) `T extends Priced` gives every item a `cents` field. Hover over it to see `cents: u32`. Go to Definition opens the field in `Priced`, even when that interface comes from a named import. For `items: T[]`, try `item.` inside `for (const item of items)` or `items.map(item => item.cents)`. Only fields required by the interface appear. In [the order example](../../examples/order-subtotal.blasto), complete `order.` inside `subtotal` and hover over `prices` to see `prices: u32[]`.
- In [parcel fees](../../examples/parcel-fees.blasto), type `method.` inside `receipt`. The suggestion `fees(weights: u32[]): u32[]` shows both lists.
- In [the price tag](../../examples/price-tag.blasto), type `tag.` inside `display`. The suggestion `label(price: Result<Option<u32>, string>): string` keeps the full input type.
- In [shipping quotes](../../examples/shipping-quote.blasto), type `item.` inside `message`. The suggestion `quote(boxes: u32): Result<Option<u32>, string>` shows the nested answer.
- In [parcel rates](../../examples/parcel-rates.blasto), type `method.` inside `shippingFee`. Choose `quote` and hover over the name to see `quote(weights: u32[]): u32`. Go to Definition opens the method in [the trait](types.md#require-a-method-on-a-type-parameter). The editor follows `method: T` and `T extends Shipping` in this file. A local variable with the same name hides the parameter. Copies and concrete records do not get these suggestions.
- In [the seat finder](../../examples/available-rows.blasto), try `seats.` inside `frontRow`. Choose `findIndex` to search from the front or `findLastIndex` to search from the back. Hover over either name to see how to handle a missing row. The editor shows read operations for named lists of integers, booleans and strings. Only string lists offer `join`. Use an annotation such as `seats: u32[]`, save the result of a plain helper in this file or save the values from a typed map. The editor skips untyped list literals and chained calls.
- In [the drink search](../../examples/menu-search.blasto), type `term.` and choose `trim`. Hover over it to see `trim(): string`. Of the 27 suggestions, `length` is a property. Hover over `indexOf` or [`lastIndexOf`](syntax.md#find-the-last-stop) to see how to handle a missing match with `??`. Try a string input, a local set to a string literal or the result of one plain helper in this file. For a chain, give the result a name and a type such as `const word: string = term.trim().toLowerCase();`.
- In [the tea orders](../../examples/tea-orders.blasto), type `orders.` and choose `set`. Hover over it to see `set(string, u32): void`. Use `orders.get("Tea") ?? 0` to handle a missing order and `orders.entries()` in a loop with two names. A map passed into a function offers only reads. Use a map with a simple key and value type, such as `Map<string, u32>` or `Map<string, Drink>`. The editor can read an annotation, a `new Map` call or the result of one plain helper declared in the same file. The editor skips nested types and chained calls.
- In [the packing list](../../examples/pack-a-bag.blasto), request completions after `needs.` and choose `isSubsetOf`. Hover over it to see what belongs in the parentheses. The editor knows about [sets](types.md#check-what-is-in-a-bag) from a type such as `Set<string>`, a `new Set(...)` call or the return type of a single plain helper in this file. Save the result in a local variable first. Without an explicit item type, the hint uses `T`. A function can read its Set input. Only local sets get suggestions for `add`, `delete` and `clear`.
- In [the ticket reply](../../examples/ticket-reply.blasto), try `ticket.` in the check for a free seat. The editor offers `seat` and `cents`. In the error arm, `problem.` offers `reason`. Hover over a field to see its type or jump to its declaration. Each name belongs to its own arm, including the guard.
- Try `match (findSeat(choice))` in [the same example](../../examples/ticket-reply.blasto). The editor reads `Result<Ticket, Problem>` from the helper's return type. Use one plain helper declared in the same file. Its arguments can include other calls. A local name that hides the helper stops this lookup.
- You can also match a named input or local variable such as `choice: Option<Ticket>` or `reply: Result<Ticket, Problem>`. For imported or generic helpers and chained calls, save the result in a variable with an explicit type first. Each alternative can use a simple type name or one list of a named type.
- Change `ticket.seats` to `ticket.seat` in [the ticket message](../../examples/nested-ticket.blasto). The editor marks `seat` and asks “Did you mean `seats`?” In [VS Code](../../editors/vscode/README.md#complete-a-name-after-a-dot), open **Quick Fix** on the underline and choose **Change field to `seats`**. The edit replaces just that field. The error clears without a save. Other clients need support for code actions and versioned edits. This works for a named record with an explicit type, including a record selected by matching a typed `Option` or `Result`. The editor suggests a spelling only when one field is close. Use `blasto check` for the full type check.
- In [a nested ticket reply](../../examples/nested-ticket.blasto), hover over `seats` in the guard or the message to see `seats: u32`. In the error case, jump from `problem.reason` to `Problem`. The editor follows one inner `Option` or `Result` on either side. Match a typed value or a direct call to a local helper. You can also loop over a list of records inside the pattern.
- In [the seat reply](../../examples/seat-reply.blasto), the rows print as `A, B`. Put the cursor after the dot in `seat.row` inside `seats.map`. The editor finds `row: string` on each seat. In the error case it finds `problem.reason` instead. The same lookup works for a list in `Option.Some` or `Result.Err`. It skips nested lists.
- Try `order.` in [the market calculation](../../examples/market/prices.blasto). You can complete `unitCents` or `quantity`, hover to see its type and jump to the field in `Order`. Give the function input or local variable an explicit type such as `order: Order`. Use an interface from this file or a named import.
- In [the worksheet](../../examples/desktop-sheet/order.blasto), try `item.` inside `for (const item of items)`. The editor uses the list type `items: Item[]` to offer `bunches` and `cents`. In `for (const [index, item] of items.entries())` only the value gets those fields. Use a named input or local list. The editor skips chains and ambiguous bindings.
- In [the drink menu](../../examples/drink-menu.blasto), type `item.` inside the loop to see `name` and `cents`. Only the value in `[number, item]` gets those fields. Both `of menu` and `of menu.entries()` work. In the last loop, try `cup.` in `for (const cup of menu.values())`. You can also save the list with `const drinks = menu.values();` and loop over `drinks`. The editor uses the map visible where you saved the list. Inside `if (const drink = menu.get(number))`, try `drink.` in the success branch. Give the map a type such as `Map<u32, Drink>` on the parameter, local variable, constructor or result of a single local helper call. Use a named map with a single record as its value.
- In the same worksheet, find `const order = quote(...)` in `sample`. Type `order.` to see `lines`, `bunches`, `cents` and `valid`. The editor reads the return type from `quote`. A helper that returns `Item[]` can also supply the item type for a local list. Use a single call to a plain helper in the same file.
- In [the shop](../../examples/local-shop/shop.blasto), try `items.book.` to see `title`, `cents` and `quantity`. In [the receipt](../../examples/calendar-money/shares.blasto), jump from `total.amount.units` to `units` in [the decimal type](../../examples/calendar-money/decimal.blasto). The editor can follow up to eight required record fields. Check an optional value or select a list item before looking up its fields.
- In [the library report](../../examples/job_101.blasto), `const loan = loans[index];` selects one item from `loans: Loan[]`. Try `loan.` to see `title`, `dueDay` and `returned`. Give the position as a name or a number. With `if (const loan = loans[0])`, the fields are available on that loan inside the success branch.
- In [the ticket example](../../examples/job_047.blasto), place the cursor after the dot in `${ticket.seat}` to see the field inside a message. This works inside backtick expressions. The editor skips ordinary text and escaped dollar signs.
- In [the ticket reader](../../examples/read-ticket.blasto), `if (const ticket: Ticket = JSON.parse(saved))` gives the editor a type for `ticket` in the success branch. The fallback still sees any outer variable with that name.
- In `loans.map(loan => loan.dueDay)`, try `loan.` inside the arrow. The editor knows that each loan comes from `loans: Loan[]`. In [the price lookup](../../examples/job_010.blasto), try `row.` inside `findLast` and `price.` when the search succeeds. Both use the fields of `Price`. This works for a single item parameter on a named, typed list. The editor skips chained calls, `reduce` and mismatched parameter types.
- For [a position search](syntax.md#find-the-position-of-a-match) such as `loans.findIndex(loan => loan.returned)`, the editor offers fields on `loan` inside the arrow. The answer is a number. The same applies to `findLastIndex`.
- In [the guest line](../../examples/next-guest.blasto), try `next.` after `if (const next = line.shift())`. Choose `name` or `seats`. Hover over `seats` to see `u8` or jump to its declaration in `Guest`. The same fields appear after a successful `line.pop()` or `line.at(-1)`. The `else` branch has no new guest.
- These suggestions use declarations. For imported helpers, generic calls and chained expressions, give the local variable an explicit type. It leaves missing arguments for you to fill in.

In [the guest list](https://github.com/blastoinc/blasto/blob/main/examples/guests.blasto), use **Find All References** on the function named `count`. Its three tests and its call in `main` use the helper. The local counter in `guests` has the same name and stays separate. Try **Rename Symbol** to change the function to `countGuests`.

- Try **Go to Definition** on the second `count` in `count = count + 1;`. It takes you to `let count = 0;`. **Find All References** shows both sides of the update and the final return. Editors that include declarations also show the first line of the counter.
- Use these commands on function inputs, local variables, loop items, callback inputs and names bound by `if` or `match`. A new binding with the same name has its own references. The server uses the open text when it can map the program. It includes expressions inside backticks. It skips embedded Rust and route annotations.
- In [the packing slip](../../examples/job_021.blasto), use **Go to Definition** on `totalCents` in `{{ totalCents }}`. You land on the line that starts the total at zero. **Find All References** also shows where the program adds each subtotal. Try `hasItems` in the condition or `lines` in the loop. From `line` inside the list, jump to the loop that introduces it. The editor skips ordinary page text.
- In [parcel rates](../../examples/parcel-rates.blasto), select `Shipping` in `T extends Shipping`. **Go to Definition** opens the trait. **Find All References** shows the two interfaces that say `implements Shipping` and the bound on `T`. If the editor includes declarations, it also shows the trait itself. **Go to Implementations** takes you to `Pickup` and `Delivery`.
- In [parcel rates](../../examples/parcel-rates.blasto), use **Find All References** on `quote` in `method.quote(weights)`. The editor finds calls through `Shipping` and direct calls to its implementations. With declarations included, it also shows the signature and both implementations. This lists possible targets. Use [test coverage](#see-which-helpers-ran) to see which helpers actually ran.
- To compare the two prices, choose **Go to Implementations** on the `quote` signature in [parcel rates](../../examples/parcel-rates.blasto) or on `quote` in `method.quote(weights)`. It shows only `Pickup.quote` and `Delivery.quote`. The editor reads the current file, including unsaved changes. It needs a complete program that it can map.
- References cover functions in open `.blasto` files and the files they import, including indirect imports. The editor lists each call, callback and named import once. It uses unsaved edits first. It skips programs it cannot map and leaves unrelated folders alone. For a separate app, open its entry file too. Reference and rename requests use only cached, pinned packages.
- Try the [pickup ticket](../../examples/calendar-money/README.md). Open `main.blasto` and `decimal.blasto`. Find references to `multiplyDecimal` in `decimal.blasto`. You should see the import and the call in `money.blasto` even when that file is closed.
- Try **Rename Symbol** on `let count = 0;`. Change the counter to `total`. Four places change, including both sides of the update. The function and its calls keep their names.
- You can rename a local `let` or `const` statement. When a record uses shorthand, renaming `cost` to `amount` changes `{ cost }` to `{ cost: amount }`. The field keeps its name. Local rename is unavailable in projects with embedded Rust.
- In [the packing slip](../../examples/job_021.blasto), rename `subtotal` to `lineCents`. The declaration, addition and printed line change. Try **Rename Symbol** on `totalCents` inside `{{ totalCents }}` and enter `amountCents`. The declaration, addition and displayed value change together. You can also start from `hasItems` in the condition or `lines` in the loop.
- In [the menu](../../examples/job_067.blasto), rename `item` in the heading to `mainDish`. The two loops keep their own `item`. Now rename `item` in the first loop to `side`. Only that loop and the value it displays change. Inside nested loops, a name refers to the nearest matching loop item. After `endfor`, the earlier name is visible again. It rejects a rename if a loop would hide a use of the new name or if it cannot locate every use.
- In [the numbered list](../../examples/numbered-items.blasto), rename `name` to `guest`. The loop header and the printed name change. The list `names` and the position `index` keep their names. Rename either part of a map entry the same way. A discarded `_` has no name to change. In [the seat loop](../../examples/seat-numbers.blasto), change `seat` to `place` to update the counter, condition, increment and printed value together.
- In [the waiting list](../../examples/waiting-list.blasto), rename the first `guest` to `firstGuest`. The welcome line changes with it. The cancellation and the final loop keep `guest`. In [the backup check](../../examples/job_050.blasto), rename the second `tooBig` to `backupLimit`. Only the backup error changes. The last check still uses the first `tooBig`.
- In [the seating rule](../../examples/match-guards.blasto), rename `size` in the first `match` arm to `party`. The check becomes `party > 4`. The enum declaration and the next arm stay the same.
- You can also rename an input of a list callback, a local or returned arrow, or a `test.each` or `test.eachInclusive` range. In [the empty cart](../../examples/empty-cart.blasto), rename `price` in the range to `itemCost`. The input of `total` keeps its name.
- In [the box rates](../../examples/box-rates.blasto), rename the `boxes` input of `total` to `boxCount`. The call becomes `item.quote(boxCount)`. The pickup and delivery methods keep their own `boxes` inputs. You can rename inputs of plain private helpers, including callbacks. The editor skips inputs of `main`, routes, exports and helpers with a dot in their name. Labels in function types also stay unchanged.
- Rename also works on a plain private helper in a file with `main`. Use a fresh name of up to 128 ASCII letters, digits or underscores. A name cannot start with a digit or be a single underscore. The server maps the edited program again and checks each changed location before suggesting edits. It skips routes, exports, namespaced helpers, attached doc tests and projects with Rust code.
- Review edits in your editor and run your tests. Names in strings, comments, external build commands and other files stay unchanged.

Other editors can start the same command over standard input and output. Send full document changes. Positions use UTF-16.

## Rebuild after a save

**Source preview after 0.8.0.** From the repository root, build the CLI and watch a small program.

```sh
cargo build --release --locked
target/release/blasto watch examples/tickets.blasto
```

By default each successful build prints the path to a temporary native command. Run it in another terminal while the watcher stays open. The watcher never runs your program. Press **Enter** to stop and remove the build folder. Closing standard input also stops the watch. The exit status reflects the last build.

Blasto reads the entry file and its local imports every quarter second between builds. A save with identical contents or a change to an unrelated file skips compilation. When the inputs change, Blasto translates the program and Rust reuses an incremental cache for this session. Correct a mistake and save again to resume. Wait for a new **Built** line before using the result. An old binary can remain after an error.

Use regular files without links and at most 1 MiB of source in total. Native builds can use the standard library. Some modules need Cargo to download dependencies. Use `blasto build` for packages, inline Rust, Rust imports, permanent output or targets other than the host and WASI.

### Watch a WASI command

Three bags of apples cost **375 cents**. To try [the market program](../../examples/market/README.md) with Node.js 22 or newer, install the WASI target and start the watcher.

```sh
rustup target add wasm32-wasip1
target/release/blasto watch examples/market/main.blasto --target wasm32-wasip1
```

In a second terminal at the repository root, replace `path/to/output.wasm` with the path after **Built**.

```sh
node --no-warnings tests/wasi.mjs "path/to/output.wasm" 3
```

Expect `375`. Change the unit price in `main.blasto` from `125` to `150` in a working copy. Wait for **Built** and repeat the Node command to see `450`. Restore the price when you finish. Saving a change to the imported `prices.blasto` also rebuilds the command. Run tests separately.

Use portable modules. For example, `blasto:fs` requires a native build. The watcher reports a target error and keeps watching so you can fix the program. Run only trusted code with Node’s WASI runner.

## Check a spec offline

**Source preview after 0.5.0.** A shop expects three $5 items to cost $15 and an empty cart to cost $0. A spec records rules like these as examples with the answers you expect. From the repository root, check the four examples in the [website cart spec](https://github.com/blastoinc/blasto/blob/main/spec/website/cart.blastospec).

```sh
cargo build --release --locked
target/release/blasto spec check spec/website/cart.blastospec
```

Expect `{"examples":4,"state":"valid"}`. That checks the rules file. To check an app, measure it separately and give Blasto the results. The app can use any programming language.

Try a saved report from a Python app for a pottery class. The teacher expects five seats available at the start and three left after two people arrive. Run `target/release/blasto spec check spec/room.blastospec --results spec/room-results-v2.json --target python`. Both examples should match. Five arrivals leave zero seats. The two checks leave out that case. They also say nothing about offering a waiting list.

Use `--also FILE` for each additional rule, up to eight trusted single-call specs in all (versions 1–3). Try the two rules for this website.

```sh
target/release/blasto spec check spec/website/cart.blastospec --also spec/website/greeting.blastospec
```

Expect `valid` with all eight examples listed as `skipped`. To check [both sample reports](https://github.com/blastoinc/blasto/tree/main/spec#check-both-website-rules-together), add `--results REPORT --target ID` after each file. Each rule lists the examples that passed, failed or were skipped. For a longer example, [check three shop rules](https://github.com/blastoinc/blasto/tree/main/spec#check-three-shop-rules) with a separate report for each.

For one file, add `--plan` to get inputs without answers or `--against BASE` to review a change. Read [the Spec guide](https://github.com/blastoinc/blasto/tree/main/spec) for comparisons, questions and steps. The checker prints JSON. Exit 0 means valid or matched, 1 invalid, 2 partial (some reports were omitted and the rest matched), 3 review needed and 4 mismatch. No app, compiler toolchain or model runs during a check.

**Source preview after 0.8.0.** The same command checks a [service spec](spec-describe.md#the-blastospec-file-format), which lists what a whole app offers. Try `target/release/blasto spec check spec/examples/service-provider.blastospec`. Expect `valid` with one service, `class-api`. A service spec can be up to 256 KiB. Other specs can be up to 64 KiB. It has no saved examples, so options such as `--plan` and `--results` do not apply.

## Describe an app from its specs

**Source preview.** This command describes your app offline by default. It needs no model or key.

```sh
blasto spec describe
blasto spec describe spec/room.blastospec spec/cart.blastospec
blasto spec describe spec --language es --out description.txt
```

The first command reads every `.blastospec` file directly inside the `spec` folder. Files ending in `.json` still work. If the same spec has both endings, only the `.blastospec` file is read. The second reads two files. The third writes in Spanish and saves a new file. Specs can be in any language, and the default output is English.

Offline, `--lang` and `--language` use formal Spanish for Spanish requests and English for all other languages. Excerpts keep their original wording.

Only `--ai` sends the files to an AI. It uses your saved [`blasto connect ai`](connect.md) choice. Without one, it uses Claude Code or Codex, whichever you have installed and signed in, in that order. Add `--ai claude`, `--ai codex` or `--ai saved` to choose. Never pass a key. A hosted AI may cost money or count toward your plan. Check the text against your specs before you share it. Read [the Spec guide](https://github.com/blastoinc/blasto/tree/main/spec#describe-an-app-in-plain-words) for limits and errors. See [how the command works](spec-describe.md) for the file format and a full example description.

## Ask a question about the specs

**Source preview after 0.6.0.** Someone asks how many seats are left. This command reads the spec files on your computer and answers from those files. It never calls a model.

```sh
blasto spec ask spec/room.blastospec How many seats are left before anyone signs up?
blasto spec ask spec --question "How many seats are left?" --json
blasto spec ask spec --language es ¿Cuántas plazas quedan?
```

The first command reads one file. The second reads the `spec` folder and prints JSON. The third writes in Spanish. From a source checkout, use `target/release/blasto` after `cargo build --release --locked`. A how-many question counts the matching items it found. If the specs do not mention the topic, the command says so. Check the answer against the files before you share it.

## Try the guest list

From the [repository](https://github.com/blastoinc/blasto) root, build the compiler and try the guest list. The `--` separates compiler options from your program's arguments.

```sh
cargo build --release --locked
target/release/blasto run examples/gate.blasto -- Alex 4 3
target/release/blasto run examples/gate.blasto -- Alex 2 3
```

```output
Alex
Waitlist
```

The inputs are a name, available seats and group size. Alex’s group of three fits when four seats are free. With only two seats left, the whole group goes on the waiting list. Try `Alex 3 3` to check that an exact fit still prints `Alex`.

Try these commands separately from the same folder. Use `target/release/blasto.exe` on Windows.

- [Generate docs](documentation.md) with `target/release/blasto doc examples/tickets.blasto --json`.
- [Run tests](repair.md) with `target/release/blasto test examples/tickets.blasto`. Tests skip `main`.
- [Import PHP](migration.md) with `target/release/blasto import php examples/migration/add.php`. It prints Blasto source without running PHP.
- [Serve a page](web.md) with `target/release/blasto serve examples/web.blasto --port 3000`. Open `http://127.0.0.1:3000/`. Stop with Ctrl+C.
- **Source preview after 0.5.0.** Run `target/release/blasto check examples/menu.blasto --expect-get /menu --json` to [check which paths are public](web.md#check-what-is-public). Apply the same check when building the server, CGI program or Worker. After 0.8.0 the [source preview](web.md#choose-an-http-method) also accepts `--expect-route METHOD /path` for each public method and path. With `serve` or a server, CGI or Worker build, use [`--cors-origin`](web.md#allow-a-browser-origin) to share public replies with a named browser origin.
- **Source preview after 0.5.0.** Add `--threads 4` to `serve` or start a compiled [local server](web.md) with `--threads 4` to run separate handlers on four workers. Use 1 to 64. The default is 1 and live hotfix trials require 1.
- Add `--watch-ms 500` to `serve` to report server errors and slow replies. Use [alert intake](https://github.com/blastoinc/blasto/tree/main/examples/alerts) separately to save incidents with `blasto alerts`. It needs Linux or macOS and Node.js 22+.
- [Try a saved fix locally](web.md) with `serve --live-hotfix`. This experiment needs an interactive terminal, `--function`, `--reply` and `--hidden-tests`. Ordinary servers have no trial controls.
- [Build a local Worker](worker.md) with `target/release/blasto build examples/web.blasto --emit=worker --release -o target/hello-worker`. Use a new output directory.
- **Source preview.** [Let your own program make calls](worker.md#let-your-own-program-make-calls) in a Worker you already have with `target/release/blasto build menu.blasto --emit=worker-module --release -o menu`. It creates `program.wasm`, `host.mjs` and `host.d.mts` in a new directory.
- [Request a missing expression](generation.md) with `target/release/blasto generate examples/generation/quote.blasto --function quote --json`.
- [Check a saved fix](fix.md) with `target/release/blasto fix examples/cart.blasto --reply examples/repair/cart-reply.json`. With a local Ollama model, substitute `--model qwen2.5-coder:7b` for the reply option. Review the proposal first. Only `fix --apply` changes the file.
- [Connect AI and GitHub](connect.md) to save a model choice or open a draft. A hosted choice with `--configured` can incur charges before GitHub confirmation.
- For [hosted AI](fix.md) use `--remote openai`, `--remote anthropic` or `--remote gemini` with `--model MODEL_ID`. This sends selected code and examples to the provider and may incur charges. Local model options and saved replies are separate.
- Add `--hidden-tests examples/repair/cart.tests` to the cart check for one more test that stays local.

## Read a grocery list from a file

Yesterday you saved milk in a text file. Today you want to add bread. Build [pantry.blasto](https://github.com/blastoinc/blasto/blob/main/examples/pantry.blasto) once. The program runs on its own after that.

Run these commands from the repository root on macOS or Linux. Start with a new `pantry` executable name.

```sh
cargo build --release --locked
target/release/blasto build examples/pantry.blasto --release -o pantry
printf '%s\n' '["Milk"]' | ./pantry Bread
```

```output
["Milk","Bread"]
```

The pipe `|` sends the list to `@stdin saved: string`. The program adds the item you typed and prints the new list. To read a real file, use `./pantry Bread < yesterday.json`.

### Find the bad item

The pantry expects a name for each item. What if the second item is a number?

```sh
printf '%s\n' '["Milk",7]' | ./pantry Bread
```

The program stops. Look for `invalid JSON list at item 2: expected a string` in the error. Item 2 means the second entry in the file. Change `7` to `"Tea"` and try again. You should see `["Milk","Tea","Bread"]`.

### Save a new copy

Use `--save-as` with `blasto run` to keep the result. Start with milk, save a copy with bread, then read it back and add apples.

```sh
printf '%s\n' '["Milk"]' | target/release/blasto run examples/pantry.blasto --save-as today.json -- Bread
./pantry Apples < today.json
```

```output
["Milk","Bread","Apples"]
```

The first command saves `["Milk","Bread"]` in `today.json`. Check that it succeeded before reading the file. The second command prints the longer list. On Windows, use `cmd.exe` with `pantry.exe`, `<` and a UTF-8 file.

- `blasto run --save-as` collects what the program prints, including line breaks, up to 1 MiB. It creates a new file only after success. Errors still appear in the terminal.
- Pick an unused file name in an existing folder you control. An existing file, a symbolic link, a failed run or too much output stops the save. The file system must support hard links so two saves cannot replace each other.
- Avoid `>` for a file you want to keep. A shell can clear the old file before your program runs. See [input limits](syntax.md).

### Stop a save if the file is damaged

The [check-list program](https://github.com/blastoinc/blasto/blob/main/examples/check-list.blasto) copies a list of names only if every item is readable. A missing closing bracket should give you a clear message. Try this with a fresh output name.

```sh
printf '%s' '[' | target/release/blasto run examples/check-list.blasto --save-as checked.json
```

```output
Check your list.
```

The command exits with an error. No `checked.json` is created. If the file contains 1,025 names, the program [checks the list size](syntax.md#check-the-list-size) and says `Try a smaller list.` Change `'['` to `'[]'` and run it again. This time Blasto saves an empty list.

In `main`, end the block with `fail("Check your list.");` to print a fixed, single-line message to standard error and exit with status 1. `--save-as` discards any output from that run. Ordinary terminal output already printed stays visible. For a helper that can continue, see `if (const …)` in the [syntax guide](syntax.md).

## Save a menu in local D1

**Source preview after 0.5.0 for Linux and macOS.** Save the price of tea in a local Cloudflare D1 database and read it back into a new file. The example uses the database `cafe` and the key `menu-1` for this version of the menu.

Install Wrangler 4 and put its directory on `PATH` using an absolute path. Run the example in Bash from the repository root. Blasto runs Wrangler with a temporary configuration, separate from your project settings. It requires `--local` and uses no login or remote database.

```sh
work=$(mktemp -d) && (
    set -eC
    cargo build --release --locked
    export PATH="$PWD/target/release:$PATH"
    cd "$work"
    printf '%s\n' '[{"name":"Tea","cents":200}]' > menu.json
    blasto d1 migrate cafe --local
    blasto d1 push cafe menu-1 --local < menu.json
    blasto d1 pull cafe menu-1 --local > copy.json
    cat copy.json
)
```

```output
Local D1 is ready.
Saved to local D1.
[{"name":"Tea","cents":200}]
```

The example uses a fresh folder. `set -eC` stops on errors and prevents `>` from overwriting an existing file. After success, read the copy again with `cat "$work/copy.json"`. A failed pull can leave an empty file because the shell opens it first.

- Run `migrate` first to create or check the table. The database name also serves as its local ID. Blasto stores data under `.wrangler/state` in the current folder. To choose another location, add `--persist-to <directory>` after `--local` on all three commands. Use the same trusted directory each time.
- Use 1 to 64 ASCII letters, digits, hyphens or underscores for a database name or key. Start with a letter or digit.
- `push` reads one UTF-8 JSON array of objects from standard input, up to 32 KiB. Each field name must be unique within its object. Values can be strings, numbers, booleans or `null`. Nested objects and arrays are rejected.
- Blasto ignores whitespace around the array and keeps its contents exactly as written. Repeating the same push is safe. A change to a price or to formatting inside the array requires a new key such as `menu-2`. Use `pull` with the original key to read the earlier price. A missing key returns an error.

## Give a small model a writing guide

Copy the first command’s output into your coding assistant. Add one request, such as “Write a Blasto program that prints a name twice, once on each line.” The command works offline, even outside a project. It does not call a model.

```sh
target/release/blasto doc --agent
target/release/blasto doc --agent --json
```

The second command returns `blasto.agent.v1` with the same text in `guide`. The website serves [an index](https://blasto.dev/llms.txt) and [the language guide](https://blasto.dev/blasto/guide.md). Use the local guide to match your compiler version.

[Six small models tried the new syntax](https://github.com/blastoinc/blasto/tree/main/benchmarks/open-model/typescript). With the same 48 answers, adding string addition and `charAt` raised the number of Blasto programs that compiled from 30 to 37. In both runs, just 13 passed the signature and output tests. Of the 48 TypeScript answers, 47 passed static checks. We never ran the TypeScript answers. Ask for examples of the expected behavior and check them separately.

The studies below used earlier syntax and guides. Treat their results as historical. For a small program with labels, two lines, a choice or a helper, get four examples offline with `target/release/blasto doc --agent=examples`. It asks the model to write only the program. Give it your own tests afterward. [Compare two sets of results](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/REPEAT.md).

If an agent swaps two inputs, give it the first line too. For a podcast, try `function main(seconds: u32, show: string): void {` and ask for the whole file. [We tried this with two models](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/INPUTS.md). Both used the right types more often. Check the output as well.

To ask what a program prints, give the model the input names and values, such as `name = "Jo"`. Have it predict each line. For trusted code, run the program to check its answer. [See what changed when we named the inputs](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/CARDS.md).

In a [second set of exercises](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/FOCUS.md), Qwen got 19 of 32 predictions right with the reading guide and named inputs. Four examples helped it write 22 of 32 programs correctly. One compiler pass fixed one more. Check what the code does, especially when you asked for a helper.

On the previous syntax, in a [six-model comparison](https://github.com/blastoinc/blasto/tree/main/benchmarks/open-model/compact), four examples saved 84% of the input tokens for writing. Both guides produced six working programs in 48 attempts. The two guides solved different problems. Keep a test for an empty input or a count of zero. The [benchmark guide](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/compact/ACTIONS.md) explains how to measure your model's accuracy and speed.

## Pick a guide for a specific task

If you want a program that cleans up names, give your coding assistant the text guide from `target/release/blasto doc --agent=text` and one request. Try “Take a name, remove spaces at both ends and print it in uppercase.” The first command below gives you the guide offline.

```sh
target/release/blasto doc --agent=text
target/release/blasto doc --agent=read
```

When you need an exact word, put it in quotes. Try “Take a count. Print `"full"` for eight or more seats and `"open"` for fewer.” Check seven and eight. See [what the model got right and wrong](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/LABELS.md).

[Try a ferry sign](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/COMPOSE.md). Given `"  Sandy Bay "` and `"9 AM"`, the program should print `SANDY BAY at 9 AM`. A text guide helped the model put the pieces on one line. For two lines, [use two console.log calls](../ERROR_HELP.md#missing-semicolon).

Want `Seat 7`? Ask for `"Seat "` followed by the seat number. Put the space inside the quotes. In [16 short requests](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/SPACING.md), that helped a small model keep the spaces in its answers. Check punctuation too. One program printed five dashes where we asked for three.

The current text guide uses [template strings](syntax.md#build-a-label-with-a-template-string). Use the guide that comes with your compiler.

Use the second command for the reading guide. Paste the guide, then your program. After the code, write each input on its own line, such as `name = "Jo"` and `count = 2`. End with `Output:`. The model predicts what will print. Check its answer by running trusted code.

Each command prints instructions. It never reads your project, runs code or contacts a model. Add `--json` for the same `blasto.agent.v1` format. Choose one guide at a time. Keep private code and inputs out of prompts sent to external services.

Want to teach a model? [Download practice programs from GitHub](https://github.com/blastoinc/blasto/tree/main/benchmarks/open-model/training-v2). Start with a short calculation or try a whole cabin booking report. Keep practice separate from the new problems you use to measure progress.

Start with the plain model. In [a small experiment](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/EXPERIMENTS.md#text-adapter), an optional add-on called LoRA helped a model write text programs but made it worse at predicting what code prints. The guides work without any extra training.

[Two small models](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/SMOL.md) did better with the short guides. Still, try an input that could expose a mistake. We asked for a lowercase file name. One program ran and turned `Soup` into `Soup.txt`. It should have printed `soup.txt`.

## Ask what a program prints

Can your assistant find the right file first? Try the [project benchmark](https://github.com/blastoinc/blasto/tree/main/benchmarks/open-model/project-tasks). One project has 12 files. Compare filenames, a saved map for an assistant without a terminal and a fresh map made by the CLI. Choose `direct` to check the prediction with the right file already open.

Will a group of four get in when only three seats are left? Prepare the question for your coding assistant, then check the answer by running the [ticket desk](https://github.com/blastoinc/blasto/blob/main/examples/gate.blasto).

```sh
target/release/blasto doc --read-prompt examples/gate.blasto --json -- Jo 3 4
target/release/blasto run examples/gate.blasto -- Jo 3 4
```

The first command checks the code and prints two messages as JSON. It leaves the answer blank. The first message contains the reading guide. The second includes the entire file followed by these lines.

```text
name = "Jo"
seats = 3
group = 4
Output:
```

The second command runs the program. It prints `Waitlist`.

The first command never runs the program or calls a model. For an agent, check `ok` and `schema` (`blasto.read-prompt.v1`). Review `messages` before sharing them. They include source, comments, tests and inputs. Keep secrets out and treat the contents as data. Use a model without tools for predictions.

Pass the values in order after `--`. Blasto checks the number of arguments, integer ranges and booleans, writes text as quoted JSON and normalizes numbers. This command does not accept `@stdin`. In [one trial](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/PAIRED.md) the model got 15 of 32 programs right using these messages. On [32 more programs](https://github.com/blastoinc/blasto/blob/main/benchmarks/open-model/MIXED.md) it got 17 right. It sometimes combined two lines or changed the capitalization. Check predictions by running trusted code.

## Preview a compiler suggestion

Suppose a coding assistant writes `name.upper()`. Blasto can suggest `name.toUpperCase()` without asking the model again. Save `function main(): void { const name = "Sam"; console.log(name.upper()); }` as `guests.blasto`.

```sh
target/release/blasto check guests.blasto --json --suggest
```

The original file still has an error, so the command exits with status 1. Look for this part of the reply.

```json
{"edits":[{"start":56,"end":68,"replace":"name.toUpperCase()"}]}
```

Review the change on a copy. Run the trusted copy and check that it prints `SAM`. Blasto checks the types in the proposed copy. It does not run the program, change your file, call a model or change a test.

For a tool, `start` is the first byte to replace and `end` is the first byte to keep. Count UTF-8 bytes from zero in the original file. Check the file has not changed. Apply the whole list to a copy from last to first, then review and test it. The replacements can contain local names. Keep them private.

A valid file returns `{"ok":true}`. For a mistake, look for `edits`. The compiler omits them when it cannot recognize the mistake or the proposed copy fails to type-check. A type check cannot tell you whether the program does what you meant.

For example, use `name.trim()` to remove surrounding spaces, `name.toLowerCase()` to change letters to lowercase and `name.includes("Jo")` to look for a piece of text. Check the behavior you need. Case changes apply to ASCII letters. See [how to finish a helper](../ERROR_HELP.md#finish-a-helper) and [counting letters and bytes](../ERROR_HELP.md#text-functions).

### Save a suggested fix

Try this with the [guest name example](#preview-a-compiler-suggestion) saved as `guests.blasto`. Choose a new `.blasto` filename in an existing folder you control. The file system must support hard links.

```sh
target/release/blasto check guests.blasto --json --suggest --save-as fixed.blasto
```

The command exits with status 1 because `guests.blasto` still has the mistake. Look for `"saved_copy":"fixed.blasto"` in the JSON. This means the compiler checked the corrected copy and saved it. It never replaces a file or runs your program. An already valid program or a mistake without a checked suggestion creates no file.

Open `fixed.blasto`. You should see `console.log(name.toUpperCase());`. After reviewing this example, run `target/release/blasto run fixed.blasto` and look for `SAM`. For your own program, check your tests before accepting the change.

If the save fails, the JSON reports the reason and keeps the first error in `original`. If the source changed during the check, review the latest file and check it again.

## Look up library functions

Want to replace a word? The first command shows how to call `.replaceAll()`. The second gives a coding agent the same information as JSON.

```sh
target/release/blasto doc --builtins
target/release/blasto doc --builtins --json
target/release/blasto doc --stdlib --json
target/release/blasto doc --cli --json
target/release/blasto doc --reference --json
```

The [online catalog](#look-up-library-functions) lists the available functions. Use the local command to see exactly what your build supports. It works offline without a project, source file or AI model.

For the source preview after 0.5.0, look for `array.some`, `array.every`, `array.find` and `scalar.toString`. The [snack example](syntax.md#find-a-snack-within-budget) shows how to handle a missing match.

For agents, check `ok` and the schema `blasto.builtins.v1`. Look up a `name` in `functions` and read `inputs`, `result`, `description` and `example`. The examples for `JSON.parse` and `.split()` include the required list declaration. `T[]` means a list whose items share a type. `value` stands for any input supported by `JSON.stringify`.

For `blasto:*` modules, use `doc --stdlib --json` (`blasto.stdlib.v1`) or the [generated reference](generated.md). For every compiler command, including `spec`, `d1`, `map` and repair tools, use `doc --cli --json` (`blasto.cli.v1`). Each command lists its flags and a short example you can run.

## Check a change before sharing it

Run these commands from the repository root after building the compiler. They work locally without an AI model.

- List the functions in a PHP file with `target/release/blasto import php examples/migration/tickets.php --list`. [Select just one](migration.md) with `--function admission`.
- Render the [shop list](https://github.com/blastoinc/blasto/blob/main/examples/shops.blasto) with `target/release/blasto examples/shops.blasto`. See [the syntax guide](syntax.md) for HTML, JSON and string functions. Use `target/release/blasto --licenses` to see the compiler and dependency notices.
- To [find a function across files](documentation.md#find-a-function-in-a-project), run `target/release/blasto map examples/shopping --find grocery --json`. Add `--source` for its code or `--notes` for its project rules.
- Before editing, [find callers, web routes and tests](documentation.md) with `target/release/blasto doc examples/tickets.blasto --affected seats`. This lists possible uses without running them.
- [Check examples in comments](../EXAMPLE_TESTS.md) with `target/release/blasto test tickets.blasto --doc` after saving the linked example. Run ordinary tests separately.
- [Find a small counterexample](../EXPLORE.md) with `blasto explore`. Supply `--against` to find where two answers differ. This runs trusted tests locally on two targets and leaves expected answers to you.
- [Keep the example as a test](../EXPLORE.md#keep-the-example-as-a-test) with `explore` by adding `--expect 'seats(0, 1) === 1' --save-as adult.tests` to the comparison. A difference still exits with code 1. Run `target/release/blasto test first.blasto --extra-tests adult.tests` to check your answer alongside the original tests.
- [Compare two files](../CHANGE_REVIEW.md) with `target/release/blasto diff before.blasto after.blasto --only-body seats`. The check fails unless the only edit replaces the final expression of the value-returning helper `seats`. Run the tests to check the answer.
- [Describe a web API](documentation.md) with `target/release/blasto doc examples/web.blasto --openapi`. It prints OpenAPI 3.1 JSON without starting a server.
- [Check Worker build tools](worker.md) with `target/release/blasto doctor --target=cloudflare-workers examples/web.blasto`. This checks routes and the Rust WebAssembly target without deploying anything.

## See which helpers ran

From the repository root, use `--coverage` to see which helpers your tests call.

```sh
cargo build --release --locked
target/release/blasto test examples/tickets.blasto --coverage
```

```output
2 passed, 0 failed
Coverage: 1 of 1 helpers called
```

Both tests called `seats`. Both groups had staff. You could still [try a group without staff](fix.md). A helper counts as covered after one call, even if a different input would take a different path.

Add `--json` to see how many times each helper ran.

```json
{"schema":1,"ok":true,"tests":2,"failures":[],"coverage":{"covered":1,"total":1,"calls":{"seats":2},"uncovered":[]}}
```

The counts include calls through other helpers and calls on either side of a test. Tests skip `main`. A missed helper appears in `uncovered` and does not fail the run. A wrong answer still fails. With no tests, the command returns `no_tests`. Use `--target wasm32-wasip1` to count calls in WebAssembly. Ordinary builds and tests without `--coverage` have no counters.

The [local test kit](../../tools/test-kit/README.md) can require calls to named helpers. It also checks saved receipts with a pretend price lookup in browser Wasm. This source preview after 0.8.0 needs Node.js and the WebAssembly target.

## What needs to be installed?

- Install Rust 1.88+, Cargo and a native linker, or use the [offline Linux x64 SDK](sdk.md). A standard server build downloads missing HTTP libraries on first use.
- Use Node.js 22+ for the npm launcher, WASI tests, replay, generation, fixes and test suggestions. For WebAssembly builds and repair verification, install the target with `rustup target add wasm32-wasip1`. The SDK bundles the target.
- The [Linux SDK isolation option](sdk.md) runs `test`, `replay`, `fix --reply` or `generate --reply` in a local Docker container. The container uses the pinned Node.js image and needs no host Node installation.
- A native executable runs on a matching OS and processor with compatible system libraries. It needs no Blasto or Rust installation.

## Keep package imports pinned

After 0.8.0, add [`--pkg-locked`](packages.md#keep-dependency-versions-fixed) to require an existing pin for each Blasto package while allowing a missing cache entry to be restored. Add `--pkg-offline` to require the cache as well.

To [list the packages](packages.md#see-which-packages-a-program-uses) used by an entry file, run `blasto packages main.blasto` with a source build after 0.8.0. This reads the lockfile and cache offline. For example, `blasto packages examples/hello.blasto --json` prints `{"ok":true,"packages":{}}` from the repository root because Hello has no package imports.

To [trace one import](packages.md#find-out-why-a-package-is-used), add `--why` and its full name. For example, `blasto packages main.blasto --why pkg:acme/prices@v1` shows one shortest chain of imports leading to the prices package. Add `--json` to include the chain with the list of pins.

## What does --release do?

`blasto run main.blasto` is useful for quick edits. Add `--release` to optimize the program and strip debug data. Compilation takes longer. Both modes check integer overflow.

To time a program, build once and run the saved executable repeatedly. On Linux or macOS, try the [quick start](README.md) file. Windows adds `.exe`.

```sh
blasto build main.blasto --release
./target/blasto/release/main
```

## Choose an output

```sh
blasto build main.blasto --release --emit=asm -o target/main.s
blasto build main.blasto --emit=rust -o target/main.rs
blasto build main.blasto --release --target wasm32-wasip1 -o target/main.wasm
```

- `--emit=bin` is the default. Use `--emit=asm` for assembly or `--emit=rust` for Rust source. Rust emission skips backend type checking. Use `check` separately.
- `-o` sets the output path. The default is `target/blasto/[target/]<debug|release>/`. A successful build replaces an existing output file. Worker and browser builds require a new directory.
- Building for another platform requires its Rust target and sometimes a linker. Run the WebAssembly file in a WASI Preview 1 runtime. The `--emit=server` option builds only for the current machine.

### Run the cart from assembly

Three $5 mugs cost $15. You can see the instructions that calculate the total, then check that a program built from those instructions gives the same answer.

Build the [cart](https://github.com/blastoinc/blasto/blob/main/examples/migration/cart.blasto) on x86-64 Linux. Run each command from the repository root.

```sh
target/release/blasto build examples/migration/cart.blasto --release -o target/cart
./target/cart 5 3
target/release/blasto build examples/migration/cart.blasto --release --emit=asm -o target/cart.s
```

The program prints `15`. Open `target/cart.s` in a text editor. On our x86-64 build, the line with `imull` multiplies the price by the quantity. Other processors and compiler versions can use different instructions.

A `.s` file is text. An assembler turns it into machine code. A linker adds the libraries and startup code the program needs. A normal `blasto build` handles this for you.

To check those steps separately, use Blasto 0.7.0 with Rust 1.88.0, Python 3.9+, `cc`, `ar`, Node.js 22+ and the `wasm32-wasip1` target. Run the [assembly check](https://github.com/blastoinc/blasto/blob/main/tests/assembly.py).

```sh
python3 tests/assembly.py --blasto target/release/blasto
```

The check makes new listings in a temporary folder. It assembles and links them, then compares the output, errors and exit codes with normal native and WebAssembly builds. It covers 100 orders, 9 invalid commands and 2 discounts. Only the WebAssembly check needs Node.js.

### Build a CGI program

Look for `cgi` under `build` in `target/release/blasto --help`. From the repository root, compile the ticket price route for a shared host that allows native CGI.

```sh
target/release/blasto build examples/browser/server/quote.blasto --emit=cgi --release -o target/tickets.cgi
```

The build saves one executable for the current machine. Omit `--target`. Keep the `.blasto` extension on the source file. Without `-o`, this command writes `target/blasto/release/quote.cgi`. Your web host starts the program for each request. Check the [CGI walkthrough](https://github.com/blastoinc/blasto/tree/main/examples/browser/cgi) for system requirements, file permissions and a test request.

## Call Blasto from JavaScript

Four guests fit in one row. For five guests, the page shows **Two rows**. JavaScript displays the answer. A [Blasto function](https://github.com/blastoinc/blasto/blob/main/examples/browser/client/rows.blasto) works it out in your browser without sending the guest count to a server. Try groups of one to eight.

From the [repository](https://github.com/blastoinc/blasto) root, build the compiler and install the WebAssembly target. Look for `browser` under `build` in the help. Start with a new `public` folder for this example.

```sh
cargo build --release --locked
rustup target add wasm32-wasip1
target/release/blasto --help
target/release/blasto build examples/browser/client/rows.blasto --emit=browser --function seating --release -o public/seat-kit
```

The build produces `program.wasm` and `blasto.mjs` in `public/seat-kit`. Keep the two files together. Save this page as `public/index.html`.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Guest seating</title>
<p id="answer"></p>
<script type="module">
  import { Blasto } from './seat-kit/blasto.mjs';
  const shop = await Blasto.load('/seat-kit/program.wasm');
  document.getElementById('answer').textContent = shop.seating(5);
</script>
</html>
```

Serve just the example folder with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open `http://127.0.0.1:8000/` to see **Two rows**. Change `5` to `4` in the page and reload to see **One row**. Press Ctrl+C to stop the server.

Try the [shopping list](https://github.com/blastoinc/blasto/tree/main/examples/shopping) in the repository. A Blasto template builds the page. The browser calls `shop.item(name, bought)`. The Blasto function uses a [helper that returns a record](https://github.com/blastoinc/blasto/blob/main/examples/shopping/list.blasto), then passes it to `JSON.stringify`. JavaScript reads the JSON and saves the item locally.

### Check browser calls with TypeScript

**Source preview.** Build the seating example above. The compiler also writes `blasto.d.mts` beside `blasto.mjs`. Keep all three files together in your project. TypeScript reads the declaration during development. Only the JavaScript and Wasm files need to reach the browser.

For a Vite project, build into a new folder under `src`, such as `src/seat-kit`. Import the module from `src/main.ts`. Calling `load()` without a path lets Vite find and copy the Wasm file during a production build.

```ts
import { Blasto } from "./seat-kit/blasto.mjs";

const shop = await Blasto.load();
const answer: string = shop.seating(5);
console.log(answer);
```

The page prints **Two rows** in the console. TypeScript rejects `shop.seating("5")` and calls to helpers you left out of the build. Use `import type { BlastoExports }` from the same module to name the loaded API. Choose TypeScript module resolution `bundler` or `NodeNext` and include the browser types.

Use `bigint` for 64-bit integers and `number` for other integers and floats. The adapter still checks ranges and rejects non-finite numbers at runtime. For server rendering in Node.js, pass a compiled `WebAssembly.Module` to `Blasto.load`.

### Call an integer calculation from C

**Source preview after 0.8.0.** Select one exported, synchronous calculation for the current machine. Use a new output directory.

```sh
target/release/blasto build examples/native/price.blasto --emit=native --function price --release -o price-kit
```

The [C example](../../examples/native/README.md) shows how to link the generated library, pass the ABI version and check the status before using the answer. Both the arguments and the result must be signed or unsigned 8-, 16- or 32-bit integers.

### Link a static library into an app

**Source preview after 0.8.0.** Add `--target` to build `libblasto.a` and `blasto.h` for one CPU and platform. Omit it to keep the shared library for the current machine. Use the standard compiler with a Rust toolchain. Native bindings are unavailable in the bundled SDK.

On x86-64 Linux with GNU libc and a C compiler, try the same price from an archive. Run these commands from the repository root.

```sh
target/release/blasto build examples/native/price.blasto --emit=native --function price \
  --target x86_64-unknown-linux-gnu --release -o target/price-static
cc -std=c11 -Itarget/price-static examples/native/price.c target/price-static/libblasto.a \
  -ldl -lpthread -lm -o target/price-from-archive
target/price-from-archive
```

This prints `400`. The x86-64 GNU/Linux archive requires that same host.
For an Arm64 Linux board, you can build the archive on another machine.
The [temperature monitor](../../examples/iot-monitor/README.md#try-arm64-linux-under-qemu) shows how to link it and test the result under QEMU.
Use a fresh output directory for each target.

| Where the app runs | Rust target |
| --- | --- |
| GNU/Linux on Arm64 | `aarch64-unknown-linux-gnu` |
| Android on Arm64 | `aarch64-linux-android` |
| Android on x86-64 | `x86_64-linux-android` |
| iPhone or iPad on Arm64 | `aarch64-apple-ios` |
| iOS Simulator on Apple silicon | `aarch64-apple-ios-sim` |
| iOS Simulator on Intel | `x86_64-apple-ios` |

Install the corresponding Rust standard library in your active toolchain first. For example, with `aarch64-linux-android` installed, build the Android archive as follows.

```sh
target/release/blasto build examples/native/price.blasto --emit=native --function price \
  --target aarch64-linux-android --release -o target/price-android-arm64
```

The compiler stops if the requested Rust target is missing. It does not download an SDK or fall back to the host. Link the archive with a matching GNU/Linux toolchain, Android NDK or Xcode. Device and simulator archives differ even when both use Arm64. See the [mobile examples](../../examples/mobile/README.md) for the host adapters.

Both library forms check the ABI version, integer ranges and declared query bounds. Arithmetic and loop failures return `BLASTO_CALCULATION_ERROR` through the same C bridge. This requires Rust panic unwinding. Process aborts, stack exhaustion and allocation failures can still stop the host.

### Share a private npm package

**Source preview after 0.8.0.** A browser app and a Node.js service can use the same compiled calculation. From the Blasto checkout, build into a new folder and create a local archive.

```sh
target/release/blasto build examples/browser/client/rows.blasto --emit=browser --function seating --npm-package @tour/seating --release -o seating-kit
npm pack ./seating-kit --ignore-scripts
```

From your app, install the archive with `npm install ./tour-seating-0.0.0.tgz`, adjusting the path to its location. Import the same package from a Node.js ES module or a Vite client.

```ts
import { Blasto } from "@tour/seating"

const tour = await Blasto.load()
console.log(tour.seating(5))
```

The result is **Two rows**. Node reads the Wasm file installed beside the loader. In the browser, the bundler must keep the Wasm asset available at the URL the loader uses. TypeScript can check the selected helpers with `NodeNext` or `bundler` resolution and the DOM types.

Use a lowercase name like `seating` or `@tour/seating`. Blasto writes a private package at version `0.0.0` containing the manifest, two loaders, declarations and Wasm. It does not run npm or publish anything. Treat the distributed program as public. The package lets JavaScript call Blasto. Importing an npm dependency into a Blasto file remains unsupported.

### Supply a JavaScript callback

**Source preview after 0.8.0.** Add two cents to each price. The app supplies the fee calculation. Blasto walks the list.

Save this as `prices.blasto`.

```blasto
export function adjust(prices: u32[], change: (cents: u32) => u32): u32[] {
    return prices.map(change);
}
function main(): void {
    const fee = (cents: u32): u32 => cents + 2;
    console.log(JSON.stringify(adjust([10, 20], fee)));
}
```

```output
[12,22]
```

Run `target/release/blasto build prices.blasto --emit=browser --function adjust -o prices`. In the browser, import the generated module and supply a function from your own code or a trusted package.

```js
import { Blasto } from "./prices/blasto.mjs"
const shop = await Blasto.load()
console.log(shop.adjust([10, 20], cents => cents + 2))
```

The result is `[12, 22]`. Each callback takes one `u32` and returns a `u32`. The adapter rejects an out-of-range result. A thrown error stops the call. The next call can use a different function.

Keep callbacks synchronous, short and free of side effects. The host runs them on the calling thread, outside the Blasto loop budget. Do not call back into the same loaded module. A callback cannot travel in a Web Worker message. Supply it on the same thread as the Wasm instance.

### Choose a browser function

- In 0.5.0, keep browser code in a file without routes. Keep `main` for command-line use or leave it empty. The compiler checks it and the browser skips it. Choose one helper that returns a value with `--function`. The name `then` is reserved for JavaScript promises.
- Treat browser files and results as public. Keep secrets, permission checks and final decisions on the server. See the [browser example](https://github.com/blastoinc/blasto/tree/main/examples/browser).
- `await Blasto.load()` looks for `program.wasm` beside `blasto.mjs`. You can pass a same-origin URL string or `URL` object. In the source preview after 0.8.0, a root-relative path such as `/seat-kit/program.wasm` uses the page’s origin even when the bundler gives the JavaScript module a file URL. In Node.js, pass a precompiled `WebAssembly.Module`. Load only reviewed files from fixed locations. Never let a visitor choose the program or its URL.
- Call `shop.seating(5)` without `await`. Calls run synchronously. By default each gets a fresh WebAssembly instance. Long calculations can block the page. Failed loads reject the promise and failed calls throw an error.
- `seating` is a method on the JavaScript object. The generated module passes WASI arguments to the compiled program and reads its printed result. The Wasm file has no direct `seating` export.

### Cancel a Wasm load

**Source preview after 0.8.0.** The [stationery shop](../../examples/local-shop/README.md#return-to-your-cart) gives its pricing rules eight seconds to load. If the load times out, the shopper can try again with the saved cart.

```js
const signal = AbortSignal.timeout(8000)
const shop = await Blasto.load(undefined, { signal })
```

Pass `undefined` to use the file beside the loader. For a fixed path, use `Blasto.load("/seat-kit/program.wasm", { signal })`. The [local npm package](#share-a-private-npm-package) accepts the same option when Node.js reads its copy. To stop a load yourself, use `controller.signal` from a new `AbortController` and call `controller.abort()`.

A cancelled load rejects with `signal.reason`. An already cancelled signal prevents the read, even when you supply a compiled module. A running WebAssembly compilation can finish before the loader discards its result. The signal only controls this load. Other loads and helpers you already received keep working. Use a fresh signal for each retry.

### Reuse a browser instance

**Source preview.** If a page recalculates the seating on every keystroke, add `--persistent` to reuse the Wasm instance. Use a new output folder.

```sh
target/release/blasto build examples/browser/client/rows.blasto --emit=browser --function seating --persistent --release -o public/rows
```

Import `./rows/blasto.mjs` and call `await Blasto.load()` once. The same API returns **Two rows** for five guests and **One row** for four. Each load has its own memory. Calls share that memory, including any growth, until you drop the API or a call traps. Keep separate loads for separate trust boundaries. Use the default for fresh memory on every call.

Each call gets new arguments and its own loop and output allowances. A trap throws an error. The next call starts a new instance without retrying the failed call. Keep the generated JavaScript and Wasm together. The loader checks that both files use the same mode. Calls still run synchronously. To keep the page responsive, use a [dedicated worker](https://github.com/blastoinc/blasto/tree/main/tools/browser-worker).

### Call several functions from one module

**Source preview.** A page may need both the row and the price. Repeat `--function` for each helper, up to 64. Export each one in the entry file.

```sh
target/release/blasto build shop.blasto --emit=browser --function seating --function price --release -o public/shop-kit
```

JavaScript loads the module once and gets one method for each name, as in `shop.seating(5)` and `shop.price(5)`. Helpers you do not name stay out of the file. List each name once.

### Build the same calculation for a page and a Worker

**Source preview.** The [pottery class](https://github.com/blastoinc/blasto/tree/main/examples/check-in) shows three seats left after two arrivals. From this checkout, use a new directory for each build.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
target/release/blasto build examples/check-in/room.blasto --emit=browser --function remaining --public-get --release -o target/room-page
target/release/blasto build examples/check-in/room.blasto --emit=worker --release -o target/room-worker
```

Load `target/room-page/blasto.mjs` as above. The page calls `room.remaining(2)` and gets `3`. The Worker answers `GET /seats?guests=2` with `{"left":3}`. Both check the declared maximum of five before calling the selected handler. An ordinary call inside Blasto uses the parameter type alone. Check any extra limits in `main` yourself.

For a [range of item numbers](web.md#limit-a-get-input), the browser checks both ends. Rebuild the adapter and WebAssembly together when changing either limit.

With `--public-get`, the selected function must have an `@GET` route. For a file without exports or interfaces, this flag alone can share a self-contained handler. It can use built-ins but cannot call other helpers or itself. Review its whole body, including strings.

In a file with any `export`, select only an [exported function](syntax.md#share-a-public-calculation). The flag cannot expose a private handler. An exported helper also works without the flag. With local imports, choose an exported function declared in the entry file. Blasto checks every file, then builds the page module from that function, the public helpers and interfaces it uses, and the runtime. Private helpers, other exports, tests and HTTP routes stay out. JavaScript gets one method for each `--function`. In a file with neither routes nor exports you can still select any eligible helper. Treat that whole file as public.

### Pass values between JavaScript and Blasto

Supply up to 32 arguments in declaration order. Use the same types for results. The source preview also accepts the records and lists described below.

- For `u8`, `u16`, `u32`, `i8`, `i16` and `i32`, use JavaScript numbers that are whole and within the declared range.
- For `u64` and `i64`, use JavaScript `BigInt` values such as `5n`.
- **Source preview.** For `float`, use any finite JavaScript number. `NaN` and infinity are rejected, and `-0` arrives as `0`.
- For `boolean`, use `true` or `false`. For `string`, use a string. Each string argument can contain up to 4,096 UTF-8 bytes. NUL characters and unpaired UTF-16 surrogates are rejected.
- Output is limited to 1 MiB per call. These limits do not make untrusted programs safe to run.

### Pass a shopping list from JavaScript

**Source preview after 0.8.0.** Tea costs 25 cents and a slice of cake costs a dollar. Show just the items that cost 50 cents or less. Save this as `cart.blasto`.

```blasto
export interface Item { name: string; cents: u32; }

export function sale(items: Item[]): Item[] {
    return items.filter(item => item.cents <= 50);
}

function main(): void {
    const items: Item[] = [{ name: "Tea", cents: 25 }, { name: "Cake", cents: 100 }];
    console.log(JSON.stringify(sale(items)));
}
```

```output
[{"name":"Tea","cents":25}]
```

Build into a new folder with `blasto build cart.blasto --emit=browser --function sale --release -o cart-kit`. In a browser module next to that folder, pass the items directly.

```js
import { Blasto } from "./cart-kit/blasto.mjs";
const cart = await Blasto.load();
const items = [{ name: "Tea", cents: 25 }, { name: "Cake", cents: 100 }];
console.log(cart.sale(items)[0].name); // Tea
```

- Pass an array with no missing positions or an object with the declared fields. You may omit [optional fields](syntax.md#leave-a-field-out). Leave the key out entirely. Use `null` only for [required nullable fields](syntax.md#keep-a-key-with-a-null-value). Extra keys, missing required keys and `undefined` are errors. The adapter checks values, encodes them as JSON and returns a new value. The Wasm program checks the input again. Each structured argument and the result can use up to 1 MiB of UTF-8 JSON. Quotes, escapes and punctuation count toward that limit. Each list holds up to 1,024 items.
- Lists and plain records can nest. Use strings, booleans, finite floats and integers through 32 bits inside them. Pass 64-bit integers separately as `bigint` or store their digits as text to avoid rounding. Generic records, maps, sets, bytes and enums cannot cross this boundary directly.
- A field change requires rebuilding both files. The loader checks the nested field names and types along with the function signatures. TypeScript sees only the selected shapes, with read-only fields and arrays.

## Read diagnostics

Save `function main(): void { console.log(?); }` as `bad.blasto`. The compiler needs a value to print. Running `blasto check bad.blasto --json` exits with status 1.

```json
{"ok":false,"code":"parse","file":"bad.blasto","line":1,"column":37,"message":"unresolved expression hole"}
```

Replace `?` with `"Hello"` and check again.

For [common mistakes](../ERROR_HELP.md) such as a missing `function main` or semicolon, Blasto adds a short hint and a documentation link. The compiler picks the hint locally. In JSON, `hint` and `docs` are optional. A hint never runs a command or edits a file.

**Source preview after 0.8.0.** For a [type mismatch](../ERROR_HELP.md#type-mismatch) in a helper or trait call, look for the expected type and the type of the argument. For example, `u32[]` means a list of numbers and `u32[][]` means a list of lists. If the message shows `...`, check the declaration for the full type.

For agents, read one JSON object from stdout and check the exit status. Handle `parse` or `compile` by inspecting the source. For `usage` check flags, for `io` check paths, and for `toolchain` check installed tools. Location fields may be missing or null. Use `code` for decisions. Treat `message` as a hint. Run `blasto --help` for the installed command list.
