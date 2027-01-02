# Blasto development review

The website source left this repository. Specs that remain here live under `spec/website/`. Public pages are on https://blasto.dev/. Older notes below may still mention `website/` paths from before the move. Clickable links that pointed at removed files now use the remaining spec paths, a public page, or plain text.

## Reject a shortened label on a SQLite page

A stored label with a NUL between `Cup` and ` set` came back as `Cup` on Node 24.15.0. Node 24.22.3 returned the whole value and the [decoder](tools/sql-builder/index.mts) rejected it. Ordinary selects now use the same [SQLite check](tools/sql-builder/README.md#read-the-whole-label) as exact lookups. A malformed text field reaches the decoder as `null`.

The [booking tests](examples/booking/test.mts) cover both text columns, an empty string and a second page after two spellings of apple. Sorting by the computed value would lose the column's comparison rule. Both sort keys now refer to the stored columns, so the order still agrees with the cursor. Callers must decode every row. This check leaves stored data unchanged.

## See a failed rule update in the seating planner

Move the slider to five guests, then save a broken rule. The [React](templates/react/App.tsx), [Vue](templates/vue/App.vue), [Svelte](templates/svelte/App.svelte) and [SolidJS](templates/solid/App.tsx) starters now show a warning beside the last working answer. The [shared helper](templates/vite/live.ts) listens only for the seating rule and returns a function that removes both listeners. The [React preset](tools/react/vite.mjs) passes the choice of events or the default overlay to the plugin.

The [starter tests](examples/frameworks/starter.mjs) exercise a compile error and a missing replacement Wasm file in each project. They move the slider while the warning is visible and check the answer after the next save. Production JavaScript omits the event listeners. A failed initial load still needs a reload. Existing projects keep their local copies of the preset and plugin.

## Keep the slider working when a live update fails to download

In the Angular, Astro and Nuxt starters, a failed Wasm download during an edit could leave the old answer on screen without a warning. With [event reporting](tools/vite-plugin/README.md#edit-a-calculation-without-losing-form-input), the plugin now tells the page when the replacement fails to load. The warning clears on the next compatible update. Initial loads still need their own error handling.

The [starter checks](examples/frameworks/static-starter.mjs) block the download with a 404, move the slider and retry with the same guest count. The [plugin checks](tools/vite-plugin/hmr.test.mjs) also exercise a timeout, repeated failures and a signature change. The browser must load the replacement before it can trigger a reload. A failure to import the JavaScript adapter itself remains outside the Wasm loader.

## Catch a sensor value outside its range

The [temperature warning](examples/iot-monitor/warning.blasto) returns a `u8`. The [editor](docs/language/cli.md#see-errors-as-you-type) now marks the full value in `return -1;`, including the minus sign. It also detects `256`, `2.0`, `1e2` and `'hot'` in that position.

The [language server](src/lsp/symbols.rs) checks direct literals without running the compiler backend. It uses the compiler's integer bounds, including the signed minimum. The [editor tests](tests/lsp.rs) cover unsaved changes, highlighted ranges, async results and returns inside a match. A callback or embedded Rust block can return a different type. The editor uses the [Rust scanner](src/frontend/rust.rs) to skip lifetimes, quoted braces and nested comments before checking the next Blasto return. Full expression checks still need `blasto check`.

## Read the type of a rejected argument

Passing a name to [the price tag](examples/price-tag.blasto) used to report `&String`. The [compiler](src/backend.rs) now reports `string` in both the terminal and [JSON](docs/language/cli.md#read-diagnostics). A borrowed list can pass through another function without gaining a list dimension. The formatter keeps any `...` in long types because the compiler omitted those details.

The [argument tests](tests/phase0_types.rs) send the same six wrong inputs to a helper and a trait method. A list of tea names reads as `string[]` whether written directly or saved in a fixed or growable list. The compiler tests also cover records, generic items and names that should stay unchanged.

## See which input a method expects

In [parcel rates](examples/parcel-rates.blasto), the hint after `method.quote(` shows `weights: u32[]`. The [language server](src/lsp/symbols/signatures.rs) looks up the same local trait as completion. Like the compiler, it checks the trait before a helper with the same dotted name. Only the original parameter can use that trait.

The [editor tests](tests/lsp.rs) check a nested price type, an unfinished call, a hidden parameter and duplicate declarations. The [VS Code test](tests/vscode-host.cjs) asks for the weight input in the [extension](editors/vscode/README.md#see-the-next-input).

## Pass a missing price or an error to a method

The [price tag](examples/price-tag.blasto) takes a price, a missing value or an error. Its [trait method](docs/language/types.md#pass-a-price-to-a-sign) reads the same built-in choices that helpers already accept. The [compiler](src/frontend/traits.rs) borrows the input for the call and checks each type argument against the implementation. A direct list of choices remains unsupported.

The [compiler tests](tests/phase0_types.rs) reuse the same optional string with list and result inputs. The [editor test](tests/lsp.rs) checks completion, hover and definition for the nested price type. The [syntax cases](verification/syntax/v2.json) replace the former rejection of an optional input with checks for wrong value and error types and a direct list of options.

## Retry a seating download on the same page

The [plain browser starter](templates/browser/public/index.html) used to wait indefinitely if the server stopped sending the Wasm file. Each attempt now gives the [loader](src/browser.mjs.template) a fresh eight-second abort signal. This covers the download, including the response body. It cannot interrupt compilation or time out the JavaScript import.

The [browser test](examples/frameworks/browser/starter.test.mjs) starts with a missing file and stalls the next request. It checks that a keyboard retry enables the slider without a page navigation. A failed JavaScript import can stay cached, so the page asks for a reload in that case.

## Stop waiting for a stalled seating rule

The generated React page stayed on **Loading…** when the Wasm request never finished. The [Vite plugin](tools/vite-plugin/index.mjs) now passes an abort signal to the loader when you set `loadTimeoutMs`. The [React preset](tools/react/vite.mjs) forwards this option. All seven starters that bundle the plugin choose eight seconds, matching [Angular’s production loader](templates/angular/seating.ts).

The [plugin tests](tools/vite-plugin/test.mjs) check invalid delays, the default with no deadline and the signal passed to a production fetch. The [browser check](examples/frameworks/static-starter.mjs) holds a download open until the page asks for a reload. The slider must stay disabled until a successful reload. The deadline covers the Wasm download. It cannot interrupt compilation or limit the time spent fetching the page itself.

## Start an Angular site in a new folder

The [Angular starter](templates/angular/README.md) loads the [same rule](templates/browser/src/main.blasto) in development and production. The [Vite configuration](templates/angular/vite.config.mjs) lists the Angular dependencies up front to avoid a reload on first use. Vite updates the [signal](templates/angular/live.js) after a compatible edit. The [production build](templates/angular/build.mjs) prepares the kit before the Angular CLI checks the component and template. The [production loader](templates/angular/seating.ts) gives the download eight seconds.

The [CLI test](tests/templates.rs) runs the rule outside the checkout and checks that a second attempt preserves edits. The [browser test](examples/frameworks/angular/starter.test.mjs) checks a wrong input type, a broken edit and a missing Wasm file. The production loader needs the kit from `npm run build`. A change to the function signature can reload the page.

## Start a Nuxt site in a new folder

The [Nuxt starter](templates/nuxt/README.md) puts the [Blasto plugin](templates/nuxt/nuxt.config.ts) in the browser build. The [Vue component](templates/nuxt/app.vue) loads the rule after mounting. The generated page shows the guest count while the calculation loads. Only a successful load enables the slider.

The [CLI test](tests/templates.rs) checks the project outside the checkout and protects user edits. The [Nuxt test](examples/frameworks/nuxt/starter.test.mjs) reads the generated HTML before opening a browser. Nuxt and Astro share [checks](examples/frameworks/static-starter.mjs) for wrong input types, failed downloads and recovery after broken edits. Nuxt writes the static site before the type check finishes. Use the output only after both steps pass. Changes to function signatures can reload a page.

## Start an Astro site in a new folder

The [Astro starter](templates/astro/README.md) uses the [seating rule](templates/browser/src/main.blasto) and [local Vite plugin](tools/vite-plugin/index.mjs). The page can keep using the last working calculation during an edit. If the first load fails, the slider stays disabled.

The [CLI test](tests/templates.rs) checks the files, runs the rule and protects a user edit on a second attempt. The [browser test](examples/frameworks/astro/starter.test.mjs) builds the static page, passes a string instead of a number, blocks the Wasm download and breaks and restores the rule. TypeScript checks the browser script after Astro writes the site. Only use the output after both steps succeed. A change to the function signature can reload the page.

## Look up the next input on a collection

In [the guest list](examples/change-guest.blasto) the editor used to show the method on hover but gave no hint at either input. The [language server](src/lsp/symbols/signatures.rs) now uses the [same method list](src/lsp/symbols/members.rs) for both. The first hint asks for the position and the second asks for the new name.

The [editor tests](tests/lsp.rs) cover an unfinished call, a callback with two inputs, a comma inside a string, a hidden name and a map that the function cannot change. The [VS Code check](tests/vscode-host.cjs) asks for both inputs in the example. [Method hints](docs/language/cli.md#check-a-method-input) require a named value that completion recognizes. Chained calls and helpers with dots in their names remain outside this preview.

## Change one guest and keep the original list

The [guest list](examples/change-guest.blasto) used to fail with an unknown function error at `names.with(-1, name)`. Now the [copy](src/lists.rs.template) uses the same position rules as `at` and counts only the resulting items against the list limits. The original still shows Sam and Lee after Jo takes Lee’s place.

Review caught that the copy skipped the loop limit. A three-item copy now needs three visits. Two copies need six. The [built-in reference](docs/generated/markdown/builtins.md) marks the method as a source preview after 0.8.0.

The [method tests](tests/list_text_methods.rs) cover records, nested lists, a replacement read from the same list, text limits and an existing dotted helper. [Editor tests](tests/lsp.rs) check the input and result types. The [syntax cases](verification/syntax/README.md) reject a missing value, a wrong type and a discarded result.

Native, a local Worker module, Node.js, Chromium, Firefox and WebKit matched JavaScript on 1,024 updates. Optimized native and WASI programs agreed on both ends, empty lists, positions beyond 32 bits and the text limit. [Check the position first](docs/language/syntax.md#change-one-guest) when it may be missing. An invalid position stops the program.

## Keep five guests selected in SolidJS

Run [`blasto create picnic --template solid`](docs/language/cli.md#start-a-solidjs-project) with a source build after 0.8.0. The [component](templates/solid/App.tsx) keeps the guest count and the rule in separate signals. When a compatible edit changes the rule, SolidJS recalculates the answer without moving the slider. A signature change can reload the page.

The [CLI tests](tests/templates.rs) cover twelve starters. Both commands and both flag orders generated identical files across four folder names. Repeating creation preserved the files. The [build](templates/solid/vite.config.mjs) generated the declaration on a clean project and rejected a string in place of the count before writing assets.

The [SolidJS test](examples/frameworks/solid/starter.test.mjs) uses the [shared browser checks](examples/frameworks/starter.mjs) for a live edit, a production build with optional symbols removed and a missing Wasm download. Run it with the [framework test setup](examples/frameworks/README.md). Six sessions at two widths in Chromium, Firefox and WebKit gave 192 correct answers through four edits without reloading. Each engine also kept five guests selected through a compile error and its fix. The production slider worked again after restoring the Wasm download and reloading. Safari and physical devices still need a run.

## Use one seating rule for a page and an API

Five guests need two rows. Run [`blasto create planner --template next`](docs/language/cli.md#start-a-nextjs-project) to try it outside the checkout. The CLI embeds the [page](examples/frameworks/next-server/app/page.jsx), [route](examples/frameworks/next-server/app/api/seating/route.js), compiler scripts and npm lockfile. Creation runs locally without npm. The [helper](templates/next/seating.js) runs the calculation on the Node.js server.

The [CLI tests](tests/templates.rs) check all eleven starters. On Linux, run `BLASTO="$PWD/target/release/blasto" node tests/next-starter.mjs` with the [starter prerequisites](templates/next/README.md). The [test](tests/next-starter.mjs) changed the cutoff to five, broke the rule and restored it without restarting Next.js. Both the page and API recovered. Production served a Server Component response and kept the Wasm out of client assets. Removing the file before first use gave a retry message and a 503 from the API. Restoring it fixed both.

This starter uses Turbopack and the Node.js runtime. Restart development after changing the signature. For a static site, see the [client export](examples/frameworks/README.md#export-the-nextjs-client-with-turbopack).

## Keep the next input visible after renaming a library call

In [the menu example](examples/docs/path.blasto), both `join` and its alias `menuPath` need a child path after the folder. The [editor](src/lsp/symbols/signatures.rs) looks up the original function in the imported module and shows its inputs under the name the caller typed. It reads the local catalog without running the function.

The [protocol tests](tests/lsp.rs) cover hidden names, missing values, calls without inputs and [options](docs/language/cli.md#check-a-library-input) in place of omitted arguments. A separate catalog check matched 1,753 positions under each set of names across 955 functions. The [VS Code test](tests/vscode-host.cjs) checks the path before and after an unsaved rename and the optional input of the bakery command. The hint groups options together. It does not list their fields.

## Show the current input in a nested call

In the [bakery](examples/jobs/bakery.blasto), the editor used to answer a request for parameter hints with `Method not found`. The [server](src/lsp/symbols/signatures.rs) now shows `due: u64` inside `extend(job, now)` and returns to `job: Job` in `replace` after the inner call closes.

The [editor tests](tests/lsp.rs) check a partly written call, an unsaved import, emoji before the cursor and commas inside types and expressions. Review caught a missing hint for an exported async helper. The shared declaration lookup now includes the modifier and keeps private helpers out of other files. The [guide](docs/language/cli.md#see-the-next-input) covers local helpers and named Blasto imports. The [VS Code test](tests/vscode-host.cjs) also checks four positions in the bakery and the imported price helper in the market. The editor still skips methods and cannot infer the concrete type of a generic input here.

## Postpone a bakery order

The [bakery](examples/jobs/README.md#postpone-a-waiting-order) can now move a first attempt or retry to a later time. Before this change the worker returned `invalid` and claimed the order at 599 ms. After a private Redis restart, the [worker](examples/jobs/bakery.blasto) now waits until 600 ms and claims it on attempt one.

The [tests](examples/jobs/test.mjs) cover competing updates, a claim during a deferral, stale attempts and terminal orders. The [rules](spec/examples/bakery-jobs.blastospec) keep the attempt and muffin count across a restart. Submitting and postponing are separate calls. A worker can claim the order in between. The example assumes a trusted clock and one private store.

## Find the last stop at the park

The [bus route](examples/last-stop.blasto) visits the park at stops 1 and 3. The [last search](docs/language/syntax.md#find-the-last-stop) uses the position of the second visit. Both lists and text count from zero at the front. A missing match needs a fallback or an `else` branch.

The [method tests](tests/list_text_methods.rs) check repeated items, nested lists, overlapping text and a helper that already uses the same name. The [syntax cases](verification/syntax/v2.json) check missing values and Unicode positions on native and WASI. The [editor tests](tests/lsp.rs) check the argument and result types. Use a source build after 0.8.0.

## Read a tea card one JSON line at a time

The [JavaScript adapter](tools/async-js/index.mjs) can read [JSON Lines](tools/async-js/README.md#read-json-lines) from a web stream or an async iterator. The [TypeScript example](tools/async-js/consumer.mts) checks each value before passing its text to the Blasto rule. The card says **Hot 🍵.**

The [tests](tools/async-js/test.mjs) split the input at every byte and check both drafts. They cover blank lines, broken input, reply limits and stopping between records in one read. The [card rules](examples/streaming/card.blastospec) cover short replies. A host that expects a special stop record still needs to check it.

## Keep the original booking after a bad reply

The [workshop page](examples/booking/client.js) used to show Owen’s name after Maya booked a table if the reply named the wrong guest. It now [checks the receipt](examples/booking/README.md#check-a-confirmation) before clearing the request ID. Each schedule or booking request can wait up to eight seconds of active time for the whole reply.

The [browser tests](examples/booking/browser.mts) change eight replies after the studio saves Maya’s table in SQLite. They also leave a schedule and a reservation request waiting. After a reload, Maya gets confirmation 1 with the original request ID. The [rules](spec/examples/studio-booking.blastospec) keep retries manual. The demo uses fictional guests on one computer.

## Read a sensor at 115200 baud

The [Linux reader](examples/iot-monitor/monitor.c) used to reject `--baud 115200`. Now it checks the speed reported by Linux before reading the first line. A reader started with only `--device` still uses 9600 baud. The [guide](examples/iot-monitor/README.md#connect-a-serial-source) lists all five choices.

The [checks](examples/iot-monitor/check.py) use a pseudo-terminal on x86-64 Linux and Arm64 Linux under QEMU. They compare both speeds, read split lines and check that Ctrl+C restores the saved settings. The [reader rules](examples/iot-monitor/monitor.blastospec) reject a speed without a device. A simulated speed mismatch stopped the reader and restored the port before any samples appeared. The actual bit rate and sensor wiring need a hardware test.

## Restore a print statement in the terminal

The [REPL](playground/repl.mjs) moves whole entries between the saved program and a list of undone entries. Each redo restores a previously checked program. The [seat example](playground/README.md#restore-a-line-you-removed) prints 3 only after the visitor asks to run it. Undo and redo only change the source in memory. They cannot reverse effects from an earlier run.

The three new [session tests](tests/repl.mjs) failed on the old command loop. They check repeated undo and redo, a failed save, an oversized paste, a replacement and a clear. The [terminal rules](spec/examples/terminal-playground.blastospec) keep the 32 KiB limit. A program of exactly that size came back unchanged, including its UTF-8 text.

## Find the cups a visitor picked

The [SQLite builder](tools/sql-builder/index.mts) checks each choice against the declared column and binds it separately. With the [workshop example](tools/sql-builder/README.md#pick-cups-from-a-list), the old builder returned all four cups. Now it returns cups 2 and 5. An empty selection uses a false condition so no rows match.

The [studio tests](examples/booking/test.mts) cover text and integer choices, duplicate IDs, invalid entries and the 100-choice limit. A label list and a number range both apply when a cursor reverses the order of tied IDs. The [studio rules](spec/examples/studio-booking.blastospec) cover one list per ordered page. These checks use local SQLite.

## Count blocks still in use after reading a guest list

On Linux x86-64 with Rust 1.88.0 the [guest counter](examples/guests.blasto) left three blocks live for both three and 601 names. At the busiest point it held 13 blocks for the short list and 1,209 for the long one. The [allocation driver](benchmarks/allocations/driver.rs) counted 23 and 3,013 frees respectively. These counts include runtime buffers. Rust 1.93.1 started with two blocks already live and finished with five on both lists. Both toolchains added three blocks.

The [checks](benchmarks/allocations/test.py) kept two buffers live while one grew and shrank. Both buffers together reached 48 bytes and accounted for 59 requested and 59 released bytes. Three commands matched ordinary release output. Three failures produced no report. The [report rules](spec/examples/native-allocations.blastospec) cover the whole command on this host. Attributing a request to one Blasto expression still needs work.

## Keep the previous drink out of a reset form

The [form adapter](tools/browser-dom/index.mjs) waits for the reset decision before using a pending reply or calling a helper with a file that has just finished loading. This also covers a lookup started by another reset listener before the controls change. The adapter checks again for a newer request or disposal. A [cancelled reset](tools/browser-dom/README.md#stop-an-earlier-request) leaves the current request in place.

Before the change the [browser check](tools/browser-dom/test.mjs) read Coffee from the output when the field had already returned to tea. A guest list finishing in another form even called the helper twice, once for coffee and once for tea. Chromium, Firefox and WebKit now keep the starting text until the tea calculation runs. Only tea reaches the helper in the guest list test. Both bindings ignore the previous success or failure and preserve it on a cancelled reset. These [form rules](spec/examples/tour-form.blastospec) cover the output value. The check does not measure what was painted on screen.

## Stop a tea answer at the first conflicting line

The [Ollama example](examples/streaming/ollama.mjs) checks the stop reason before passing each piece to the [draft reader](tools/async-js/README.md#read-strings-from-an-npm-package). A line that says the answer is still growing cannot also give a reason for stopping. The [card rules](examples/streaming/card.blastospec) still allow a final line with text.

Two [offline tests](examples/streaming/ollama.test.mjs) failed before the change. A later stop made a cut-off answer look complete, and a stalled request waited for the timeout. With the change, only the earlier valid draft appeared and the stalled connection closed. These tests use a temporary local server. A live Ollama model remains unverified.

## Paste a flower order in the Linux Tauri window

The [window check](examples/desktop-sheet/tauri/check-linux.py) puts two rows on the private Xvfb clipboard and sends Ctrl+V. GTK answers clipboard requests between accessibility reads. The check compares all 18 inputs with the expected order and reopens the worksheet in the same temporary profile. The [worksheet](examples/desktop-sheet/app/sheet.mjs) and native permissions stay unchanged.

The older Linux executable passed the earlier edit check but failed the new rejection check. The debug and unsigned optimized builds passed offline on Linux x86-64 with WebKitGTK 2.52.6. With the current [two rows](examples/desktop-sheet/README.md#paste-several-cells), the [native check](examples/desktop-sheet/tauri/README.md#run-the-linux-window-check) kept the $324.50 sample after a bad price. An unsaved paste left the $368.00 edit on disk. Saving the same paste restored $193.00 on restart. The [sheet rules](spec/examples/flower-sheet.blastospec) still need native validation on Windows and macOS.

## Inspect the first matching ticket sale

Use [a temporary breakpoint](tools/debugger/README.md#stop-once-in-a-loop) to inspect two guests and let the next sale finish. The [debugger](tools/debugger/pause.rs) checks the same conditions for both kinds of breakpoint. It removes a temporary one before the prompt only when the condition matches. Stepping can still pause on a line with a false condition.

All five new [tests](tools/debugger/test.py) failed on the previous command loop. All 36 passed with the change. Across 56 calls, 42 pairs of regular and temporary breakpoints produced 448 regular stops and 16 first matches. The program printed the same output without the debugger. The [debugger rules](spec/examples/native-debugger.blastospec) still limit inspection to visible values in the current call of a small, trusted native program.

## Count orders before the next bakery shift

The [bakery](examples/jobs/README.md#count-orders) could show the same next deadline for one ready order and sixteen. The [worker](examples/jobs/bakery.blasto) now uses one Redis read to count each saved order once. At the deadline an order moves from delayed to ready or from active to expired in the summary. Reading the counts leaves the order alone. Only a worker selecting an expired third attempt saves the failure.

The [tests](examples/jobs/test.mjs) first got `invalid` from the old worker. The updated [demo](examples/jobs/demo.mjs) and 18 integration tests passed with private Redis 6.2.14 on Node 24.15.0 and 24.22.3. Across 32 restarts, 1,581 summaries matched independent counts. Another 96 reads overlapped claims. The [queue rules](spec/examples/bakery-jobs.blastospec) assume one store and a trusted clock. A count can change before the next call.

## Choose a character before sending a React search

The [React drink field](examples/react-quote/app.tsx) could show a length warning while someone was still choosing a character. It now cancels a pending search when composition starts and keeps the text editable. When composition ends, the [generated client](examples/react-quote/menu.ts) checks the whole field. The [example](examples/react-quote/README.md#find-a-drink) waits for the user to submit.

The [browser test](examples/react-quote/test.mjs) caught an enabled Search button on the old page in Chromium. Simulated edits in Chromium, Firefox and WebKit cover cancellation, a temporary spelling over the limit and an explicit search for café. Chromium’s input method test API also checked six final values against the [menu rules](spec/examples/menu-api.blastospec). Physical keyboards, phone input methods and Safari on Apple hardware still need checks.

## Wait for a confirmed character before searching

The [drink search](tools/browser-dom/README.md#wait-for-a-character-to-be-confirmed) used to check each temporary spelling. The [DOM adapter](tools/browser-dom/index.mjs) now pauses the entire binding during composition. It invalidates an earlier read before aborting its signal, so a synchronous abort listener cannot start a lookup with partial text. A final input can replace the scheduled read. A reset tracks the edit it interrupted so a new one can continue.

The [browser tests](tools/browser-dom/test.mjs) first showed the byte limit error for an unfinished edit in Chromium, Firefox and WebKit. The updated page kept Mint tea and switched to Café latte on commit. Chromium’s input method test API delivered one final calculation each for 茶, 東京, 안녕 and café. The [form rules](spec/examples/tour-form.blastospec) rely on browser events. Physical keyboards, phone input methods and Apple Safari still need checks.

## Keep a reader’s place in the studio chat

A new note used to pull a reader to the end of the list. The [chat page](examples/chat/client.js) now follows the newest note when the reader is at the bottom. Otherwise it remembers the first visible ID and the offset into that note. Keeping the original offset avoids accumulating a fraction of a pixel on each update in WebKit. A [jump button](examples/chat/README.md#read-older-notes) puts focus back on the list.

The [browser checks](examples/chat/browser.mjs) failed on the previous page in Chromium, Firefox and Playwright WebKit. They passed after the change, including removal of a wrapped note, a fresh snapshot, keyboard use and expiry of the note being read. The [chat rules](spec/examples/chat.blastospec) still limit history to 20 notes. Reload starts at the latest note. Safari on Apple hardware and physical touch devices still need checks.

## Tell free shipping from a missing quote

The [shipping example](examples/shipping-quote.blasto) returns a price, no quote or a reason to fix the order. [Trait methods](docs/language/types.md#tell-free-shipping-from-a-missing-quote) can return the same built-in choices as a helper. The [compiler](src/frontend/traits.rs) records results during discovery and resolves built-in names after reading declarations. It checks the entire result before a call. The [editor](src/lsp/symbols/fields.rs) reads through the end of the method signature so nested type arguments stay visible.

Native, WASI and a local Worker agreed on 72 quotes. The Worker rejected five malformed or out-of-range counts. The [syntax cases](verification/syntax/v2.json) include a mismatched error type in an unused implementation. Traits stay private to the entry file. Method inputs now also accept [built-in choices](#pass-a-missing-price-or-an-error-to-a-method).

## Share a JVM price kit on one computer

The [JVM builder](examples/mobile/check.py) now accepts macOS and Windows x64. The [Java check](examples/managed/README.md#check-the-java-caller-on-one-computer) runs the example from the copied kit. Windows builds a temporary import library and loads the price DLL before the bridge. macOS checks the sibling library path before applying a local ad hoc signature to the bridge. The [contract](examples/managed/price.blastospec) keeps the error library out of the kit.

On Linux x86-64, Java and Kotlin passed 606 prices after each of three moves. Removing either library stopped the Java price check from loading. Python and C# also passed. The two-CPU Android archive passed inspection and its Java class ran on Linux. The [command tests](examples/mobile/tests/jvm.py) simulate the tools. Clang and LLD linked Windows x64 and macOS Arm64 and x86-64 bridges with test fixtures on Linux. Windows and macOS toolchains, loading on those hosts, Android and iOS still need native runs.

## Trace a price back to its import

The shop can use prices through `./order.blasto` and an orders package. [Ask why](docs/language/packages.md#find-out-why-a-package-is-used) to see the three steps. The [report](src/packages.rs) first verifies the full graph offline, then visits each file at most once in breadth-first order. It checks the import name before skipping a shared file. The answer uses source names and leaves out the cache location. The default report stays the same.

The [package checks](tests/packages.rs) cover shared files, ties, an unused pin and a missing pin after a direct match. The [language contract](spec/language.blastospec) covers text and JSON. The command shows one shortest chain for an exact import. It still needs the pinned files in the local cache. Run `blasto check` separately to check types.

## Keep the cart when a receipt does not add up

The [stationery shop](examples/local-shop/README.md#check-a-receipt-before-clearing-the-cart) used to show $19.51 and forget the pending request when only the total changed on a $19.50 order. The [Blasto check](examples/local-shop/shop.blasto) uses 64-bit arithmetic to check the saved prices and total. The [browser](examples/local-shop/client.js) checks the reply against the pending key and counts before changing the shelf or clearing the tab. The [server](examples/local-shop/server.mjs) echoes the key on checkout. Receipt reads still omit it.

The [browser checks](examples/local-shop/browser.mjs) interrupt checkout after the database commits. A reload sends no order and a manual retry recovers the saved receipt. The [rules](examples/local-shop/shop.blastospec) keep old prices readable. On Node 24.15.0 and 24.22.3 the Wasm check accepted 478 receipts and refused 17,159 invalid inputs per version. The shop trusts the local host. A consistent reply can still be wrong. Closing the tab can lose the pending key.

## Limit a menu reply

The [React form](examples/react-quote/README.md#when-a-quote-is-too-large) allows 1,024 bytes for each JSON reply. One more space or a damaged name leaves the entries ready to retry. The [generated client](tools/http-client/README.md#limit-the-reply-size) counts decompressed bytes across chunks and decodes UTF-8 strictly. It rejects unpaired surrogates in JSON fields before sending or returning a value. Keep using an abort signal for timeouts. Callers who omit the option have no byte limit. One chunk, the decoded text and the parsed value can each take memory.

The [contract](spec/examples/menu-api.blastospec) covers text and size. [Client tests](tools/http-client/test.mjs) include a split emoji, invalid bytes, a misleading length header, a stalled cleanup and an HTTP delay. Checked TypeScript 5.4.5, 5.9.3 and 6.0.3. The [form tests](examples/react-quote/test.mjs) check the boundary, retry and keyboard focus in Chromium, Firefox and Playwright WebKit on Linux. Native Safari and phones still need testing.

## Check a booking after changing days

The [React planner](tools/react/README.md#check-a-booking-after-a-request) shows one row for four guests today and two for five tomorrow. [`createAsyncHook`](tools/react/index.mjs) starts a read in a client effect after the shared module loads. Changing the day aborts that read. A fresh attempt keeps an old answer out of view even after a switch back to the first day. Retrying a calculation leaves the module and the other planner alone.

The [checks](tools/react/test.mjs) cover server rendering, hydration, a failed load, invalid and stalled counts, late replies, refresh, retry and unmount. The [example](tools/react/example.tsx) uses an abort controller and a timer so TypeScript 5.4 can check it. Keep render callbacks synchronous and use this hook for repeatable reads with one scalar input. The [contract](spec/examples/react-seating.blastospec) covers both paths.

On Linux, React 18 and 19 each handled 128 input changes in Chromium, Firefox and Playwright WebKit. Every run used one module load. Late successes and failures left the newest answer alone. The checks included zero, negative zero, numbers, bigints, text and null. Native Safari and touch devices still need a run.

## Prepare the Flutter sale for iPhone and simulator

The [sale calculator](examples/flutter/README.md#prepare-the-ios-app) should show 400 cents at 20% and zero at 100%. Its [project builder](examples/flutter/check.py) shares the Swift example's archive checks. It selects a library by SDK and CPU so an Arm64 simulator gets its own build. The linker keeps the price function for [Dart](examples/flutter/lib/blasto_price.dart) to find. A Linux process supplied the same symbol to a compiled Dart caller. All 606 prices passed after a second binding closed.

On Linux, Flutter 3.50.4 compiled [both screens](examples/flutter/app/test/check_prices.dart) to Dart kernel files with iOS selected. All 386 phone objects, 386 Arm64 simulator objects and 288 Intel simulator objects matched their targets. A separate linker fixture retained the symbol for each target. The [generator tests](examples/flutter/test_ios.py) check project layout, incompatible inputs and failed builds. Xcode linking, signing, simulator and iPhone runs remain open.

## Keep the first price

In the source preview after 0.8.0, the [first offer](examples/first-price.blasto) sets the price. Tea stays at 150 cents and water stays free. [`getOrInsert`](docs/language/types.md#keep-the-first-price) works on a named local map. The key and default run once each in that order, even if the map has the key. Use `has` first if the default should run only for a missing key.

The [compiler checks](tests/phase0_types.rs) cover records, independent list copies, entries at both limits and the line and column of an insertion that exceeds a limit. The [editor checks](tests/lsp.rs) offer the local key and value types and leave the method out for read-only parameters. The [syntax cases](verification/syntax/v2.json) check the example, a missing price and a price of the wrong type.

Native and WASI matched 660 expected answers across ten key types and eleven value types. Both reported the same locations when a new entry exceeded 1,024 entries or 1 MiB of text. A local Worker matched native on 131 menus and five bad inputs. Chromium, Firefox and Playwright WebKit each checked 120 offers, 69 lists and six bad calls on Linux. Apple Safari and physical phones remain unverified.

## Start a Svelte seating planner

With a source build after 0.8.0, [create a Svelte app](docs/language/cli.md#start-a-svelte-project). Five guests need two rows. Raise the limit to five in [the seating rule](templates/browser/src/main.blasto) and the [component](templates/svelte/App.svelte) shows one row without moving the slider. The [build](templates/svelte/vite.config.mjs) generates the rule’s types before checking the component. A string guest count failed the first build before it wrote any site files.

The [CLI tests](tests/templates.rs) cover ten starters. Both aliases and flag orders gave identical Svelte files across four folder names. The [standalone test](examples/frameworks/svelte/starter.test.mjs) checked a production build, a missing Wasm file and live edits in Chromium, Firefox and Playwright WebKit. Across six sessions at 320 and 1024 pixels, four rule changes gave 192 correct answers without a page reload. These checks used Linux. Safari and physical touch screens still need separate testing.

## Start a Vue app with one command

With a source build after 0.8.0, [create a Vue planner](docs/language/cli.md#start-a-vue-project) and move the slider to five guests. Increasing the number of seats in a row changes **Two rows** to **One row** without resetting the slider. The [Vue component](templates/vue/App.vue) imports the same [Blasto calculation](templates/browser/src/main.blasto) as the React starter. Both projects carry the [Vite plugin](tools/vite-plugin/README.md) with them.

The [CLI tests](tests/templates.rs) cover nine starters. Both command names and both flag orders produced identical Vue files across four folder names. Repeating creation preserved all 16 projects. The [browser checks](examples/frameworks/starter.mjs) built new Vue and React projects outside the repository. Each build rejected a string guest count. In Chromium, Firefox and WebKit, the production page disabled the slider when the Wasm file was missing. A live rule edit kept five guests in all three browsers. The first npm install needs registry access or a populated cache. Check Safari on Apple hardware separately.

## Wait for both pottery bookings on shutdown

The second call to close the [booking pool](examples/booking/pool.mts) returned with neither receipt saved. When a worker exited before startup or during shutdown, a caller could wait forever. The [server](examples/booking/server.mts) and pool now share each shutdown among their callers. The pool tracks worker exits from startup and reports an unanswered job as unavailable. An interrupted write might already have committed. [Retry with the same ID](examples/booking/README.md#retry-from-a-client) to recover a saved confirmation.

The [tests](examples/booking/test.mts) checked two active writes, queued jobs, a restart and workers that stopped early. In 36 [shutdown and startup checks](examples/booking/README.md#close-the-workshop) on each of Node 24.15.0 and 24.22.3, all 96 close calls per version waited for both workers. All 36 confirmed bookings per version matched their SQLite receipts. The [rules](spec/examples/studio-booking.blastospec) cover the local workshop. Power loss and remote databases still need separate checks.

## Keep the dinner choice during a price edit

Saving [the menu](examples/expo/menu.blasto) used to leave six guests tomorrow at $600. A manual rebuild then reset the screen to two guests tonight at $198. The [optional watcher](examples/expo/README.md#change-a-price-while-the-menu-is-open) now tests and runs one copy of the file before replacing the local menu. Keeping the [screen](examples/expo/Restaurant.js) separate from app registration lets Fast Refresh preserve the [selection](examples/expo/preview.mjs).

Chromium, Firefox and Playwright WebKit kept the old preview open after a failed test. Raising the ribeye price to $83 changed the subtotal to $606 and closed the explanation. Removing verification hid Reserve. Restoring the original file brought back $600 and Reserve without a page reload. The [checks](examples/expo/watch.test.mjs) and [rules](spec/examples/expo-menu.blastospec) cover local builds. The Android and iOS exports passed their [bundle checks](examples/expo/bundles.mjs). Fast Refresh still needs testing on devices.

## Check the next bakery deadline

The [bakery demo](examples/jobs/demo.mjs) used to ask for two specific orders before sleeping. Now [one read](examples/jobs/bakery.blasto) gives the next order number and deadline across all 16 slots. An order due at 251 ms has 51 ms left at 200 ms. Only `take` can claim it. The [queue rules](spec/examples/bakery-jobs.blastospec) also cover expired leases.

The [tests](examples/jobs/test.mjs) check a new arrival, a delayed retry, renewal, cancellation and a tie between orders 2 and 10. Six readers left an expired third attempt untouched. Across eight schedules, 1,581 [deadline checks](examples/jobs/README.md#check-when-to-wake-up) matched an independent ordering of the saved records. All 1,152 record comparisons matched through 32 restarts of a private Redis instance. A worker still needs to check again when it wakes up.

## Add prices from different orders

The [subtotal helper](examples/order-subtotal.blasto) adds a list of prices for two different kinds of orders. The pickup costs 375 cents and the delivery costs 250 cents. A source build after 0.8.0 accepts a one-dimensional list of scalar values as a [required field](docs/language/types.md#add-prices-from-different-orders). Each item must have the declared type.

The [compiler tests](tests/phase0_types.rs) also read the first name in a guest list, handle an empty list and keep the guest count when returning the original record. Optional and nullable fields, nested lists and lists of records remain outside this requirement. The [language server tests](tests/lsp.rs) check completion, hover and Go to Definition for `prices`. The [syntax cases](verification/syntax/v2.json) cover both orders and two different rejections.

## Keep the receipt when a tab update fails

A $3.75 receipt used to appear beside “No confirmation” if the browser could not clear the pending key. Choosing **Shop again** then showed an empty cart and offered to retry the order. The [shop](examples/local-shop/client.js) now keeps the answer visible and offers [Retry tab update](examples/local-shop/README.md#finish-checkout-after-a-tab-error). This updates only the browser. The [rules](examples/local-shop/shop.blastospec) keep a declined cart available for editing after recovery.

The [browser checks](examples/local-shop/browser.mjs) covered two receipts and a stock rejection. Chromium, Firefox and WebKit each sent three orders even after two interruptions per checkout. Separate local checks interrupted the draft, receipt address and pending key. Reloading kept the original request without sending it. An explicit retry returned the saved receipt and left stock unchanged.

## Ask the Next.js server for the row count

The [Route Handler](examples/frameworks/next-server/app/api/seating/route.js) and [page](examples/frameworks/next-server/app/page.jsx) share the [guest check](examples/frameworks/next-server/app/seating.js). Five guests get two rows. A repeated count returns HTTP 400. When the production Wasm file is missing, the [JSON example](examples/frameworks/README.md#get-the-seating-as-json) returns HTTP 503 and the form keeps the guest count.

The [production tests](examples/frameworks/next-server/test.mjs) checked both webpack and Turbopack builds. The running servers recovered when the file was restored. On Turbopack, 176 queries gave matching answers across HTML, JSON and React Server Component requests. The [development tests](examples/frameworks/next-live.test.mjs) checked edits to the rule and an imported helper. The [spec](spec/examples/next-seating.blastospec) applies to the local Node.js server.

## Paste two rows into the flower order

The [flower sheet](examples/desktop-sheet/README.md#paste-several-cells) now checks the whole block before updating any cell. An invalid last price names C2 and leaves the sample at $324.50. With both prices valid, [Blasto](examples/desktop-sheet/order.blasto) returns 24 bunches and $193.00. Reloading without saving brings the previous order back.

The [shared checks](examples/desktop-sheet/exercise.mjs) ran in Linux Electron, Chromium and the staged Tauri page. A separate run in Chromium, Firefox and WebKit covered all 108 rectangles of two or more cells in each engine. Each run rejected 234 bad blocks. These checks used synthetic paste events. On a private Linux display, Ctrl+V in Electron also accepted two rows, rejected the bad price and pasted a single count. The native Tauri window still needs a paste check. The [rules](spec/examples/flower-sheet.blastospec) cover the editable range and saved copy.

## Check stock before price

A [drink order](tools/test-kit/example/stock.blasto) can total 250 cents even when the shop looks up the price before checking stock. The [case](tools/test-kit/example/stock.cases.json) asks for arguments 2, 3 and 2 in that order. The [kit](tools/test-kit/kit.mjs) verifies the count for each callback before building the example. It then checks every call before comparing the snapshot.

The [tests](tools/test-kit/test.mjs) kept a reviewed snapshot unchanged when the order was wrong. On Node 24.15.0 and 24.22.3, each set of 256 stock combinations passed twice in browser Wasm. Each version rejected 1,920 swapped calls and 3,072 schedules missing one call. The [rules](spec/examples/mock-order.blastospec) apply to synchronous callbacks with one unsigned 32-bit input and result. Ordinary coverage still counts calls from Blasto tests only.

## Stop a seating worker when the guest leaves

With a signal already cancelled, the [adapter](tools/browser-worker/index.mjs) used to send the startup message and wait for a timeout. Now it stops the dedicated worker before sending. The [page](tools/browser-worker/README.md#cancel-a-seating-calculation) can also cancel during loading or after a calculation starts. A separate flag records that the worker stopped because even `null` can be the reason.

The [checks](tools/browser-worker/test.mjs) ran fresh and persistent Wasm in Chromium, Firefox and Playwright WebKit on Linux. All 128 pending calls and a later call kept the cancellation reason. Another worker returned 7. The [rules](spec/examples/browser-worker.blastospec) cover the whole worker. Physical devices and Safari still need verification.

## Find cups in a range

The [pottery example](tools/sql-builder/README.md#find-cups-in-a-range) asks for cups numbered 2 through 4. The old JavaScript call ignored the new option and included 1 and 5. TypeScript rejected the option. The [builder](tools/sql-builder/index.mts) now checks the column and both values, then binds an inclusive range alongside the equality filters. The [tests](examples/booking/test.mts) return 2 and 4 and skip the bowl at 3.

On Linux, Node 24.15.0 and 24.22.3 each matched 12,168 independently calculated pages across SQLite BINARY, NOCASE and RTRIM comparisons. The [booking rules](spec/examples/studio-booking.blastospec) cover one range per ordered page. Keep a unique, stable sort key or pair for cursor pagination.

## Recover a chat receipt after reload

Maya sent **At noon?** and missed the reply. Owen answered **Perfect.** When Maya reloaded and tried again, Chromium showed her question twice in both saved rooms. The [chat page](examples/chat/client.js) now restores a submitted note and its send ID from the tab. The page waits for a manual retry. The [room](examples/chat/history.mjs) still validates each attempt.

The [browser checks](examples/chat/browser.mjs) exercise saved files and shared SQLite in Chromium, Firefox and Playwright WebKit on Linux. A reload sent no note. The manual retry left one copy. Acknowledgment cleared the saved draft. [Recovery](examples/chat/README.md#reload-after-sending) needs tab storage and the original note in the last 20. The demo uses fictional guests and plain text on one computer.

## Check a budget after packing

The [shop](examples/calendar-money/main.blasto) leaves USD 1.37 from USD 5 after packing 1.25 kg of apples. The [budget command](examples/calendar-money/budget.blasto) also accepts two amounts directly. [Money](examples/calendar-money/money.blasto) keeps the currency and [decimal subtraction](examples/calendar-money/decimal.blasto) widens both inputs before subtracting. Even the smallest amount minus itself gives zero.

The [comparison](examples/calendar-money/check.py) checks 72 balances and errors against Python on native, WASI and browser Wasm under Node. Chromium, Firefox and Playwright WebKit on Linux each matched integer arithmetic on 20,529 pairs and rejected 66 invalid inputs. The [shop rules](examples/calendar-money/shop.blastospec) cover two decimal places and three currencies. There is no conversion between currencies.

## Count several guest lists together

Pick two lists in the [guest counter](tools/browser-dom/README.md#count-several-guest-lists). A final name without a line break stays separate from the next file’s first name. The [browser adapter](tools/browser-dom/index.mjs) checks the count and combined bytes before reading. It decodes each file separately and passes a list of strings to [Blasto](tools/browser-dom/example/guests.blasto) in selection order.

The [browser checks](tools/browser-dom/test.mjs) cover repeated file names, a malformed second file, reversed completion order, reselection, reset and disposal. Chromium, Firefox and Playwright WebKit each accepted 425 combinations, refused 94 before reading and rejected four malformed selections on Linux. The files were synthetic. Physical pickers and Safari still need testing. Replacing the selection ignores the old result, though an earlier read can still finish.

## Correct one field with Quick Fix

In [the ticket message](examples/nested-ticket.blasto), type `ticket.seat` and choose **Change field to `seats`**. The [server](src/lsp.rs) uses the name and range from the latest spelling check. The editor receives one edit for the current document version. The user chooses whether to apply it.

The [protocol tests](tests/lsp.rs) cover a field after an emoji, a closed file and an unsaved change to an imported interface. A selection outside the field or an outdated diagnostic gets no edit. The [VS Code test](tests/vscode-host.cjs) applies the fix in a guard, a message and an error case. In one packaged run the underline appeared while the first menu request returned only built-in actions. The test now waits up to 50 short intervals for the action. It still checks the exact edit, the restored file and the disappearance of the fix. This preview needs a client that sends the matching diagnostic and supports code actions with versioned edits. Desktop testing covers VS Code on Linux.

## Catch a misspelled seat count

Changing `ticket.seats` to `ticket.seat` in [the message](examples/nested-ticket.blasto) used to leave the editor quiet until a compiler check. The [language server](src/lsp/symbols/fields.rs) now uses the compiler’s binding for each read and its [field spelling rule](src/frontend/records.rs). It marks just the field and suggests a name if exactly one is close.

The [editor tests](tests/lsp.rs) check the range after an emoji, a hidden name and an unsaved edit to an imported interface. The [desktop test](tests/vscode-host.cjs) makes and repairs three mistakes in VS Code on Linux. This check needs a mapped program and an explicit type on the record or matched input. It skips generic records, calls, inferred types and ambiguous spellings. Keep running `blasto check` for other errors.

## Find the fields in a ticket reply

In [the ticket example](examples/nested-ticket.blasto), a successful reply can contain a ticket or no answer yet. The [language server](src/lsp/symbols/fields.rs) reads both sides of the result. It finds the seat count in the guard and message, and the reason in a failed reply. On the previous build all three lookups came back empty.

The [editor tests](tests/lsp.rs) cover one inner choice, a list of records, a local helper and an outer name that returns after the match. The editor skips deeper nesting and patterns that reuse a local or imported wrapper name. The [VS Code test](tests/vscode-host.cjs) checks completion, hover and definitions at all three sites. Desktop testing here covers VS Code on Linux. Cursor, Windows and macOS still need a run.

## Tell zero seats from a missing answer

The [reservation reply](examples/nested-reply.blasto) now matches `Result.Ok(Option.Some(left))` directly. The [parser](src/frontend/enums.rs) tracks inner cases separately for each outer variant. When a guard can fail, both levels of coverage go back to their previous state. The [editor check](tests/lsp.rs) follows the binding into the guard and result and keeps the outer record for the next arm.

The [syntax cases](verification/syntax/v2.json) cover a reservation expression and imported enums in a statement on native and WASI. The [compiler tests](tests/phase0_types.rs) check duplicates, missing cases, skips and fallbacks. The [guide](docs/language/types.md#read-a-choice-inside-another-choice) limits nesting to one inner variant in a single outer value. For more levels, match the bound value separately.

## Keep the tea menu open during a database restart

The [tea route](examples/tea-price/menu.blasto) gives separate answers for an unavailable menu, no tea, free tea and a bad price. It reads up to two rows to catch duplicate prices. Ten Blasto tests cover the price and fallback rules. The [HTTP check](examples/tea-price/test.mjs) used a temporary SQLite file for 12 replies, including recovery after the menu table disappeared.

The [restart check](examples/tea-price/README.md#restart-a-disposable-database) kept one native menu process running for 27 replies on PostgreSQL 17.12 and another for 27 on MySQL 8.4.13. Each showed $3, handled a read during an outage and returned $4 on the next visit. Twelve concurrent requests got $4. After a second restart with no read during the outage, all 12 new requests got $5.

Both databases used private local sockets on Linux. The [pool](docs/language/sql.md#read-again-after-a-restart) can replace a connection. These checks leave network failover, interrupted writes and D1 for separate tests.

## Read a menu at the SQL reply limit

The [SQL tests](tests/sql_values.mjs) now check [reply sizes](docs/language/sql.md#check-the-reply-size) in native `blasto:sql` on SQLite, PostgreSQL 17.12 and MySQL 8.4.13. Both `query` and `queryOne` returned exactly 1 MiB of JSON with escaped newlines. One more byte gave the size error. A small read then worked in the same program. The pool may choose another connection.

On both local servers, a binary value fit as one base64 field but needed two extra bytes in an array. The tests also kept the last two digits of a large decimal price, a leap day, two bytes and a null. MySQL needs a text collation for the newline test because a binary result arrives as base64.

The [menu example](docs/language/sql.md#save-a-menu) ran twice on SQLite. The [separate PostgreSQL module](tests/postgres_native.mjs) passed its native tests. These runs used private local sockets. The Worker test supplies a D1 error. Real D1, network failures and server restarts still need separate checks.

## Find which interfaces implement Shipping

In [parcel rates](examples/parcel-rates.blasto), Go to Definition already found `Shipping`. The [language server](src/lsp/references.rs) now lists both [implementing interfaces](src/frontend/traits.rs) and finds the two `implements` names and the [bound](src/frontend/types.rs) on `T`. With declarations included, Find References shows four locations.

The [editor tests](tests/lsp.rs) keep a second trait, literal text and method calls separate. The [VS Code check](tests/vscode-host.cjs) asks from each of the four names. The file must be complete enough to map. Trait names remain private to the entry file. Rename is unavailable for them.

## Compare the pickup and delivery prices

In [parcel rates](examples/parcel-rates.blasto), **Go to Implementations** on `method.quote` opens the two price rules. The [server](src/lsp.rs) used to report an unknown command. It now uses the [same method locations](src/lsp/references.rs) as Find References and leaves out calls and the signature. Use Go to Definition for a direct call to one helper.

The [language server tests](tests/lsp.rs) cover both starting points, a trait without implementations and a call hidden by a local binding. The [desktop test](tests/vscode-host.cjs) asks VS Code for both implementation names and their positions. This works on trait methods in a mapped entry file. Looking up implementations from a type name remains open.

## Find the shipping methods behind a quote

In [parcel rates](examples/parcel-rates.blasto), Find References used to return nothing for `method.quote`. The [parser](src/frontend/traits.rs) now records each bound call with the method it selected. The [language server](src/lsp/references.rs) uses the interfaces that implement that trait to include direct calls. With declarations included, the example shows four names. They are the signature, two implementations and one call.

The [editor tests](tests/lsp.rs) cover a direct call after an emoji, a hidden parameter and two traits that use the same name. The [VS Code check](tests/vscode-host.cjs) asks from each of the four sites. The search needs a file that the compiler can map. It lists possible targets even if a program uses just one. Trait methods remain private to the entry file and cannot be renamed through the editor.

## Recover from a stalled download in eight seating apps

React and SolidJS still showed “Loading…” after nine seconds when a local server stopped before the headers or partway through the Wasm file. The [four shared starters](examples/frameworks/seating.js) and the [four additional apps](examples/web-more/README.md) now give the Wasm load eight seconds. If it times out, the slider stays disabled and the page shows **Could not load seating.** Reload to start again with four guests. The timer starts after any JavaScript imports. A background tab or compilation can delay the message.

The [keyboard checks](examples/frameworks/compat/seating.mjs) hold a download open in each app. Separate local server checks on Linux measured when Chromium, Firefox and WebKit closed the connection. After a reload, moving to five guests showed **Two rows**. Check Safari and physical devices separately.

## Retry a stalled React seating calculation

Two open planners could show “Loading seating…” indefinitely if the server sent only part of the Wasm file. The [example](tools/react/example.tsx) now gives each shared attempt an [eight-second signal](docs/language/cli.md#cancel-a-wasm-load). A retry gets a fresh signal. Other apps keep their existing loading policy.

The [React checks](tools/react/test.mjs) cover focus, pointer entry, a missing file and a timeout. In a separate check with two planners, Chromium, Firefox and WebKit on Linux closed the stalled connection in about eight seconds with React 18 and 19. Closing and reopening a planner left the request count at one. Pressing Enter on **Try again** started one new download for both planners. Moving one slider to five guests left the other at four. Background tabs and compilation may delay the retry button.

## Cancel a Wasm load from the app

The [shop](examples/local-shop/client.js) now sets its time limit in one call to the [generated loader](src/browser.mjs.template). A signal cancelled before the call used to leave both a fetch and a compiled module usable. Now both reject with the original reason and the loader makes no request. The [Node loader](src/browser/node.mjs.template) also passes the signal to the file read.

The [adapter checks](tests/browser.mjs) cover an interrupted read, the response body, compilation, TypeScript and a helper called after the signal ends. The [shop checks](examples/local-shop/browser.mjs) cover an interrupted download and retry. On Linux, Chromium, Firefox and WebKit each stopped two downloads and kept a third load usable. In the installed npm package, 12 of 24 simultaneous loads were cancelled. The other 12 returned “Two rows”. Compilation itself cannot be stopped. A caller that needs a new attempt must use a fresh signal.

## Reopen a cart when the rules download stalls

With either a saved cart or a pending order, Chromium still showed “Opening the shop…” after nine seconds when the server stopped sending the pricing rules. The [shop](examples/local-shop/client.js) now gives each download eight seconds, including the response body. It still refuses redirects and other origins. The [Blasto loader](src/browser.mjs.template) checks the compiled module against the expected functions. The timeout covers the transfer. Compilation can take additional time.

The [browser check](examples/local-shop/browser.mjs) holds the rules download open during a reload. A separate local server stalled before the headers and partway through the body. Chromium, Firefox and WebKit on Linux closed all six connections in about eight seconds. Retrying restored the $39.75 draft or the $19.50 pending request. No order was sent. Keep the tab open until [checkout](examples/local-shop/README.md#follow-an-order) finishes.

## Check the files installed from the editor package

The [desktop runner](tests/vscode.mjs) takes an optional path to a local VSIX. It installs the package in a temporary profile. The [extension test](tests/vscode-host.cjs) checks which copy VS Code loaded before looking up a method. This catches a missing client dependency even when the source checkout has its own dependencies installed.

VS Code 1.109.5 on Linux ran the same seven checks with the source and the [installed package](editors/vscode/README.md#check-a-local-vsix). The package came from the documented VSCE 3.6.2 command. A damaged archive failed during installation. The ordinary editor window asked for workspace trust, which an automated test window could not answer. These checks use the extension development host. A normal interactive install, other editors and other operating systems still need separate checks.

## Test the language client in VS Code

The [desktop checks](editors/vscode/README.md#test-the-extension-in-vs-code) run the source extension in a separate profile. The [test](tests/vscode-host.cjs) checks hover and completion, waits for a diagnostic to appear and clear, then follows the guest counter to its definition and checks every reference. Renaming it leaves the helper of the same name alone. Adding a closed file to the workspace clears the missing import in the market example.

VS Code 1.109.5 passed on a Linux virtual display with networking isolated. A separate check showed that [the runner](tests/vscode.mjs) fails on a missing executable, an error exit or a successful exit without the test report. Each temporary folder was removed. Cursor, packaged extensions, keyboard shortcuts, Windows and macOS remain unverified.

## Find a string method while editing the drink search

The editor gave no suggestions or hover help for `term.trim()` in [the drink search](examples/menu-search.blasto). The [language server](src/lsp/symbols/members.rs) now gets the 26 string operations from the builtin catalog. It leaves the string itself out of the argument list and shows `length` as a property.

The [editor tests](tests/lsp.rs) cover the search, a partial name after an emoji, a hidden local and a helper with a matching name. A separate check sent all 26 examples through the server for a parameter, an annotated local, a literal, a helper result and a list item. All 130 examples passed diagnostics. Completion and hover matched the catalog at 970 positions. Another 130 partial edits replaced only the member. These checks used the server over standard input and output. A graphical editor remains unverified. Save a chained result in a typed local to get suggestions on it.

## Keep the lunch entries when the menu stops replying

A stalled quote could leave the form disabled until the guest cancelled. Each [React form](examples/react-quote/app.tsx) now gives its request [ten seconds](examples/react-quote/README.md#when-the-menu-stops-replying). The timer aborts the request and shows a retry message even if a response reader keeps waiting. Completing, editing or cancelling a request clears its timer.

The [browser test](examples/react-quote/test.mjs) first reproduced the missing timeout in Chromium. It now holds all three replies until after the guest tries again. A separate loopback check in Chromium, Firefox and WebKit on Linux saw all nine connections close in about ten seconds. Keyboard focus stayed in the drink field and all three forms kept their values. Browser scheduling can delay the message. Stopping a request cannot reverse server work.

## Stop a platform lookup when the departure changes

The [tour form](tools/browser-dom/README.md#stop-an-earlier-request) can now give Fetch a fresh signal on every read. The [adapter](tools/browser-dom/index.mjs) ends the previous signal before checking the next input. If an abort listener asks for a new read or closes the form, the older read stops there. Existing `bindOutput` calls still receive only the values from their controls.

The [browser tests](tools/browser-dom/test.mjs) checked late replies, invalid input, resets and disposal. A separate loopback test compiled the guide with TypeScript 5.9.3 and 6.0.3 and ran it with simulated touch on Linux. Chromium, Firefox and WebKit each closed ten stalled requests, five before headers and five during the body. All 18 follow-up requests showed platform 2. A host must pass the signal through. Running Wasm and work already done on a server cannot be cancelled this way.

## Pause when the group runs out of seats

The [seat count](tools/debugger/seats.blasto) drops from four to two. The [debugger](tools/debugger/README.md#compare-guests-with-the-seats-left) now accepts `break 5 if guests > seats`. It checks that both names belong to the target line and reads them in the current call on each visit. It pauses once, with three guests and two seats. A misspelled name leaves the previous breakpoint in place.

The [native tests](tools/debugger/test.py) checked changing counts, text and Boolean parameters, mixed values and lists. A separate comparison checked 42 conditions on 56 calls, including both 64-bit limits. All 448 expected stops occurred in order and program output matched a normal run. Only whole numbers support ordering. Keep conditions to a single comparison in a trusted native program.

## Confirm the table the guest booked

If a database trigger changed Maya to Owen while saving a reservation, the [studio](examples/booking/README.md#check-the-booking-before-replying) still confirmed Maya. The [worker](examples/booking/worker.mts) now checks all five fields in SQLite after the booking and any receipt insert. Both writes roll back on a mismatch. A losing claim rolls back too.

Both [regression tests](examples/booking/test.mts) first returned 201 for changed bookings. On Node 24.15.0 and 24.22.3, a separate test changed or removed the row in 22 cases per version. Another 28 cases per version used columns that ignore case or trailing spaces. Every changed booking returned 503, left no receipt and allowed another attempt. Chromium, Firefox and WebKit passed the reservation flow on Linux. Changes to other rows or after commit still need separate checks.

## Check the group before moving a booking

The [studio](examples/booking/README.md#check-saved-bookings-at-startup) used to accept a migration that seated three people at a two-seat table. The [runner](examples/booking/migrate.mts) now uses the same [plan](examples/booking/studio.blasto) as the server. It checks the final rows and receipt links before committing, including on a restart with no new steps. A failed upgrade leaves the previous rows and migration history in place.

The [tests](examples/booking/test.mts) reproduced an invalid restart, an invalid upgrade and a receipt without a booking. Node 24.15.0 and 24.22.3 passed the fixes. A separate SQLite check tried 648 combinations on each version. All 24 valid bookings reopened and all 624 invalid changes rolled back. Chromium, Firefox and WebKit passed the reservation and retry flow on Linux. Existing errors still need a separate repair. Check production databases, triggers and receipt contents separately.

## Recover a draft when the room stops replying

The [chat page](examples/chat/client.js) could leave a note locked if its receipt never arrived and the socket stayed open. The sender now waits ten seconds before reconnecting. The tab keeps receiving notes and leaves the [retry](examples/chat/README.md#try-again-after-a-lost-reply) to the guest. Only the current socket can clear the draft.

The [two-tab test](examples/chat/browser.mjs) reproduced the lock in Chromium with file and shared SQLite history. Both modes passed after the fix in Chromium, Firefox and WebKit on Linux, including a late receipt during a later send. In a separate test each browser also lost a request before it reached the server. The draft unlocked in about ten seconds, the feed stayed open and the manual retry kept the original ID. The room still remembers only the last 20 notes. Reloading the page loses the draft.

## Keep a seat code while changing its label

In the [seat labels](examples/seat-labels.blasto), `seats.entries()` starts both names with the same value. Changing the label leaves the code and the set alone. The [set iterator](src/types/collections.rs.template) saves the sorted values once and copies each value again when its turn arrives. The loop still counts every distinct starting value before it begins. Use a named set and two bindings in the loop. To keep a list, use `values()`.

All ten set item types gave matching answers on native and WASI. An early exit still needed two iterations for two names. At 48 sizes through 1,024 values, the native program, WASI, CGI, a local Worker and the browser module agreed after the loop replaced the set on the first turn. Chromium, Firefox and WebKit each passed 96 calls on Linux. The [editor](docs/language/cli.md) passed 140 completions, 140 hovers, 140 partial edits and 40 reference checks. Desktop editor testing remains open.

## Check a price from Python without a window

The [Python check](examples/managed/README.md#check-the-python-caller-on-one-computer) now accepts Windows and macOS alongside Linux. Python and C# share the [library checks](examples/managed/check.py). Each call to the [test script](examples/managed/tests/check_price.py) ends before the next file is copied so Windows can release the DLL.

Linux x86-64 passed 606 prices, invalid inputs, recovery and error mapping with Python 3.12 and 3.13. Each version also passed eight desktop tests and 24 simulated combinations of host and available files using Linux libraries. The combined Linux run passed for Python, Java and C#. The C error fixture exported the expected function for Windows x64 and macOS on Intel and Apple silicon. Check the full commands on Windows and macOS.

## Edit the Next.js slider with Turbopack

An error while building a Wasm asset could reload the page and lose the guest count. For the [Turbopack development command](examples/frameworks/README.md#edit-the-slider-with-turbopack), the [loader](examples/frameworks/next/seating.cjs) now returns the rule or a short error as JSON. React keeps the last working rule with a warning. A new tab waits for a valid rule. Start with a successful build and restart after a signature change.

On Linux with Node 24.22.3 and Next.js 16.5.3, the [edit tests](examples/frameworks/next-live.test.mjs) passed for both clients and both servers. A separate run kept three, five and seven guests selected in Chromium, Firefox and WebKit through 36 answer checks and nine warnings. Both static exports contained one Wasm file matching the kit. Safari and real devices still need checks.

## Export the seating slider with Turbopack

The [static Next.js export](examples/frameworks/README.md#export-the-nextjs-client-with-turbopack) built successfully but displayed **Could not load seating.** Turbopack gave the Wasm file a root-relative path and the module a file URL. The [browser adapter](src/browser.mjs.template) now resolves that path on the page with the browser's URL constructor. The [loader tests](tests/browser.mjs) check the page port, origin, credentials, redirect policy and ordinary sibling files.

With Next.js 16.5.3 on Linux, Chromium, Firefox and WebKit each checked all eight guest counts using automatic lookup, a root-relative path and an explicit URL. All nine runs disabled the slider after a blocked download and recovered on reload. Firefox revalidated the file with HTTP 304. The webpack export, three Vite apps and browser starter passed in Chromium. Client live edits still use webpack.

## Edit the seating rule with Turbopack

The [development command](examples/frameworks/README.md#edit-with-turbopack) gives Turbopack access to the shared seating rule. The [server loader](examples/frameworks/next/seating.cjs) watches imported helpers and tells the developer which command to restart if a signature changes. Webpack remains the default.

On Linux with Next.js 16.5.3 and Node 24.22.3 the [two edit tests](examples/frameworks/next-live.test.mjs) recovered after compiler errors and a missing helper. The nested test copies use the outer lockfile to find their dependencies. The Turbopack command in a separate project with its own dependencies also returned 128 expected HTML and Server Component responses through eight versions of the rule. The packaged Wasm stayed unchanged. Both production builds passed the retry tests. Live editing for the Next.js client still uses webpack.

## Build the seating server with Turbopack

The [Next.js server example](examples/frameworks/README.md#build-the-server-with-turbopack) has a second production build. Turbopack links to the local seating package with a relative path. The [retry test](examples/frameworks/next-server/test.mjs) used to copy that link as an absolute path, so a copy without its own Wasm file still answered **Two rows**. Preserving the link let the test exercise the missing file and restore it without changing the original app.

On Linux with Next.js 16.5.3 and Node 24.22.3, webpack and Turbopack both passed the three server tests. Chromium, Firefox and WebKit kept the guest count with JavaScript on and off through missing, incomplete and mismatched files. Each server handled 64 simultaneous requests after recovery. This production check covered Linux. Check link handling on Windows and macOS.

## Check a price from C# on the build host

The [C# binding](examples/managed/dotnet/Price.cs) picks the file produced by the host build. It refuses linked kits and files, including Windows reparse points. The [test driver](examples/managed/check.py) puts loadable files under the other two names and checks that they are ignored.

Linux x86-64 passed 606 prices per caller with .NET 10, Python 3.12 and OpenJDK 21. An isolated test assembly simulated three systems and eight combinations of files per system using Linux libraries. The C error fixture cross-compiled with Clang for Windows x64 and macOS on Intel and Apple silicon. Each exported the versioned function. The [native checks](examples/managed/README.md#check-the-c-app-on-one-computer) still need Windows with MSVC and macOS with Xcode tools.

## Open the calculator on its build host

The [Python calculator](examples/desktop/README.md#build-on-macos-or-windows) now chooses the native price library for Linux, macOS or Windows. The test process exits before its temporary folder is removed so that it can release the DLL. The app still checks the price before copying the folder.

Linux x86-64 passed the keyboard checks and 606 prices with Python 3.12 and Tk 9.0 and with Python 3.13 and Tk 8.6. Both moved packages still printed `$4.00`. The file names matched Rust for six target names. A simulated loader checked all 24 combinations of host and available files on each Python version. Native Windows and macOS package and window tests remain open.

## Time a rejected market order

The [mixed benchmark](examples/observed-api/README.md#time-prices-and-rejected-orders-together) checks six prices and two rejected orders in every cycle. It keeps separate latency samples for HTTP 200 and 400 and reports the overall request rate. The original comparisons still time only prices.

The [tests](examples/observed-api/test.mjs) count HTTP replies independently of the report. Both comparisons matched all 16,000 timed responses on a shared Linux host. One and four workers each led two pairs. Node.js led three pairs against one Blasto worker. The local client opens a new connection for every request and shares the host with the servers. Repeat on an idle host with your own workload.

## Count guests from a file

The [guest counter](tools/browser-dom/README.md#count-guests-from-a-file) passes the selected file's text to a Blasto helper on the device. The binding checks every input before opening any file. It reads one file per picker and skips the calculation if a newer choice arrives first. The read itself can finish in the background.

Chromium, Firefox and WebKit counted the same guests without a network request after selection. All three accepted 1,000 bytes, rejected 1,001, recovered after malformed UTF-8 and ignored a late read. These checks used synthetic files on Linux. Safari and physical file pickers still need testing.

## Find the row on each seat

The [seat reply](examples/seat-reply.blasto) prints `A, B` for two seats and `Full` for a failed booking. The [editor](docs/language/cli.md#see-errors-as-you-type) used to lose both field definitions when one side of a reply held a list. It now reads the two types separately and follows the list to each item. A list in `Option.Some` works the same way.

A local language server check covered 48 programs, 336 cursor positions and 416 unfinished edits. [Editor tests](tests/lsp.rs) cover callbacks, loops, a checked lookup and a local name hiding the list. Stick to one list level. The check used the language server directly. Desktop VS Code and Cursor still need a manual check.

## Check how many snacks fit

The [generated client](tools/http-client/README.md#check-how-many-snacks-fit) already checked the number of items before sending a request. A form can now read that limit with `listLimit`. The helper follows the same field names and list steps as `integerLimits`. Regenerate the client when the API changes.

In the [browser check](examples/frameworks/compat/http.mjs), Chromium, Firefox and WebKit kept 1,024 numbered labels in order through Wasm and a local Blasto server. A 1,025th label stopped the request in each browser. TypeScript and JavaScript agreed on 232 paths in two generated clients. List capacity alone cannot guarantee that a request fits in the 1 MiB body limit.

## Pause for tea by name

In [tea orders](examples/tea-orders.blasto), `break 6 if name === "Tea"` skips cake and pauses before tea. The [debugger](tools/debugger/README.md#stop-for-a-drink-by-name) keeps spaces inside the quotes and checks the spelling against the same display used by `print`. A bad edit leaves the previous breakpoint in place.

The [native checks](tools/debugger/test.py) cover quotes, escapes, empty names and mixed types. All 1,152 text comparisons matched the expected stops. Integer comparisons still produced 2,016 stops across 252 runs. Ordering remains limited to whole numbers. Use the debugger only with small trusted local programs.

## Return a list of parcel charges

The [receipt](examples/parcel-fees.blasto) gives one charge for pickup and one per parcel for delivery. A [trait method](docs/language/types.md#list-the-charges-on-a-receipt) can now return a list of the same kinds of values it accepts. The compiler checks the result type on every implementation. A caller can add an item even when it leaves the list type off the local declaration. Completion and hover keep both pairs of brackets in `fees(weights: u32[]): u32[]`.

Native, WASI and a local Worker agreed on 144 totals, including empty orders and 1,024 parcels. For all 11 scalar item types, adding to one result left another alone on native and WASI. Changing the item type or removing the result brackets failed the check. Keep traits private in the entry file. The result can have one list dimension. Lists of records, nested lists and browser exports using these implementations remain unsupported.

## Review failed bakery orders

The [bakery](examples/jobs/README.md#review-failed-orders) used to show failed orders in whatever order Redis returned them. The same eight orders appeared in four sequences over three restarts. The [worker](examples/jobs/bakery.blasto) now sorts the IDs for display. Claims still use the earliest due time.

The [queue checks](examples/jobs/test.mjs) cover all 16 slots and a mix of retries, expired leases, cancellations and completed orders. Reading the list left every saved record unchanged across a private Redis restart. The example still reads the entire queue and limits it to 16 orders.

## Search a drink menu on the device

The [menu rule](examples/menu-search.blasto) already ran in Wasm, but connecting a search box raised a type error. The [drink finder](tools/browser-dom/README.md#find-a-drink) now shows Café latte for café. Clearing the field passes an empty string. Pressing Enter keeps the result on screen. The menu still limits the search to 60 UTF-8 bytes.

The [browser checks](tools/browser-dom/test.mjs) cover reset, a missing Wasm file, the byte limit and invalid contact details. Search, email, URL and telephone inputs each need a matching binding. In each of Chromium, Firefox and WebKit, all 1,920 reads agreed with that browser’s value and validity. Firefox accepted a sample accented email domain that the other two rejected. Check contact details again on the server.

## Reduce a Vite download

On Linux with Rust 1.88, the [tour price](tools/browser-size/example/tour.blasto) alone took 80,459 bytes. The [Vite option](tools/vite-plugin/README.md#reduce-the-wasm-download) brought it to 65,527 bytes. Gzip estimates fell from 32,914 to 27,238 bytes. Vite 7 and 8 gave the same results for all 256 inputs and both rejected 256 as out of range.

The [plugin](tools/vite-plugin/test.mjs) and [React planner](tools/react/vite.test.mjs) use the same metadata filter as the Rollup example. Vite hashes the finished bytes. The [React starter](examples/frameworks/react/starter.test.mjs) includes the filter for projects outside the checkout. Leave this option off for debugging. Vite still bundles every function listed for an imported entry.

## Check a weekly estimate before showing it

The [usage dashboard](examples/saas-dashboard/README.md#check-a-weekly-estimate) accepted a sample reply with no extra minutes and a $123.45 overage. The browser now checks all five totals before showing the week. The same reply hides the report and offers **Try again**. A correct reply restores the $0.00 estimate.

The [host tests](examples/saas-dashboard/test.mjs) compare the check with the Blasto module at the plan limit, above and below it and with seven maximum days. The [browser tests](examples/saas-dashboard/browser.mjs) changed one total at a time in Chromium, Firefox and WebKit. Keep the eight-cent rate and rounding in sync with the host. The example uses synthetic counts and cannot detect incorrect source data if all totals agree with it.

## Update a React ticket price on save

Changing the [ticket rule](tools/react/planner/src/tickets.blasto) from $4 to $5 used to leave five tickets at $20 until the next input. The page also had a fixed $4 label. Now [both prices](tools/react/README.md#refresh-a-price-on-save) come from the rule. After a Vite update, `refresh()` gives React a fresh snapshot of the loaded API. The group keeps its name and sees $25 right away.

The [browser test](tools/react/vite.test.mjs) edits the rule, moves the price to a helper, breaks that helper and fixes it. Chromium, Firefox and WebKit on Linux kept the form and showed the corrected total. The listener runs after any hot update. Keep the exported signature stable. A full reload can still clear the form. Safari and mobile devices need separate checks.

## Find the price shared by tea and cake

In [the price example](examples/priced.blasto), `pair` doubles the price of tea or cake. Completing `item.` now offers `cents`. Go to Definition leads to the field in `Priced`. The [editor guide](docs/language/cli.md#see-errors-as-you-type) also covers a list of priced items.

The [language server tests](tests/lsp.rs) check direct inputs, imported fields in loops and callbacks, local names and partial edits. A separate check changed an imported interface without saving and followed seven reads back to the original price after closing the file. Use a plain interface with required scalar fields. The editor does not guess extra fields from the records passed to the helper.

## Find the inputs for a shipping quote

The [shipping](examples/shipping.blasto), [box](examples/box-rates.blasto) and [parcel](examples/parcel-rates.blasto) examples all call `quote`. The [editor](editors/vscode/README.md#complete-a-name-after-a-dot) now shows whether to pass nothing, a box count or a list of weights. Go to Definition opens the method in the trait shared by pickup and delivery.

The [language server tests](tests/lsp.rs) check a hidden parameter, a dotted helper with the same name and a partial edit inside a string expression. The server reads unsaved text. It follows a direct parameter with a trait bound in this file. Method rename and listing implementations remain separate work.

## Price a list of parcels

The [box example](examples/box-rates.blasto) can charge per box. To charge by weight, [pass a list](docs/language/types.md#pass-a-list-of-parcel-weights) to the same method on two different records. In [parcel rates](examples/parcel-rates.blasto), pickup and delivery read the same list. A method can also read a list returned by a helper.

Native, WASI and a local Worker agreed on 34 quotes for orders of up to 1,024 parcels. The [compiler tests](tests/phase0_types.rs) check list literals, caller changes and a wrong item type. A raw `bytes` value cannot stand in for `u8[]` at a method or helper call. Trait methods still return scalars. Keep traits private in the entry file.

## Read the words from a streaming reply

Passing the [practice service](examples/streaming/service.mjs) directly to a plain text reader filled the card with event fields. The [event reader](tools/async-js/README.md#read-server-sent-events) now gives a JavaScript decoder each complete message. The [card](tools/async-js/example/answer.blasto) saw three growing drafts and accepted Tea takes about three minutes.

The [package tests](tools/async-js/test.mjs) cover split lines, malformed data, limits, cancellation, private npm imports and the Wasm rule. In each of Chromium, Firefox and WebKit on Linux, 840 byte splits preserved both events. Stopping at each of 256 events in a single read released the reader without decoding another event. The [limits](examples/streaming/card.blastospec) suit short replies. The reader has no retry or resume support. Check Safari and physical devices separately.

## Ask for a new departure when a tour sells out

The [tour form](tools/browser-dom/README.md#choose-a-departure) kept showing Meet at 10:45 after the 11 am departure sold out. The [browser adapter](tools/browser-dom/index.mjs) now reads enabled choices from the same group and form. A disabled radio button cannot supply the time or block a valid choice. A single selection menu also needs an enabled choice. A valid empty string still reaches the helper.

The [tests](tools/browser-dom/test.mjs) cover an unavailable departure, reopening it, validation and reset. An extra comparison used browser form data and [the choice rule](spec/examples/tour-form.blastospec). In each of Chromium, Firefox and WebKit on Linux, all 1,024 radio cases and 1,024 menu cases agreed. The previous adapter disagreed on 832 radio cases and 816 menu cases per browser. Check Safari and physical devices separately.

## Leave closed stops off the route

When the pier closed, [the tour form](tools/browser-dom/README.md#choose-tour-stops) still showed Market → Pier. Browsers keep disabled options in `selectedOptions`. The [adapter](tools/browser-dom/index.mjs) now checks the menu and its options on each read. If a required menu has no enabled selection, it waits to call the [itinerary helper](tools/browser-dom/example/booking.blasto).

The [browser tests](tools/browser-dom/test.mjs) cover closing and reopening stops, disabled groups and fieldsets, required menus and reset. An extra check compared the list with `FormData` and applied [the required menu rule](spec/examples/tour-form.blastospec). In each of Chromium, Firefox and WebKit on Linux, the mismatches fell from 3,670 to zero across 4,096 combinations. This change covers multiple selection menus. Check Safari and mobile devices separately.

## Look for a row with two free seats

In [the seat finder](examples/available-rows.blasto), the editor used to show nothing after `seats.`. The [language server](src/lsp/symbols/members.rs) now offers 26 ways to read the list. The hint for each search explains how to handle a miss. String lists also offer `join`. The server gets the item type from an annotation, a saved helper result or a saved copy of map values.

The [editor tests](tests/lsp.rs) cover the two searches, hidden names and callback types. Over pipes, the server replaced just the member name in 551 unsaved edits and returned help for all 79 completed names. The compiler checked all read operations for each of the eight integer types, booleans and strings. Suggestions for changing lists, records and nested lists remain open. Check desktop editors separately.

## Look up a map operation in the editor

In [the tea orders](examples/tea-orders.blasto), the editor used to leave `orders.` empty. It now offers ten choices, including `set(string, u32): void`. A function can read a map input, so it gets seven choices. The [language server](src/lsp/symbols/members.rs) takes the signatures from the compiler catalog. It adds help for `length`, the `entries()` loop and the `clear()` statement.

All 37 uses of the suggested operations compiled. The server replaced just the member name in 171 unsaved edits and returned help for 30 completed names. The [tests](tests/lsp.rs) use the editor protocol over pipes. Check VS Code and Cursor separately. The lookup covers simple key and value types. It skips nested types and chained calls.

## Make one label per name

The [guest list](examples/guest-list.blasto) turns Mia, Jo and Mia into `Jo, Mia`. The compiler used to accept `keys()` only on maps. Each set value is its own key, so the [set implementation](src/types/collections.rs.template) uses the same sorted copy for `keys()` and `values()`. Editing the copy leaves the set unchanged. Clearing the set leaves the labels in place.

All 1,026 lists matched an independent sort by UTF-8 bytes in the native program, a local Worker, Node, Chromium, Firefox and WebKit. The cases included an empty set, repeated names and 1,024 distinct values. The [editor](docs/language/cli.md) offered `keys()` for local sets and read-only inputs. All 72 sample calls and property reads compiled. The checks used the language server over pipes and browsers on Linux. Check desktop editors and Safari separately.

## Keep TypeScript 6 in a React app

npm rejected TypeScript 6.0.3 when installing the [React adapter](tools/react/README.md#add-the-preset-to-a-react-app). The adapter now accepts TypeScript 5 from 5.4 onward and TypeScript 6. A JavaScript app can still install the adapter alone. The [Vite preset](tools/react/vite.mjs) still needs TypeScript to check a production build.

The [compatibility checks](tools/react/README.md#check-vite-8) use separate apps. Both TypeScript 5.9.3 and 6.0.3 checked the [seating kit](tools/react/typecheck.tsx) and [ticket planner](tools/react/vite.test.mjs) with Vite 8.4.6. Passing a string as the ticket count and changing the Blasto rule to expect text produced two errors. The last working page stayed in place. Chromium, Firefox and WebKit ran on Linux. Check Safari on Apple hardware separately.

## Use Vite 8 for the ticket planner

Three tickets cost $12. Change the quantity to five and expect $20. npm used to reject the [plugin](tools/vite-plugin/README.md) in a Vite 8 app. The plugin and [React preset](tools/react/README.md#check-vite-8) now accept Vite 7 and 8. The preset sets up the automatic JSX runtime through esbuild on Vite 7 and Oxc on Vite 8. The [starter](templates/react/README.md) keeps its Vite 7 lockfile and includes the same preset.

The [development server test](tools/vite-plugin/test.mjs) used to read the price as soon as the file changed. Delaying update processing by 250 milliseconds reproduced a stale $12 price. Waiting for Vite to send the update for that calculation returned $18. All 36 rebuilds with delays from zero to 250 milliseconds produced the new price.

The [compatibility check](tools/react/check-vite8.mjs) runs in a temporary app. Separate installs with Vite 7.3.8, 8.0.0 and 8.4.6 passed 14 checks each. The ticket planner ran in Chromium, Firefox and WebKit. On each Vite version the generated starter kept five guests through two live edits in Chromium. Direct imports still require a client build. Check Safari on Apple devices separately.

## Keep a React 18 app on its current version

The [seating planner](tools/react/README.md) uses a hook available in React 18, but npm refused to install the adapter in a React 18.3.1 app. The package now accepts React 18 and 19. The [React 18 check](tools/react/compat18/check.mjs) installs the local package in a separate app and verifies that the app, React DOM and adapter share one React instance. The ordinary suite still runs on React 19.

React 18.0 and 18.1 sometimes added an empty comment before repeated text on the server. The [server test](tools/react/test.mjs) now checks the full markup of a status inside a span. The same seating and [ticket planner](tools/react/vite.test.mjs) checks passed on React 18.0.0 and 19.3.1 in Chromium, Firefox and WebKit. These Linux runs cover the adapter and Vite preset. Check Safari on Apple hardware separately. Framework starters keep their own dependency versions.

## Find the right receipt when two IDs differ only in case

With a case-insensitive column, an ordinary filter for `Maya`, `maya` or `MAYA` returned the first receipt in a two-row example. The [booking worker](examples/booking/worker.mts) used a handwritten query to keep those IDs separate. It now prepares one [typed lookup](tools/sql-builder/README.md#find-a-receipt-by-its-exact-spelling) per connection. It gets receipt 1, receipt 2 and no receipt, respectively. Ordinary filters keep their existing behavior.

Two [tests](examples/booking/test.mts) reproduced the missing builder method. Across three SQLite comparison rules and four table widths, 6,456 reads found the expected row, 6,456 found no match and 3,228 duplicate keys raised errors. Each lookup reused one statement across inserts and a rollback. Node 24.15.0 cut a label at its first NUL, while 24.22.3 returned the whole label. The query now flags that field in SQLite so both versions reject it. Keep a unique binary index on the key. The tests cover local Node SQLite connections. Check other database drivers separately.

## Rename one item in a template loop

Rename the first `item` in [the menu](examples/job_067.blasto) to `side`. The declaration and the side dish change together. The drinks loop and main dish keep their names. The [template parser](src/template.rs) looks up the list before introducing its item, so the list can come from an outer loop. The [compiler](src/frontend/bindings.rs) records which declaration each use belongs to. The editor checks those connections again before returning edits.

Four [editor tests](tests/lsp.rs) reproduced the missing locations. Across 72 pages the server tracked 459 loop variables at 1,377 positions and rejected 660 conflicting renames. Four renames in the packing slip, menu and shop list preserved the HTML byte for byte on native and WASI. Lint still skips unused loop items. The checks used the editor protocol over pipes. A desktop editor session still needs a separate check.

## Rename a value from the page that shows it

Start on `{{ totalCents }}` in [the packing slip](examples/job_021.blasto) and rename it to `amountCents`. The declaration and addition change with the page. In [the menu](examples/job_067.blasto), renaming the main dish leaves both loops free to call each side or drink `item`. The [compiler](src/frontend/bindings.rs) keeps track of any read it cannot locate. Lint still counts that read. The [language server](src/lsp/references.rs) skips the rename if a use is missing and checks that the edited program still links exactly the same uses to the declaration.

Six [protocol checks](tests/lsp.rs) reproduced the old restriction. Across 225 templates all 675 requests from declarations and template reads returned the expected edits. A page with 256 markers returned 257 edits. The server rejected 232 conflicting requests across eight loop depths. Applying eight renames with 20 edits to the packing slip and menu kept the HTML identical on native and WASI. Names introduced inside template loops and inputs to `main` stay fixed. A desktop editor session still needs a separate check.

## Follow a name from an HTML page to its calculation

In [the packing slip](examples/job_021.blasto), jump from `{{ totalCents }}` to the line that starts the total at zero. Find All References includes the addition and the page. The [language server](src/lsp/references.rs) also follows conditions and loop sources. The [template parser](src/template.rs) identifies which names come from the surrounding program. The [source map](src/frontend/bindings.rs) accounts for escapes and Windows line endings before recording the original positions. Plain text and names introduced by template loops stay separate.

Four [editor tests](tests/lsp.rs) failed before the change. Across 225 variations the server found all 450 template reads and skipped 450 matching words in plain text. A page with 256 markers returned all 257 locations including the declaration. Native and WASI output for the packing slip and menu stayed identical after renaming unrelated locals. Template inputs remain read-only in the editor. A future rename must also check whether a loop would hide the new name. The tests use the editor protocol over pipes. Desktop editors still need a separate check.

## Rename a calculation on an HTML page

In [the packing slip](examples/job_021.blasto), changing `subtotal` to `lineCents` updates three places and keeps the total at 375 cents for three teas. A single template used to block all local renames in the file. The [language server](src/lsp/references.rs) now checks which declaration each template reads. It repeats that check after the proposed edits so a new name cannot pick up a missing template input. Keep names used directly by templates unchanged until the editor can map them back to exact positions in the source.

Both [editor regressions](tests/lsp.rs) failed before the change. Across 225 variations in spaces, comments, quotes and template markers, all 450 ordinary locations offered the expected edits. The 225 inputs used by the templates stayed protected. Applying the packing slip edits and renaming the list in [the menu](examples/job_067.blasto) preserved the HTML byte for byte on native and WASI. The checks use the editor protocol over pipes. A desktop editor session still needs a separate check.

## Time the first price on a new page

Three bags cost 375 cents on a [fresh page](benchmarks/market/README.md#time-the-first-price-on-a-new-page). The optional [market run](benchmarks/market/run.py) keeps the existing loaded measurements and adds the time from navigation through one correct answer. The browser stays open. Every page gets a separate context. The [clock](benchmarks/market/startup.mjs) runs inside the page so returning the answer to Playwright adds no time to the order.

Across two local runs, Chromium, Firefox and Playwright WebKit returned the expected price on all 180 pages. The 144 timed orders exclude the first six per browser per run. Each timing matched the sum of the four steps and each median matched the raw samples. [Tests](benchmarks/market/orders.test.mjs) also check bad prices, clock errors and a missing adapter. Files came from memory. Measure browser launch, network delays and drawing the answer separately on real customer devices.

## Find the deadline for an apple order

For a [pickup at 00:20 on March 1](examples/calendar-money/README.md#work-back-from-pickup), order by 23:45 on leap day in 2028. The new [datetime-local binding](tools/browser-dom/README.md#read-a-date-and-time-together) sends one string to Blasto. It preserves the browser's normalized value, including seconds when the control allows them. The [shop](examples/calendar-money/form.blasto) accepts whole minutes and subtracts 35. Both answers reset together. No order is placed.

The [DOM tests](tools/browser-dom/test.mjs) check validity, step size, reset, missing Wasm and a clock reading during a daylight saving change. The [shop checks](examples/calendar-money/check.py) recover the original order from 16 pickup times in browser Wasm under Node. An additional comparison with Python used 1,106 inputs per browser and time zone, including all 366 days of 2028. All 9,954 results matched in Chromium, Firefox and Playwright WebKit on Linux with Los Angeles, UTC and Kiritimati selected. This example treats each day as 1,440 minutes. Real time zone transitions, physical phones and Safari still need separate checks.

## Combine the morning and afternoon class lists

[Three guests](examples/class-lists.blasto) need lunch and only Bo attends both classes. The [four Set operations](docs/language/types.md#combine-two-class-lists) copy the selected values in sorted order. Both input sets stay unchanged. Each new value passes through the usual entry and text limits. The first version prevented edits to the inferred result and printed a Rust panic when a union was too large. The compiler now tracks the full expression that creates the set and marks the method that crosses a limit. The [regressions](tests/phase0_types.rs) also cover a temporary set, a generic helper, existing method names and the exact point where a result gets too large.

Across 1,031 pairs of lists, native code, a local Worker and browser Wasm in Node, Chromium, Firefox and Playwright WebKit agreed on all four results. Native and WASI stopped at the same Blasto line and column for each limit on union and symmetric difference. The Node WASI runner also printed a trap trace. The [editor checks](tests/lsp.rs) cover the four signatures and hover help. Use a named set with an explicit type for completion on a combined result. The editor does not infer the item type from a chain of calls. Desktop editors, physical phones and Safari still need separate checks.

## Choose a lunch special in React

With [both boxes checked](examples/react-quote/README.md#choose-a-lunch-special), the [menu](tools/http-client/menu.blasto) returns Spicy bean tacos. An unchecked box becomes an explicit false. The [generated client](examples/react-quote/menu.ts) requires both fields. The older menu routes keep their inputs and replies. The two lookups share the same React hook and keep separate requests. Editing a choice clears the dish and cancels its request.

The [browser tests](examples/react-quote/test.mjs) tried all four dishes, retried after a dropped request and delivered a late reply after a new dish appeared. The new suggestion, quote and drink stayed visible. A [watch reload](examples/react-quote/watch.test.mjs) cleared the choice and dish. At widths of 320, 390 and 1280 pixels, Chromium, Firefox and Playwright WebKit on Linux returned the expected dish on all 81 requests. On each of the native server, CGI and a local Worker, eight valid requests covered both field orders and 48 malformed requests returned 400. The menu uses public URLs and sample choices. Safari and physical phones still need testing.

## Send a checkbox choice to a GET route

The [soup example](examples/soup.blasto) returns bean soup for `true` and chicken soup for `false`. A [GET flag](docs/language/web.md#send-a-checkbox-choice) takes either raw lowercase word exactly once. The native server, CGI and Worker reject other values with HTTP 400. Numeric and byte limits on flags fail at the annotation. Other methods and WebSocket query inputs keep their existing rules.

The [shared requests](tests/http-query.mjs) check the flag alone and with a second flag, a number and a short string. The [OpenAPI checks](tests/serve.mjs) verify required Boolean fields. The [generated client](tools/http-client/README.md#send-a-checkbox-choice) already checks Boolean values. The [browser check](examples/frameworks/compat/http.mjs) used a checkbox in Chromium, Firefox and WebKit on Linux. All three sent false, true and false in order and matched local Wasm. A string failed before sending a request. Another 144 requests per host covered all 24 orders of four fields for each pair of choices and 48 invalid requests. These checks used local servers and a local Worker. Safari and physical phones still need separate checks.

## Complete a Set operation in the editor

In [the packing list](examples/pack-a-bag.blasto), `needs.` now offers `isSubsetOf`. The [language server](docs/language/cli.md#see-errors-as-you-type) uses the item type on the Set, or `T` for a constructor with no item type. It reads the same file for a simple helper's result. It skips chains and keeps a declared dotted helper when a name overlaps. It uses the existing catalog for the method descriptions. The two count properties share the same help. The separate `clear` statement is available on a local Set.

[Protocol tests](tests/lsp.rs) check the example, hidden names, incomplete calls and UTF-16 edits. In a separate Linux run all 47 suggestions across four local sets and one function input compiled with sample arguments. The input had seven choices and each local had ten. A first pass offered Map methods to a Set named Map. After the fix, eight different input names gave the same seven choices. The editor replaced just the member in 237 unsaved edits and showed matching help at 30 complete names. A function cannot change a Set it receives. The [extension guide](editors/vscode/README.md#complete-a-name-after-a-dot) gives a manual check. Desktop VS Code and Cursor still need testing.

## Check that a bag has everything on the list

The [packing example](examples/pack-a-bag.blasto) accepts water and an apple. Leaving out water or adding tea changes the answer to false. The [three comparisons](docs/language/types.md#check-what-is-in-a-bag) borrow the two sets and use the sorted values they already hold. Each returns a Boolean. They require two sets with the same item type. Duplicates count once. A dotted helper or a bound trait method with the same name still runs. Review found that the first parsing pass rejected a local arrow passed to a dotted helper. The parser now waits for the helper signature before deciding whether that argument can be a callback.

The [collection tests](tests/phase0_types.rs) cover empty sets, temporary values and 1,024 entries. The [syntax cases](verification/syntax/v2.json) reject a list, a map, different item types and wrong argument counts. The [editor checks](tests/lsp.rs) cover catalog completions and local references. A Linux command, a local Worker and browser Wasm in Node, Chromium, Firefox and Playwright WebKit agreed on 1,030 cases. The browser test used entry-file exports. The command and Worker imported the helpers. Safari and physical phones still need separate checks.

## Count a malformed Collector reply as a drop

The [market exporter](examples/observed-api/traces.mjs) counted `{"partialSuccess":false}` as a success. It also read an empty list or a Boolean false as zero rejections. The [delivery rules](examples/observed-api/telemetry.blastospec) now check the shape of each reply. A warning with zero rejections still counts as success. The [guide](examples/observed-api/README.md#read-the-delivery-counts) explains how a trace can fail while its log succeeds.

The [reply tests](examples/observed-api/test.mjs) failed on both signals before the change and now cover recovery after a bad reply. Across 256 combinations of local log and trace replies, every request for three bags returned 375 cents. Each signal had 96 successes and 160 drops. The [Collector check](examples/observed-api/collector.mjs) matched four logs to six spans with version 0.167.0 on Linux. The example uses loopback only and has no persistent storage.

## Check the iOS platform of every price object

Adding one simulator object to a price archive with 386 device objects made the old [Linux check](examples/mobile/validation/check.py) accept it as a simulator build. The [packaging script](examples/mobile/package.py) and Linux check now compare the archive listing with the Mach-O objects and check each CPU and platform. The [price rules](spec/examples/mobile-price.blastospec) keep the arm64 phone and simulator libraries separate. The [package tests](examples/mobile/tests/package.py) cover missing, mixed and conflicting platforms and an object skipped by the inspection tool.

Rust 1.93.1 built three Apple archives on Linux. LLVM 17 reported 386 objects for the phone, 386 for the arm64 simulator and 288 for the Intel simulator. In 216 checks of small Clang archives, 14 matched and 202 failed as expected. Five more archives with a Linux object failed. The [Xcode build](examples/mobile/README.md#build-an-ios-library), [simulator test](examples/mobile/validation/README.md#ios-simulator) and physical device runs remain open.

## Read a group of checkboxes as a list

The [tour form](tools/browser-dom/README.md#pack-a-picnic) now lets visitors pack a picnic. The [adapter](tools/browser-dom/index.mjs) sends a fresh list to the [Blasto helper](tools/browser-dom/example/booking.blasto). It checks each enabled box in the group, including boxes outside the form linked by the form ID. The [form rules](spec/examples/tour-form.blastospec) keep repeated values and document order. A single `checked` input still gives a Boolean.

The [browser tests](tools/browser-dom/test.mjs) exercise the Wasm calculation, changes to the group, reset and cleanup. The [type tests](tools/browser-dom/typecheck.mts) catch mismatched inputs. On Linux, Chromium, Firefox and Playwright WebKit each agreed with native form data and validation for 2,048 combinations. Keyboard and simulated touch checks passed. Safari and physical phones still need separate checks.

## Keep an oversized paste inside its terminal entry

After a multiline entry grew past 32 KiB, the [REPL](playground/repl.mjs) could run the next line as an expression. The [terminal rules](spec/examples/terminal-playground.blastospec) now keep the rest of that entry together. The REPL releases the text, reports the limit once and waits for [the closing command](playground/README.md#recover-from-a-long-paste). It counts each incoming line once. The whole program still has to fit when saved.

The [regression tests](tests/repl.mjs) reproduced unwanted output and a changed seat count before the fix. On Linux, 64 piped cases checked discarded input with four character widths and two line endings. Another 16 checked the entry limit. Four complete programs fit exactly. Two interactive checks kept the original seat count after `:end` and `:cancel`. The limit applies to the collected entry. Node still reads a complete line before the REPL counts it.

## Preview a saved terminal program and check its names

The [terminal playground](playground/repl.mjs) now previews a formatted copy with `:format`. Use `:lint` for layout or `:lint --unused` to [find a seat count that nobody reads](playground/README.md#find-an-unused-value). All three use the [local compiler](playground/execute.mjs) without running the program. A one-line `:keep` now starts four spaces inside `main`. Multiline entries keep their original spacing. The four spaces count toward the 32 KiB limit.

The [session tests](tests/repl.mjs) cover undo, multiline templates, output, failure recovery and the exact byte limit. The [terminal rules](spec/examples/terminal-playground.blastospec) cover saved entries and piped sessions. An interactive Linux terminal recovered after a finding. Across 32 piped sessions, previews, findings and exit codes agreed with the CLI. The [browser playground checks](tests/playground.mjs) still passed. The preview never applies an edit. Use `:undo` and save a corrected entry to change the program.

## Use the same Android library from Flutter and Java

The [Flutter project builder](examples/flutter/check.py) prepares a local Android app for Arm64 and x86-64. The [Dart binding](examples/flutter/lib/blasto_price.dart) opens the price library by name on Android. The [NDK build](examples/mobile/package.py) now exposes only the JNI method and the versioned C price function. On both CPUs, a separate C caller failed to link against the previous AAR and linked against the new one. The Java class stayed identical. The [package tests](examples/mobile/tests/package.py) rejected a missing or extra export.

On Linux, Flutter 3.50.4 compiled the [sale](examples/flutter/app/lib/main.dart) and the [606-price check](examples/flutter/app/test/check_prices.dart) ahead of time for both Android CPUs. Dart VM, compiled Dart, Flutter widgets, Java, Swift and three web engines passed their host checks. The [device instructions](examples/flutter/README.md#check-a-test-device) still need a Gradle build and an Android run. No APK was installed.

## Check a smaller Android price library

The [Android release build](examples/mobile/package.py) drops unused sections and debug data. On Linux x86-64 with Rust 1.93.1, JDK 21 and NDK r28c, the [two-CPU AAR](examples/mobile/README.md#build-an-android-library) measured 2,982,841 bytes before the change, 2,075,949 with unused sections removed and 381,200 after also removing debug data. Both libraries kept the symbol table, the JNI export and 16 KiB load alignment. The Java class, manifest and shrinker rules were unchanged.

The [Linux check](examples/mobile/validation/README.md#check-the-android-package-on-linux) read the two libraries back from the AAR. The packaged Java class passed 606 prices, bounds and recovery with Linux JNI. The host XCTest and five static archive checks passed. The [package tests](examples/mobile/tests/package.py) caught leftover debug data and the [project tests](examples/mobile/validation/test_prepare.py) caught an incorrect CPU in either folder. Android execution, Xcode linking and device tests remain open.

## Retry a studio note after editing the spaces around it

After a lost receipt and a reply from Owen, adding spaces around Maya’s draft could post a second copy. The [chat page](examples/chat/client.js) now reuses the pending send ID for the same guest and trimmed text. It sends the current draft in full so the [history helper](examples/chat/history.mjs) can still reject a pasted tab.

The [browser test](examples/chat/browser.mjs) checks both saved files and shared SQLite rooms. The [chat rules](spec/examples/chat.blastospec) and [retry example](examples/chat/README.md#try-again-after-a-lost-reply) cover manual retries. The guest must keep the tab open and the original note must still be in the room’s last 20 notes.

## Cancel a bakery order before packing

In the [bakery demo](examples/jobs/demo.mjs), order 3 stays cancelled after a Redis restart. The [queue](examples/jobs/bakery.blasto) uses the same atomic comparison for a cancellation and a claim. Only a waiting order can change to `cancelled`. It keeps its ID and previous attempts so a duplicate submission cannot start it again.

The [tests](examples/jobs/test.mjs) race a claim against a cancellation, cancel a delayed retry and check late replies. The [queue rules](spec/examples/bakery-jobs.blastospec) and [example](examples/jobs/README.md#cancel-a-waiting-order) explain the results. The local worker uses a private Redis socket and stores up to 16 orders. It cannot cancel work already claimed or undo an outside action.

## Pause when a sale differs from the expected total

In the [ticket example](tools/debugger/README.md#stop-when-a-total-differs-from-10), `break 12 if total !== 10` lets the first sale print and pauses at 15. The [debugger](tools/debugger/pause.rs) compares whole numbers with whole numbers and Booleans with Booleans. It skips other displays and never runs an expression from the prompt.

The [native tests](tools/debugger/test.py) check repeated stops, mixed kinds, invalid edits and plain breakpoints with inspection turned off. A separate comparison with Python covered 252 runs across six operators and both 64-bit limits. All 2,016 stops matched, including 640 for `!==`. The [debugger rules](spec/examples/native-debugger.blastospec) describe the behavior. The [local driver](tools/debugger/debug.py) still requires a small, trusted, synchronous program in one file.

## Cancel a lunch quote from the keyboard

Pressing Enter in a name field disabled the field and left the guest without a focused control. The [React form](examples/react-quote/app.tsx) now moves focus to **Cancel** while waiting. It returns focus to **Get quote** after cancellation, success or failure only if the guest stayed on **Cancel**. The [keyboard example](examples/react-quote/README.md#cancel-a-quote-with-the-keyboard) also shows how to keep typing a drink search while waiting.

The [browser checks](examples/react-quote/test.mjs) hold a request open, cancel it with Space and retry with Enter. They check the request count, preserved name and focus after a late reply. The [menu rules](spec/examples/menu-api.blastospec) cover the interaction. The [generated client](examples/react-quote/menu.ts) and HTTP routes stay unchanged. A cancellation stops the browser from waiting. The server may already have calculated the quote.

## Compare apple prices by weight

The [pickup example](examples/calendar-money/README.md#find-the-price-per-kilogram) now divides USD 3.13 by 1.25 kg to get USD 2.50 per kg. The [decimal helper](examples/calendar-money/decimal.blasto) widens both operands before taking their magnitudes and rounds once, with ties away from zero. The [money helper](examples/calendar-money/money.blasto) keeps the currency and requires positive weight. The original ticket and packing fee stay the same.

The [shop rules](examples/calendar-money/shop.blastospec) and [library tests](examples/calendar-money/checks.blasto) cover signed division, zero divisors and overflow. The [runner](examples/calendar-money/check.py) checks 72 prices and errors on native, WASI and browser Wasm under Node. These local libraries use two decimal places. A rounded rate may lose information about the original subtotal.

## Tell guests when the booking preview is open

The [Expo menu](examples/expo/README.md#open-and-close-the-booking-preview) changed the button label without exposing the expanded state. The [screen](examples/expo/Restaurant.js) now takes that state from the same [menu rule](examples/expo/preview.mjs) that shows the explanation. On the web, the button points to the explanation only while it’s visible.

The [browser test](examples/expo/web.test.mjs) checks keyboard focus, opening and closing the preview, and changing the day, party size or booking link. The [Hermes checks](examples/expo/bundles.mjs) look for the explanation and its identifier in both native exports. VoiceOver and TalkBack still need checks on devices. The preview makes no booking.

## Read a booking confirmation before reserving the table

The [pottery studio](examples/booking/README.md#why-read-the-receipt-before-replying) could send HTTP 201 when SQLite skipped the receipt insert or assigned a number that JavaScript could round. The [worker](examples/booking/worker.mts) now reads the receipt using the same lookup and decoder as a retry. A missing receipt, an unsafe integer or a different slot stops the transaction. The guest gets HTTP 503 and the new claim rolls back.

The [tests](examples/booking/test.mts) check the last safe number, the first number beyond it and three kinds of failed receipt writes. A retry keeps the original confirmation and timestamp. The [service spec](spec/examples/studio-booking.blastospec) covers the check. Existing data and migrations stay unchanged. This local example still requires separate checks for older records and custom triggers.

## Keep the guest count when the server cannot load the seating rule

In the [Next.js starter](examples/frameworks/README.md#retry-a-seating-check), five guests still appear in the form after a failed load. The [server helper](examples/frameworks/next-server/app/seating.js) clears the failed load so another request can try again. A successful load stays available in that process. The [page](examples/frameworks/next-server/app/page.jsx) leaves the row size to the rule, including when a developer changes it to five.

The [production test](examples/frameworks/next-server/test.mjs) checks a missing file, incomplete bytes and recovery in a temporary build. The [development test](examples/frameworks/next-live.test.mjs) still shows compile errors and follows changes to imported helpers. Chromium, Firefox and WebKit on Linux each kept the count with keyboard input and with simulated touch and browser JavaScript disabled. All six runs recovered after a missing, incomplete or mismatched module. The same server then answered 64 concurrent HTML and React Server Component requests. Physical devices, Safari and deployed hosts remain unverified.

## Refresh errors after a price file changes on disk

The [source extension](editors/vscode/README.md#when-another-tool-updates-a-helper) reports workspace file changes to [the language server](src/lsp.rs). In [the market](examples/market/README.md), a restored price file now clears the missing import while the main program stays open. The server matches events against recorded local imports, including failed reads. It rechecks each affected program once per batch using open buffers and cached packages. Unchanged reports stay quiet.

The [protocol tests](tests/lsp.rs) cover two programs sharing an indirect import, repeated events, repairs, deletion, open buffers and a missing package pin. A simulated editor with the file watcher from `vscode-languageclient` 9.0.1 sent 24 events to a local release build. The desktop UI and platform file watchers still need a manual check. [Try the file rename](docs/language/cli.md#see-errors-as-you-type) inside a workspace.

## Find a row with room for two

The [seat finder](examples/available-rows.blasto) prints rows 2 and 4. In the source preview, [`findIndex` and `findLastIndex`](docs/language/syntax.md#find-the-position-of-a-match) give the position counted from the front. A match at zero succeeds. Both methods reuse the existing choice of `??` or an `if` binding with `else` for a miss. They take a single item per call and charge the loop budget for the whole list, even if the first check succeeds.

The [syntax cases](verification/syntax/v2.json) exercise both directions on native and WASI. [Search tests](tests/find_last.rs) cover a later edit to the list, the loop limit and existing dotted helpers. The [editor checks](tests/lsp.rs) keep record fields on the item inside the arrow. The position has no record fields. The release browser build matched JavaScript on 1,024 lists in Node, Chromium, Firefox and WebKit on Linux. A separate JSON reader imported the two helper declarations. Native Linux and a local Worker host agreed on the same lists and five invalid inputs. Physical phones and Safari remain unverified.

## Find the fields in a ticket reply

The [ticket example](examples/ticket-reply.blasto) prints **Seat B costs 375 cents**. The [editor](docs/language/cli.md#see-errors-as-you-type) follows a named value or a call such as `match (findSeat(choice))` into each arm. The [field lookup](src/lsp/symbols/fields.rs) reads the helper's declared result at the call site. It uses the record in `Some`, `Ok` or `Err` for the guard and the answer. A closing brace ends a statement arm even when the comma is left out.

The [protocol tests](tests/lsp.rs) check completion, hover, definition, references and rename. They include the ticket file, nested calls, a custom type called `Option` and a loop that hides a helper until the loop ends. The [language rules](spec/language.blastospec) cover simple type arguments. Direct calls need one plain local helper. Generic helpers, imports, chains and fallback expressions still need a named result with an explicit type.

## Read the server's retry time

The [generated client](tools/http-client/README.md#tell-someone-when-to-try-again) measures the suggested wait on HTTP 429 or 503 using the server's two dates. The [template](tools/http-client/runtime.ts.template) checks that converting each date back to GMT gives exactly the original text. It still accepts whole seconds alone. A missing server clock leaves a date-based wait unknown.

The [client checks](tools/http-client/test.mjs) cover leap day, impossible dates, wrong weekdays and repeated headers. They also check that a failed or stalled cancellation of the unread body leaves the status and wait available. The [React tests](examples/react-quote/test.mjs) check the nine-second wait, an elapsed time and a hidden header while keeping the name and sending each quote once. The [menu spec](spec/examples/menu-api.blastospec) leaves the next request to the visitor.

## Retry a studio note after a lost reply

The [chat page](examples/chat/README.md#try-again-after-a-lost-reply) keeps a send ID until a receipt arrives or the guest submits a different draft. The [history helper](examples/chat/history.mjs) checks a retry against the saved guest and trimmed text inside the same operation that adds a new note. Both [shared servers](examples/chat/shared.mjs) can confirm the same send. Only the first writes it. The [chat rules](spec/examples/chat.blastospec) keep the last 20 notes and allow older clients.

The [host tests](examples/chat/test.mjs) check restarts, competing sends, old files, expired IDs and conflicting retries. The [browser checks](examples/chat/browser.mjs) drop a receipt and let another guest reply before retrying. Clearing history or reloading the tab ends this protection.

## Get a pickup time from two form fields

The [apple shop](examples/calendar-money/README.md#pick-a-date-and-time-on-a-form) can now read a calendar day and a 24-hour clock as text. The [clock binding](tools/browser-dom/README.md#read-a-clock) keeps the browser value intact. The [readers](examples/calendar-money/fields.blasto) check the exact widths, separators and decimal digits before applying the existing calendar rules. The [pickup helper](examples/calendar-money/form.blasto) returns a time or an error with no partial result.

The [command checks](examples/calendar-money/check.py) compare 16 valid inputs and 26 errors on native, WASI and browser Wasm under Node. The [browser tests](tools/browser-dom/test.mjs) exercise the real page, including a reset and a missing module. Each day has 1,440 minutes. The shop accepts whole minutes and does not adjust for daylight saving time.

## Keep the chosen calendar day

In the [tour form](tools/browser-dom/README.md#choose-a-tour-date), February 29, 2028 moves the group to the south gate. The [adapter](tools/browser-dom/index.mjs) passes the date input's calendar string to [Blasto](tools/browser-dom/example/booking.blasto). Reading the local day of a JavaScript Date at midnight UTC would give February 28 in Los Angeles.

The [checks](tools/browser-dom/test.mjs) exercise the gate, bounds, empty fields, invalid days, steps, recovery and reset with the generated Wasm package. [TypeScript](tools/browser-dom/typecheck.mts) checks that a date supplies a string. The example relies on browser validation for its year range. Physical phone pickers and Safari still need separate checks.

## Clear an import error when its helper changes

In the [pickup example](docs/language/cli.md#see-errors-as-you-type), repairing the import in [money.blasto](examples/calendar-money/money.blasto) clears the warning in [main.blasto](examples/calendar-money/main.blasto) before saving. Closing the helper without saving restores the warning when the disk copy is still broken.

The [server](src/lsp.rs) remembers which local files each check tried to read. Even a failed read counts. It checks open importers again with cached packages and sends only changed results. The [protocol tests](tests/lsp.rs) cover indirect imports, a new helper shared by two files and a package that becomes reachable after a repair. Files changed outside the editor still need a fresh check. A literal type warning detected only in the helper stays there.

## Reverse the order within each label

The [SQLite builder](tools/sql-builder/README.md#show-the-highest-id-first-within-each-label) can list cups 3, 2 and 1 before vase 4. Set `thenDirection` to change the order within each label. Without it the second column still follows the first. For opposite directions the [query](tools/sql-builder/index.mts) checks for a later label or a matching label with a later ID in the requested order. Both checks use bound values and the same filters.

The [booking tests](examples/booking/test.mts) use case-insensitive labels and two shelves. They check both directions, a deleted cursor row, changes before the cursor and invalid options. A fixed, unique pair keeps ties in order. Separate pages can still see changes made between reads.

## Stop a reply while waiting for the next word

The [tea card](tools/async-js/README.md#stop-a-web-stream-of-strings) accepts a web stream of strings. In Node, aborting a pending read through the async iterator left the stream locked. The [adapter](tools/async-js/index.mjs) now uses the web reader for both strings and bytes so it can cancel that read and release the lock. A plain async iterable still needs help from its source to interrupt a pending read.

The [tests](tools/async-js/test.mjs) compare the finished card and each draft, check cancellation in Node and three browser engines and apply the [same limits](spec/examples/stream-reply.blastospec) to both kinds of input. Each string must contain complete Unicode characters.

## Report a pause in a sensor reading

The [missing temperature example](examples/iot-monitor/README.md#notice-a-missing-temperature) uses `--stale-ms` to wait for a complete reading in range. The [reader](examples/iot-monitor/monitor.c) checks between input blocks. Only a valid reading starts the wait again. On Linux x86-64 and Arm64 under QEMU, the [tests](examples/iot-monitor/check.py) kept the input busy with 16 MiB of noise. Each reader reported one stale event, discarded the overlong line and accepted the next temperature. The timer measures processing time on the host. It cannot verify the age of a sample.

The [Linux reader](examples/iot-monitor/README.md#notice-a-quiet-sensor) can report a gap once while it waits for a byte. After a pause between `T=3` and `0`, the completed line still triggers the 30°C warning. The [reader](examples/iot-monitor/monitor.c) uses a monotonic clock. An idle event carries no warning state. Byte traffic alone cannot show that a sensor is healthy.

The [checks](examples/iot-monitor/check.py) cover invalid intervals, partial lines, recovery after overflow and restoration of pseudo-terminal settings. They use Linux x86-64 and emulated Arm64. Physical timing and a real serial device remain unverified.

## Recover a cart before checkout

The [stationery shop](examples/local-shop/README.md#return-to-your-cart) used to lose the cart on reload until checkout started. The [page](examples/local-shop/client.js) now saves quantities separately from the pending order. It checks the draft against the Blasto cart type and catalog, then shows any stock problem using the latest counts. A pending request keeps its original key and quantities.

The [browser checks](examples/local-shop/browser.mjs) restore a $39.75 draft after a failed stock read, retry the original order after a lost reply and clear the cart after confirmation. They also cover a rejected order, an empty cart, damaged data and a failed write. Tab storage can disappear when the tab closes. The demo takes no payments.

## Stop above a ticket price

In the [ticket example](tools/debugger/README.md#stop-when-a-sale-goes-over-10), `break 12 if total > 10` pauses only on 15. The [debugger](tools/debugger/pause.rs) reads the displayed integers into a wider signed type so a negative amount and the largest unsigned ticket number can share one comparison. Text and Boolean values never trigger an ordered stop. Equality still accepts Booleans.

The [native tests](tools/debugger/test.py) check all four ordering operators, both 64-bit limits, repeated visits and invalid edits that must keep the previous condition. Conditions require value inspection. The debugger still runs only small, trusted, synchronous programs.

## Show a wait when the menu is busy

The [TypeScript client](tools/http-client/README.md#tell-someone-when-to-try-again) reports visible whole seconds on HTTP 429 and 503. A zero delay is valid. Missing headers, dates and invalid counts leave the delay unknown. The [React menu](examples/react-quote/README.md#when-the-menu-is-busy) keeps the input and lets the visitor decide when to retry.

The [client checks](tools/http-client/test.mjs) cover safe integer limits, invalid delays, body cancellation and one request per call. The [form checks](examples/react-quote/test.mjs) supply busy replies for a search and a quote, then request the same quote from the local server. A cross-origin service must expose the header to the browser. The Blasto menu itself has no rate limit.

## Check a pickup across midnight

The [wait command](examples/calendar-money/README.md#how-long-until-pickup) prints 35 at 23:45 for a pickup at 00:20 the next day. Five minutes late gives -5. The [interval helper](examples/calendar-money/interval.blasto) shares the same validated minute count as the shop. It uses signed 64-bit arithmetic across years 1 through 9999. Both times must use the same fixed offset.

The [runner](examples/calendar-money/check.py) checked 41 waits and 12 errors on native, WASI and browser Wasm under Node. The [browser check](examples/calendar-money/check-waits.mjs) also rejects incomplete records. The browser reply carries the count as text to preserve every digit in a record. The shop still printed all 16 expected tickets.

## Load seating when a visitor reaches the button

In the [React planner](tools/react/README.md#load-seating-before-opening-the-planner), focus or point to **Plan seating** to start loading the rule before opening the form. The [bridge](tools/react/index.mjs) shares the same load with the hook and component. A hint can download a file the visitor never uses. The default still waits for a client subscription.

The [tests](tools/react/test.mjs) hold the request open while the planner appears, retry a missing file and reopen the planner without fetching again. Chromium, Firefox and WebKit passed both the pointer and keyboard checks. The [seating rules](spec/examples/react-seating.blastospec) keep the server and initial hydration on the same loading message.

## Find a price while adding up the drinks

One of each drink costs 275 cents. In the [menu](examples/drink-menu.blasto), the editor now offers `name` and `cents` on each cup in `menu.values()`. Save that list in a variable and the [same suggestions](docs/language/cli.md#see-errors-as-you-type) follow it into a later loop.

The [language server](src/lsp/symbols/fields.rs) looks up the map where the list was made. The [tests](tests/lsp.rs) check a different map with the same name inside a loop, a numbered list and a successful list lookup. The editor skips chained calls, nested lists and a local helper with the same dotted name.

## Keep every digit of a tour ticket

The [tour form](tools/browser-dom/README.md#keep-every-digit-of-a-ticket-number) reads a ticket number from a text input as a BigInt. In Chromium, Firefox and WebKit a number control rounded a long ticket number down by one. The new binding passes the exact value to [the Blasto helper](tools/browser-dom/example/booking.blasto).

The [browser checks](tools/browser-dom/test.mjs) exercise the [tour rules](spec/examples/tour-form.blastospec), including overflow, recovery, a late reply and reset. The adapter reads up to 20 decimal digits. The generated module checks the signed or unsigned range. Repeat the checks in Safari and on physical phones.

## Keep the third cup on the next page

Sorting three cups and a vase by label alone skipped the third cup after a page of two. The [SQLite builder](tools/sql-builder/README.md#keep-cups-with-the-same-label) now accepts a second column. Passing the label and ID of the last cup gives cup 3 and vase 4. Both columns use the same direction and both values stay in bound parameters.

The [booking tests](examples/booking/test.mts) cover ties under case-insensitive comparison, a deleted boundary row, both directions, filters and invalid pairs. An independent sort matched 3,120 cursor pages and 1,440 offset pages. Keep both columns fixed and choose a pair that uniquely identifies a row. Each read sees the current data.

## Find a broken import in a helper

In [the pickup example](docs/language/cli.md#see-errors-as-you-type), a missing import in the money helper now marks the line that imports money. The message gives the helper's path, line and column. The [module loader](src/modules.rs) remembers which import first led to each file. The editor can also identify that import when loading stops partway through. CLI errors keep their original locations.

The [editor tests](tests/lsp.rs) follow a missing package through two helpers, check a syntax error in a shared file and use an unsaved correction. Checking a helper directly marks the error in that file. Edit or reopen the importing document to refresh its diagnostics after a fix.

## Find the version of a shared price helper

The [package report](docs/language/packages.md#see-which-packages-a-program-uses) walks the same imports as the compiler using a read-only package session. It reports the exact pins from that walk. The text version shows the import, commit and entry file. JSON includes the content hash. Missing pins and cache entries now name the validated import. Invalid paths still stay out of the error.

The [package tests](tests/packages.rs) use local Git mirrors. They check indirect imports, two paths to one package, unused pins, a changed cache and a missing cache. A failed walk prints no partial list. This report covers `pkg:` imports. Use `blasto check` to verify the program itself.

## Read a reply one byte at a time

The [tea card](tools/async-js/README.md#read-bytes-from-an-npm-package) used to ask a Node stream for a web reader. The [adapter](tools/async-js/index.mjs) now accepts async byte iterators directly. It uses one UTF-8 decoder for the reply, waits for complete characters and keeps the reader lock on web streams. The host still handles imports and cancellation of its own pending work.

The [tests](tools/async-js/test.mjs) split a cup character across Node buffers and feed the browser one byte at a time. They check the [same limits](spec/examples/stream-reply.blastospec) on both kinds of byte source, wait for a slow update and stop reading after a rejected draft. A late iterator is asked to close even when the caller has already cancelled.

## Compare dinner for two offline

The [Expo menu](examples/expo/README.md) keeps the party size when guests compare two dinners. [Blasto](examples/expo/menu.blasto) adds one side to each ribeye, multiplies by the number of guests and saves the 12 food subtotals as dollar amounts in the preview. The phone needs no calculator service. The estimate leaves out tax and tip.

The [host checks](examples/expo/test.mjs) cover both days, one to six guests and four booking link states. The [web test](examples/expo/web.test.mjs) checks prices offline, keeps six guests selected through a day change and dismisses the booking explanation after a guest count change. Inspecting the two Hermes bundles checks for the saved amounts. Running the native screen on Android and iOS remains open.

## Start a new session with an empty queue

In [the afternoon session](examples/new-session.blasto), Lee is first after two morning guests leave. Previously the compiler reported a read-only interface field at `waiting.length = 0;`. The [assignment rule](docs/language/syntax.md#start-a-fresh-waiting-list) now accepts literal zero on a local growable list. It drops the items and resets the text count. A live read prevents the edit and the diagnostic names the list.

The [syntax cases](verification/syntax/README.md) cover repeated resets, a saved copy, a nested list and invalid edits. The [shopping checks](tests/growable.mjs) refill a cart after all 1,024 places and 1 MiB of text have been used. The reset preserves the list's allocation for reuse. It cannot resize to a different length or change a fixed array, helper input or interface field.

## Refresh the React quote after a save

The [lunch preview](examples/react-quote/README.md#reload-after-a-save) can now pick up a change to an imported price without restarting. With `npm run dev -- --watch`, the [watcher](examples/react-quote/dev.mjs) generates a client, checks the form and builds the API from the same snapshot. The [host](examples/react-quote/server.mjs) keeps serving the previous pair until the new API listens. A delayed script request for an old page triggers a reload.

The [watch script](examples/react-quote/reload.js) carries edited lunch counts and extra cents in the current tab's history for one reload. It checks each number against the replacement form. It saves no name, search or reply. If history is unavailable, the new defaults apply. The [menu rules](spec/examples/menu-api.blastospec) keep submission manual.

The [browser test](examples/react-quote/watch.test.mjs) changes a helper, saves an incompatible reply during compilation and checks recovery with a smaller charge limit. The second tab keeps three lunches while the extra charge drops from 80 to 25 cents. The checked-in client stays unchanged. A reload can interrupt pending requests. The first build must succeed. Keep the Blasto files together and restart for changes outside the watched files.

## Inspect one order inside a loop

The [native debugger](tools/debugger/README.md#find-the-order-for-two-teas) could show a map while missing both names in its entry loop. A list could also prevent the temporary program from compiling. The driver now recognizes both loop bindings, skips ignored positions and tracks successful optional reads inside their branch. The temporary build reuses the nested list display when present and adds one when needed. The compiler and ordinary program stay unchanged.

The [tests](tools/debugger/test.py) pause on two teas and the second guest. They check mutable pairs, a shadowed count, an ignored key, an ignored value, a nested lookup and the scope after the loop. A successful split borrows its list. The debugger shows both items in that branch and hides them afterward. The preview relies on the current Rust output. Use small trusted native commands. Inspection still needs a displayable value in the current call.

## Check the keys behind a reservation

Without a primary key on `bookings.slot`, a local database passed the column check and failed when SQLite prepared the first reservation. The [studio](examples/booking/schema.mts) now checks the slot key, automatic confirmation numbers, unique request IDs, unique receipt slots and the link back to each booking. These checks run before committing pending migrations and before starting either worker.

A column with a case-insensitive default can still have a binary unique index. The [worker](examples/booking/worker.mts) explicitly compares request IDs using the index's binary ordering. Tests reserve different times for `Maya` and `maya`, retry both, restore a missing slot key and verify that a failed receipt migration preserves the original confirmation. The shared SQLite builder still checks columns. Existing rows, other constraints and triggers need separate verification.

## Check booking columns before opening the pool

A local SQLite database with `guest` renamed to `visitor` passed the migration history check. The first read then failed. Now the [migration runner](examples/booking/migrate.mts) and worker share [two table definitions](examples/booking/schema.mts). On each startup the runner checks the columns on the same connection before committing. A mismatch names the expected column and stops startup before the workers open.

Tests cover an older booking, a renamed column with unchanged migration history, a successful restart after repair and an incompatible receipt change that rolls back an earlier deletion and both pending version records. The [SQLite builder](tools/sql-builder/README.md#check-a-table-after-a-migration) checks writable columns and nullability on strict tables. Keys, constraints and the contents of existing rows need their own checks.

## Call each guest once

The [guest roll](examples/guest-roll.blasto) prints Jo and Sam in that order, even though Sam arrived first and signed in twice. A one-name loop now accepts a Set directly. It copies the starting values in sorted order, so removing or adding a guest during the loop affects the next roll call. List and array loops still borrow their items and copy each one as needed.

Tests cover an empty set, a helper input, strings, numbers, booleans, changing a local copy and clearing the set during the first turn. A loop that breaks after printing Jo still needs two iterations in its budget, just like a loop over `guests.values()`. Use a single name for a set. The two-name `entries()` form remains limited to lists, arrays and maps.

An early implementation added two lines to every single-name loop in the generated Rust. The source mapping test caught the change. Reserving the visits in a helper keeps the existing mapping between the loop header and the return statement.

On Linux x86-64 with Rust 1.88.0, the [allocation probe](benchmarks/allocations/README.md) measured a command that split a comma-separated line, made a set and added up the name lengths. With Guest1024 through Guest1 in descending order, both versions printed 8109. The whole command requested 259,626 bytes with the direct loop and 324,900 bytes with `guests.values()`. These counts include the input and output. They describe this program on one host.

## Check the local files behind a receipt

[Project lint](docs/language/cli.md#find-a-missed-cent-in-a-helper) follows the compiler's imports. It tracks bindings across the full source and reports each unused name in its own file. Editor requests still track locals only in the open document. Plain lint and `--unused` still read one file. Package declarations come from cached pins. Missing pins or cached files stop the check without fetching or writing a lockfile.

Removing the extra cent in a copy of the receipt split changed the first share from USD 1.82 to USD 1.81. The warning pointed to `extra` in the imported helper. Tests cover a shared import, a parse error, Unicode columns, mixed line endings and a cached package with its own layout and unused names. Lint checks names and layout. Keep tests for the amounts.

## Preview a changed menu in React

The [lunch form](examples/react-quote/README.md#preview-a-menu-change) used to stop at a stale client after a route edit. Now `npm run dev` makes a fresh v2 client and type-checks the form in a temporary folder. The native API reads the same menu and sibling Blasto files. Restart to pick up another change. Normal start and test still require a current checked-in client.

Renaming the reply's `cents` field stopped the preview at the TypeScript check. In Chromium, Firefox and Playwright WebKit, the preview used a four-byte search limit and a 25-cent cap. With a temporary imported price of 600 cents, two lunches plus 25 cents cost $12.25. The form rejected 26 cents before posting and the API rejected it independently. An edited client file stayed intact.

## Find a drink's fields in the editor

In the [drink menu](examples/drink-menu.blasto), `item.name` and `drink.cents` ran correctly but the editor returned no fields. The language server now follows a named map to the record value in both kinds of pair loop and in the success branch of `get`. The key and the fallback do not acquire those fields.

Completion, hover and Go to Definition matched all 27 locations across nine programs with integer, text and boolean keys. These used typed parameters, annotated locals and explicit constructors. The editor also recognizes a map returned by a direct call to a plain local helper. It skips chained calls, nested collections and conflicting local dotted helpers.

## Read map keys and values with entries()

The [tea orders](examples/tea-orders.blasto) take Tea first and Cake second. A loop over `orders.entries()` used to fail where a loop over `orders` worked. Both now print Cake first because the keys are sorted. Use this source preview after 0.8.0 directly in a two-name loop on a named map.

The map takes a snapshot before the first pass. Clearing it in the loop still printed both original orders. A loop that stops after Cake still needs an allowance of two. A list keeps its zero-based positions. A dotted helper called `cart.entries` still takes precedence. The [syntax checks](verification/syntax/README.md) also reject saving these pairs in a variable or calling `entries()` on a set.

## Recover a workshop confirmation after a reload

The [pottery studio](examples/booking/README.md#recover-a-lost-confirmation) used to lose the request ID on reload. The demo now keeps it with the fictional booking details on the page's history entry. A fresh visit starts without them. A browser that copies or restores history may carry the request along.

Chromium, Firefox and Playwright WebKit lost a successful reply, reloaded and failed to read the schedule. Refresh showed the retry only after finding the same table, name and group size. No booking went out until the guest asked. The studio returned the original receipt. Another tab with the same details and a different ID got a conflict.

## Keep a local compiler on ARM64 Linux

The [per-user installer](packaging/user-install/README.md) now accepts little-endian ARM64 Linux builds. Linux still uses `~/.blasto-local/blasto`. The installer checks the executable and receipt against the machine so a second computer sharing that folder cannot upgrade or remove the other architecture's copy.

All 39 fixture tests passed on Linux x86-64. In temporary homes the native x86-64 and [emulated ARM64](packaging/user-install/README.md#check-arm64-linux-under-qemu) compilers returned 375 cents before and after an upgrade. Removal preserved both builds and an unrelated file. In a separate check each installed ARM64 compiler used a cross-linker to build an ARM64 market program. Under QEMU both programs returned 125, 375 and 750 cents for one, three and six bags. Python and the Rust toolchain ran on x86-64. A native ARM64 run remains open.

## Refresh a Next.js page after a helper changes

With five guests, changing one [imported helper](examples/frameworks/README.md#edit-a-local-helper) to fit five seats left both HTML and React Server Component responses at two rows. Saving the entry file made both show one row. The shared development loader now registers the small rule folder with webpack before it builds. An edit to the helper alone changed both responses to one row. Chromium, Firefox and Playwright WebKit kept the slider at five.

This watches the entire local folder tree. An unrelated edit there can also start a build. A changed public signature still requires a restart. Production uses the prebuilt kit.

## Find a guest's fields after reading a list

In [the guest line](examples/next-guest.blasto), `line.at(-1)` finds Jo, `line.shift()` welcomes Mia and `line.pop()` removes Jo. The program ran on native and WASI. The editor used to return no fields at all four uses of a guest. After 0.8.0 the successful branch offers `name` and `seats`, shows their types and links to their declarations.

The editor checks the whole call before using the item type of a named list. The fallback keeps any outer binding. The checks cover a nested position calculation, missing and extra arguments, shadowing and a message with a field inside it. The protocol checks also covered 16 variations with `const`, `let`, explicit list types and lists returned by a local helper. Review caught a missing case. A single trailing comma in `at`, `find` or `findLast` is valid. The checks now cover these calls as well as empty and repeated commas. Chained calls and lists without a known item type still need an explicit binding the editor can follow.

## Serve the earliest due bakery order

The [bakery](examples/jobs/README.md#choose-the-next-order) used to take the first ready record Redis returned. In one run order 16 went first even though order 1 was ready 249 ms earlier. The new poll compares every eligible due time in one read. The smaller numeric ID breaks a tie. The worker keeps the original saved text for the atomic comparison. If another worker changed that order, the poll returns `busy`.

The [queue rules](spec/examples/bakery-jobs.blastospec) cover the three attempts, lease and packing plan. Tests with private Redis 6.2.14 mixed a retry, an expired lease and new orders. Twelve batches of 16 orders ran with one or six workers and two restarts per batch. All 192 saved plans survived and every repeated finish returned `stale`. A poll reads at most 16 records. Workers can finish in a different order. A real printer would still need to recognize a repeated order ID.

## Read one departure time from a radio group

The [tour](tools/browser-dom/README.md#choose-a-departure) now shows when to meet for the selected departure. Give the browser adapter one button ID. It reads the checked value from buttons with the same name and form owner, including choices added outside the form. Keep the name and form fixed while bound. When no time is selected, the adapter skips the calculation. A selected empty string still reaches the helper.

The example passed eight native and WASI checks. Strict TypeScript checked the generated browser calls. Chromium, Firefox and Playwright WebKit restored the meeting time after reset and kept two forms with the same group name separate. Each engine also passed 24 combinations of group name and form ownership. The 360-pixel touch checks used simulated input. Physical phone and Safari runs remain open.

## Put a guest back at the front

After 0.8.0 a [waiting list](examples/first-in-line.blasto) can put Mia ahead of Jo and Lee without rebuilding the list. Use `unshift` for one item or `tryUnshift` with both branches when the list might be full. Inserting at the front moves each existing item one place. Both forms check the 1,024 item and 1 MiB text limits before changing the list.

The checks cover a full queue, multibyte text, nested lists, read-only views, edits inside a loop and existing helpers that share a method name. A local list named `html` used to trigger a library lookup in the first version of the guard. The syntax suite now checks `html`, `Math` and `JSON` as list names. A separate exercise checked item order at 48 sizes through 1,024 on native, WASI, local CGI and Worker hosts and the browser module. Chromium, Firefox and Playwright WebKit ran the same sizes in both directions.

## Recover the original workshop confirmation

The [workshop](examples/booking/README.md#recover-a-lost-confirmation) used to return 409 on a repeated request after saving the table. Sending the same ID for another time could book a second table. A new SQLite migration adds numbered receipts. The worker now checks a saved request ID and commits a new booking and receipt together. Older clients can still book without an ID. The schedule omits IDs and confirmation numbers.

In ten rounds, two local server processes handled twelve copies of a request. Each round saved one table, returned the same receipt to every copy and recovered it again after restart. Changing the guest, time or group size returned 409. The [server tests](examples/booking/test.mts) forced a failed receipt insert and verified that the table stayed open.

Chromium, Firefox and Playwright WebKit recovered confirmation #2 after a lost response and an interrupted schedule read. The page offers the retry only after a matching read. Reloading the page discards the pending request. The demo uses fictional guests and has no account system. Production storage and physical devices need their own checks.

## Check the Flutter sale in a browser

At 20% off, a 500-cent item costs 400 cents. The [Flutter app](examples/flutter/README.md#try-the-web-app) used to import the Linux FFI binding on every target, so a web build stopped at `dart:ffi`. The same screen now selects a [Dart browser binding](examples/flutter/lib/web_price.dart) for the web. The page loads the Blasto price module once. The web build includes CanvasKit, Roboto and the font license.

The Dart VM, a Linux executable and the [browser checks](examples/flutter/browser.mjs) ran the same 606 prices. Chromium, Firefox and Playwright WebKit showed 395 cents after one keyboard adjustment and zero after dragging the slider to 100%. With the Wasm file missing, the page showed **Price unavailable**. Reloading with the file restored brought back 400 cents. The narrow browser check still leaves physical phones and native mobile packages to test.

## Pause only for three guests

At the first [ticket sale](tools/debugger/README.md#stop-only-for-three-guests) prompt, set `break 11 if guests === 3` and continue. The sale for two prints 10. The debugger pauses on the sale for three. Step over the calculation to see 15.

The native debugger checks names against the values available before the chosen line. It compares the same display used by `print` to an integer or Boolean. It runs no expressions from the prompt. A rejected edit keeps the previous breakpoint. Use ordinary breakpoints with `--no-values`.

The [command tests](tools/debugger/test.py) checked both 64-bit limits, repeated visits, missing names, replacement, clearing and stops inside helpers. A separate loop stopped at 64 selected values in 512 visits. Stepping through 27 examples preserved their normal output. This preview still requires small, trusted, synchronous CLI programs.

## Resume after the last cup on a page

Read cups 1 and 3, then add cup 2. Skipping two rows now shows cup 3 again. The [SQLite builder](tools/sql-builder/README.md#read-the-next-page) can take `after: 3` to show cups 4 and 5. The cursor must match the sort column. It uses the same checks and bound parameters as row values. Offsets still work for jumping ahead in a stable list.

The [booking tests](examples/booking/test.mts) covered both directions, earlier inserts and deletions, a missing boundary row, zero, empty text and invalid values. An independent sort agreed on 3,120 cursor pages and 2,160 offset pages. Chromium, Firefox and Playwright WebKit repeated the reservation checks. The worker still reads all three slots at once. Use a unique, fixed key for longer lists. Ties at the boundary are skipped and a sequence of reads does not freeze the data.

## Refresh the Next.js server rule when the seating changes

Five guests need **Two rows**. [Change the row size to five](examples/frameworks/README.md#edit-the-server-rule) in the running server starter and refresh. The CLI used to show **One row** while both HTML and React Server Component replies still said **Two rows**. Both replies now follow the saved rule.

In development, webpack watches the one seating file. The shared [loader](examples/frameworks/next/seating.cjs) compares the generated adapter with the one installed at startup. The Node.js server gets the new bytes in its own bundle and keeps the private package unchanged. Restart `npm run next-server` if the signature changes. Production still uses the packaged module and needs a rebuild. The development command listens on loopback.

The [live test](examples/frameworks/next-live.test.mjs) checked an edit, an unknown name, a signature mismatch and recovery after each error. With JavaScript disabled, Chromium, Firefox and Playwright WebKit kept five guests after each refresh. They showed two rows, one row and two rows again. None requested a Wasm file. The [production tests](examples/frameworks/next-server/test.mjs) also checked concurrent requests, invalid inputs and the files on each side.

This check used Next.js 16.5.3 on Linux. Other bundlers, the Edge runtime and physical devices remain outside this example. No package or site was published.

## Find the discount that never reached the price

The [discount example](examples/discount-price.blasto) prints `175`. If the helper returns the original 200 cents, [lint with `--unused`](docs/language/cli.md#find-a-missed-discount) points to the unused input on line 2, column 28. The equally named variable in the caller still counts as used. Plain lint keeps its layout checks. This is a source preview after 0.8.0.

The [CLI tests](tests/style.rs) use an empty tool search path. The parser already knows which binding a use belongs to. The HTML template parser supplies names read from outside the template loop so an item called `name` can hide a local `name`. Decoded text never supplies edit positions for the editor.

A separate check found the expected 500 unused names among 1,000 declarations. The broken price, corrected price, unused local, record, callback and template cases all printed the same lines on native and WASI. A survey of 81 accepted syntax programs and 89 example files reported nine unused names. Some are intentional, such as a list decoded only to check its shape. Five files with local imports and one with inline Rust were outside the check.

Use the extra flag on one file. A reference counts even if execution never reaches it. The tool makes no edits, loads no other source files and runs no user code. No site or package was updated.

## Start the next shift with empty orders and guests

The [next shift](examples/next-shift.blasto) prints `Soup for Mia`. Previously, the compiler looked for functions named `orders.clear` and `guests.clear`. In the source preview after 0.8.0, a standalone `.clear();` on a named local map or set drops the entries and resets the text count. Keep a copy with `let saved = orders;`. A declared dotted helper or a method on a trait parameter still works.

A separate comparison tried 48 sizes from zero to 1,024. Each program copied both collections, cleared them twice and checked the new entry and saved counts. The native command, WASI command, CGI, local Worker and browser Wasm under Node agreed. Chromium, Firefox and Playwright WebKit each ran all 48 sizes forward and backward on one Wasm instance. The [type tests](tests/phase0_types.rs) refill the full text allowance with a four-byte character, check nested values and keep earlier copies. The [syntax examples](verification/syntax/README.md) reject arguments, using the result, lists and changes to helper inputs. The [editor check](tests/lsp.rs) follows the receiver through a rename.

These are local checks. No live site or package was updated.

## Explain a drink search before sending it

Paste a tab between `mint` and `tea` in [the React menu](examples/react-quote/README.md#find-a-drink). The form used to say “Menu unavailable” even though the client had stopped the request locally. It now asks you to remove the tab, marks the field invalid and disables Search. Replacing the tab with a space lets you try again. A dropped request still lets you retry the same valid search.

The [generated TypeScript client](tools/http-client/README.md#find-a-drink) shares one check between `checkQueryText` and the request validator. The form gets the byte count, the limit and a reason for an invalid value. The API still accepts an empty string. The form requires a nonblank search. Regenerate the client to use the new helper.

A local comparison checked 194 valid inputs, 65 control characters, four unpaired surrogates and three oversized terms. The TypeScript guide printed `1050` and `Café latte`. Chromium, Firefox and Playwright WebKit reproduced the original message at 320 pixels wide. The [React tests](examples/react-quote/test.mjs) use a compiled local menu and simulate a dropped request. These Linux checks leave Safari and physical devices open.

## Rename an input of a private helper

In [the box rates](examples/box-rates.blasto), rename the `boxes` input of `total` to `boxCount`. The call becomes `item.quote(boxCount)`. The method declarations keep their own names. Previously the editor found both places but offered no rename from either. The parser now marks inputs of plain private helpers as local variables on the source map. The editor can reuse the same checks for shadowing, shorthand fields and name conflicts.

A separate check applied 13 renames in seven programs. All 26 edits matched the expected locations. Each edited program kept its output and passed its own tests on native and WASI. The shipping example still printed 500, 800 and 950. Another check used one name at 4,005 locations in a file with 1,000 callbacks. From 13 selected locations, shorter and longer names changed only the selected binding or returned no edit for a protected input.

The [editor tests](tests/lsp.rs) cover generic inputs, callback calls, record keys and open library files. Inputs of `main`, routes, exported functions and dotted helpers remain available for references only. Function type labels stay unchanged. Local rename still skips files with HTML templates and projects with embedded Rust.

## Limit several inputs on one route

A [box order](examples/box-quote.blasto) accepts 1 to 25 boxes and a pickup choice of 0 or 1. The previous compiler expected a closing parenthesis at the comma before the second range. Use commas between inputs and `&&` between the limits of one input. An integer without a range keeps the full range of its type. A GET can still take at most one text input. Only query parameters can have limits.

The compiler checks each name once and rejects repeated or unknown names. The [browser tests](tests/browser.mjs) check each range in JavaScript and directly in Wasm. The two files still load together when the limits change order. Changing the last limit makes an old pair fail to load. Existing functions with zero or one limit keep their previous signature.

In 112 orders, the native and WASI commands, CGI, a local Worker and browser Wasm in Node accepted the same 50 and rejected the other 62. The commands check both inputs in `main` because ordinary Blasto calls do not enforce HTTP limits. The local server returned 800 cents for two boxes with delivery, rejected either invalid input and then returned 4,250 cents for 25 boxes.

The [generated client](examples/frameworks/compat/http.mjs) sent one page request in each of Chromium, Firefox and Playwright WebKit on Linux. The server and browser both returned `🍵🍵 #41`. The client stopped an invalid page number, a long search term and an invalid page size before sending them. The [native WebSocket test](tests/websocket_server.mjs) checked independent ranges for seat and day before accepting a visitor. These checks used local services. Safari and physical phones still need separate runs.

## Pass the box count to a shipping method

In [box rates](examples/box-rates.blasto), two boxes cost 800 cents with delivery and three cost 950. Pickup stays at 500. Previously the compiler expected a closing parenthesis before the first method input. The parser now reads typed names like those in callbacks. It checks the receiver, the scalar inputs in order and the scalar result against each implementation. The helper can choose its own parameter names. A call uses the same argument parser as other expressions.

The [syntax cases](verification/syntax/v2.json) cover the example, nested method calls, repeated text and invalid declarations and calls. One local comparison passed all eight integer widths and signs, a boolean, a float and a string together on native and WASI. Changing any one input type failed at the implementing interface. A separate check compared 22 pickup and delivery quotes on native, WASI and a local Worker.

The trait and its implementations stay private in the entry file. The browser build rejected the private entry point. Marking it public failed because it used the private pickup type. No public trait exports, collection inputs or async methods were added.

## Show when a workspace can retry

The [usage dashboard](examples/saas-dashboard/README.md) used to show ten seconds even after the limit expired. In a 320-pixel touch simulation, Chromium, Firefox and Playwright WebKit all enabled the button too soon. A reply without a delay displayed “null seconds”.

The [client](examples/saas-dashboard/client.js) keeps a deadline per workspace on the page. Both weeks count toward the same limit. The button shows whole seconds left and the status announces when to try again. All three engines waited ten seconds without fetching another report. Selecting **Try again** then loaded the previous week for Spruce Labs at $0.00. The server still enforces the limit. The browser cannot reserve the next read or see reads from another tab. The checks used synthetic data on one machine.

## Read a saved receipt again

The [local shop](examples/local-shop/README.md) used to direct shoppers back to the home page when a receipt failed to load. Following that advice left an empty cart and lost the receipt address. **Try again** now repeats the reads at the same address. Only **Retry same order** sends a pending order again.

In Chromium, Firefox and Playwright WebKit, a 320-pixel touch page recovered receipt #1 for $19.50 after two failed reads. Each run sent one order. The [browser tests](examples/local-shop/browser.mjs) also interrupted the first Wasm load and the stock refresh with a pending order. These checks used local SQLite, sample orders and simulated touch input. No physical phone or payment provider was involved.

## Choose the next workshop time

The [booking page](examples/booking/README.md) used to select the first free table if a chosen time disappeared. In a local test, the server saved 11 AM for four people. When the confirmation was lost, the page enabled a second reservation for 9 AM and two people. Chromium, Firefox and Playwright WebKit all reproduced the change.

The page now starts with no time selected. A refresh keeps an available time and its group size. A submission, a failed schedule read or a refresh that finds the time taken clears the choice. The [browser tests](examples/booking/browser.mts) checked competing guests, a lost reply after a save, a request interrupted before the save and booking the last table. A separate run of the original example left the other times unselected in all three engines. The host still uses local SQLite and sample names. Guests should check the schedule after a lost reply. Real accounts, physical devices and production databases remain outside these checks.

## Rename a variable inside one match arm or callback

In [the seat count](examples/outcomes.blasto), rename `left` in `Result.Ok(left)` to `remaining`. The editor updates the value inside the message. The printed words “seats left” stay the same. The parser records one declaration for the guard and the body of a match arm. List callbacks, typed arrows and test ranges use the same local rename checks.

[Editor tests](tests/lsp.rs) cover nested names, shorthand record fields, captures, conflicting inputs and the 512-byte test range limit. An independent run applied 14 renames with 33 edits in seven examples. Native and WASI output stayed the same. A separate check used 1,000 callbacks inside a guarded match arm and checked 14 cursor positions across six scopes. Named function inputs and function type labels stay outside rename. Local rename still skips files with HTML templates and projects with embedded Rust.

## Open two React planners

In the [React checks](tools/react/README.md#run-the-checks), one planner retries a missing Wasm file and moves to five guests. A second copy of the server markup waits until the module is ready. React keeps that slider in place and enables it. Moving it to six leaves the first at five. The page makes two Wasm requests in total, including the failed request.

Chromium, Firefox and Playwright WebKit passed the hydration and production Vite checks on Linux. Each used the same compiled examples. A temporary copy used the ready client state during hydration. All three engines reported that the state disagreed with the loading screen from the server. The package runtime is unchanged. Safari and physical device checks remain open.

## Rename a value in one branch

In [the waiting list](examples/waiting-list.blasto), rename the first `guest` to `firstGuest`. The welcome line changes. The cancellation and the final loop still use `guest`. The editor records a name after reading its input and drops it before entering the other branch. An `else` name such as [the backup error](examples/job_050.blasto) has its own set of references.

All 63 [editor tests](tests/lsp.rs) passed. They cover a map key and value with the same name, shorthand fields, a typed JSON error and nested failures. A separate check applied 14 renames across eight examples. All 30 edits kept the programs’ output unchanged on native and WASI. Another check used one spelling at 4,005 locations across three scopes. Each rename changed only the selected variable. Function and callback inputs and `match` bindings still have references only. Local rename still skips files with HTML templates and projects with embedded Rust.

## Rename a loop variable

In [the numbered list](examples/numbered-items.blasto), change `name` to `guest`. Only the loop item and its use in the printed line change. The editor now treats loop variables like other local declarations. It records a counter after reading its starting value and a loop item after reading its collection. An outer variable with the same spelling keeps its own references. A discarded `_` stays out of the edit.

All 60 [editor tests](tests/lsp.rs) passed, including nested loops, shorthand fields, map entries, name collisions and a counter that starts from an outer value. An independent run applied ten renames with 33 edits to eight example programs. Each kept its original output. A second check verified 4,004 edits from four cursor positions for both a shorter and a longer name. Parameter, callback, conditional and match bindings still have references only. The editor skips local renames in files with HTML templates or projects with Rust code.

## Compare one market order in four hosts

The [market benchmark](benchmarks/market/README.md#compare-the-same-wasm-in-three-browsers-and-node) can now load the same release browser bundle in Node, Chromium, Firefox and Playwright WebKit. The optional `--browsers` flag uses Playwright from the framework examples. The ordinary command keeps its existing four targets. The new loop checks each answer and times batches of 600 calls so browsers can use their own clocks. It also checks that the route rejects zero and seven bags.

On a shared Linux x86-64 host, each of two runs checked 15,000 calls per host. The Wasm digest matched. Chromium and Firefox traded places between runs. The measurements cover adapter calls after loading, including Wasm instantiation. They exclude page startup and rendering. No Safari device or deployed Worker was involved. The [loop tests](benchmarks/market/orders.test.mjs) check the median, warm-up, errors in the first and last order, range checks and an unusable clock.

## Find a drink without losing a lunch quote

In [the React menu](examples/react-quote/README.md#find-a-drink), search for `café` to see **Café latte**. A separate form reads `queryByteLimit('drink', 'term')` from the generated v2 client. It counts UTF-8 bytes before submission. An edit cancels the last request and clears the answer. The lunch quote keeps its own state. The v1 routes stay available.

Five menu tests passed. Both TypeScript examples ran against the local server and printed `1050` and `Café latte`. An independent browser check ran in Chromium, Firefox and Playwright WebKit at 320 and 1,024 pixels wide. Each run preserved a $10.50 quote through five searches, blocked three invalid submissions and recovered after a dropped request. The [form test](examples/react-quote/test.mjs) also rebuilds the client with a four-byte limit and delays an earlier search. The public example needs a source build after 0.8.0. Keep private data out of URLs. These Linux runs cover simulated touch and keyboard input. Physical phones and Safari still need checks.

## Search a menu by name

[The menu](examples/menu-search.blasto) returns `Café latte` for `café`. A GET handler can now take one string with a limit such as `term.bytes() <= 60`. The limit counts decoded UTF-8 bytes. HTTP, CGI and Worker Wasm split fields first and use the same text decoder. The server keeps the decoded input alive while writing a reply that borrows it. The browser entry and generated TypeScript client check the same limit. Integer inputs still need plain digits.

An independent check sent 418 queries each to CGI and a local Worker in Node.js, including every single percent-encoded byte. The [shared tests](tests/http-query.mjs) also cover repeated and missing fields, emoji, malformed escapes, numeric fields and a term that looks like a host argument. Chromium, Firefox and Playwright WebKit checked the generated client against browser Wasm and a local server. This preview uses the route’s one limit. Keep private information out of URLs and check gateway size limits separately. No Worker was deployed.

While checking the HTTP adapter, five of 24 oversized PATCH requests hit a broken pipe or a connection reset. A server can reject the declared size while a client is still sending the body. The native test now checks the early 413 reply using `Expect: 100-continue` and also sends the full oversized body with chunked transfer. Both cases require the same JSON error. The server’s 1 MiB limit is unchanged.

## Find an oversized escaped label

[The label example](docs/language/syntax.md#join-text-and-write-fixed-html) counts 14 bytes in `Tea &amp; cake`. An ampersand takes five bytes after escaping. When the result exceeds 1 MiB, native and WASI programs now report the Blasto function and the start of the failing `html.escape` call. The compiler marks each call and forwards its location through both escape helpers. [Regression cases](tests/functions.mjs) check imported code, two calls on one line and an error while calculating the input. This covers direct calls. Rendering a full HTML template uses a separate path.

Compared with `90e54bb`, both tested browser bundles were byte-identical. One accepted a string and one repeated a short input before escaping it. A local Worker route returned the expected sizes for six counts. A standalone Worker module running the example printed 14 on both builds. It uses the WASI command-line entry point. This was its first checked call needing a source location, so the module grew from 69,696 to 76,121 bytes in a release build with Rust 1.88.0. The JavaScript host and its types were unchanged.

## Rename a counter without changing a helper

In [the guest list](examples/guests.blasto), rename the local `count` to `total`. Four places change. The helper named `count` and its callers keep their names. The source map marks ordinary `let` and `const` declarations and shorthand fields. A rename preserves each field key and checks the changed locations by mapping the proposed text again. The editor sends ranges for the open document, including unsaved changes.

An independent editor run applied eight renames with 25 edits across six example programs. All six kept the same native output. A separate check compared 4,002 edits from four positions for both a shorter name and a longer one. [Editor tests](tests/lsp.rs) cover versioned edits, shadowing, record keys, invalid names and conflicts. Local rename skips parameters, loop items, callback inputs, guard and pattern bindings, files containing `html.template` and projects with Rust code. Mapping does not check all value types. Review the edits and run the program’s tests.

## Follow the counter in the guest list

In [the guest list](examples/guests.blasto), Go to Definition used to jump from the counter to a function with the same name. The source map now records local declarations, reads and writes while the parser enters and leaves scopes. The editor uses this information for navigation and references. The counter has four locations including its declaration. The helper has five.

A separate editor run checked 258 lookups at 86 locations for 37 bindings across eight programs. [Regression tests](tests/lsp.rs) include unsaved changes, shadowing, UTF-16 positions, updates, object shorthand, list reads and a dotted helper with the same spelling. Local lookup needs a program the parser can map. It does not cover embedded Rust, route annotations or names inside HTML template text. Rename still covers plain private helpers only.

## Check a sensor program on Arm64 Linux

A source build now accepts `--target aarch64-unknown-linux-gnu` for a native archive. The [monitor check](examples/iot-monitor/README.md#try-arm64-linux-under-qemu) links the Blasto archive and C reader into one Arm64 program. It uses QEMU user mode on x86-64 Linux. The default host build still produces a shared library. A regression test checks that both CLI help and the command reference name the Arm64 Linux target.

The host and emulated monitors each checked 1,999 numeric inputs, malformed readings, recovery after a 1 MiB line, serial settings, split frames, disconnect and restoration on interrupt. Native and WASI tests passed the six warning examples and signed boundaries. Separate Arm64 callers under QEMU passed the 606 price cases, range and version checks, arithmetic and loop errors, and a successful call after the errors. A physical board and sensor remain untested.

## Keep all digits in a ticket snapshot

The [test kit](tools/test-kit/README.md#check-ticket-numbers-and-refunds) can now call helpers with individual 64-bit integers and compare their results directly. The JSON tag keeps a ticket number distinct from a string or an ordinary number. The compiled browser adapter checks the signed or unsigned range.

All six tests passed, including the smallest signed result, the largest unsigned result and two adjacent ticket numbers that round to the same JavaScript number. Invalid arguments left the saved file alone even with an explicit update. A separate comparison against Python integer arithmetic matched 512 tickets and 512 refunds. The browser restriction on 64-bit integers inside records and lists still applies.

## Time the same apple order on two servers

The [optional Node.js comparison](examples/observed-api/README.md#compare-blasto-with-nodejs) runs a one-thread Blasto release build and a plain Node.js HTTP server in separate processes. A third process checks all replies and measures elapsed time. The default command still compares one and four Blasto threads.

All ten tests passed with Collector 0.167.0. All 8,000 timed replies matched in a separate run. Node.js led three pairs and Blasto led one. Client work, new connections and other jobs on the host can affect the result. The Node.js example covers only the benchmark requests.

## Read a timer from a tea label

The [Ollama client](examples/streaming/ollama.mjs) used to turn an unmatched surrogate in a JSON string into a replacement character. It could accept a damaged card. Both local clients now pass each response string directly to [streamTokens](tools/async-js/README.md#read-strings-from-an-npm-package). The [card rules](examples/streaming/card.blastospec) distinguish a split network read from a broken response string. The [offline checks](examples/streaming/README.md#keep-the-whole-tea-cup) preserve a complete cup across reads and reject incomplete pieces before display. These fixtures use local HTTP servers and the compiled card rule. They do not establish compatibility with a live Ollama installation.

The [optional llama.cpp client](examples/streaming/README.md#read-a-tea-label-with-llamacpp) streams text through the compiled card rule. In a local CPU run with SmolLM2 135M, four direct questions reached the token limit. With two worked examples, all eight sample labels produced the expected time. The client rejects a finished answer that differs from the label.

The [fixture checks](examples/streaming/llama.test.mjs) cover partial events, a split UTF-8 character, cancellation, invalid text, cut-off replies, redirects and mismatched times. A separate offline run stopped after one draft and completed the next request. The example uses a single local model with fixed inputs. No model runs in the tests.

## Format selected lines in the editor

In [the ticket program](docs/language/cli.md#format-a-file-and-check-its-layout), select a word on the return line and choose **Format Selection**. The language server reads the whole open file for context and sends one edit for just the selected lines. The file on disk stays unchanged.

The [editor tests](tests/lsp.rs) cover tabs and spaces, a selection ending at column zero, UTF-16 offsets, CRLF, unsaved edits, multiline templates and incomplete code. The formatter still needs a complete document with supported delimiters.

## Give a bakery worker more time

The [bakery example](examples/jobs/README.md#keep-a-slow-order) lets a worker renew its current attempt before expiry. The same Redis comparison used for a packing plan also protects the new deadline. Renewals cannot revive an expired attempt or shorten a lease.

The [tests](examples/jobs/test.mjs) cover recovery, retries and competing claims. In a separate timed run, order 1 survived a Redis restart and finished after its original deadline on the first attempt. The trusted clock and private store are still required.

## Find a field inside a record

Try `items.book.` in [the shop](examples/local-shop/shop.blasto). The editor follows `book` from `Catalog` to `Product`. In [the receipt](examples/calendar-money/shares.blasto), it follows `amount` from `Money` to the imported `Decimal`. Every step uses the declaring file and prefers unsaved changes.

The [checks](tests/lsp.rs) cover the three products, a conflicting local type, UTF-16 edits and incomplete code. The editor follows up to eight required record fields on a named value. It stops at optional or nullable fields, lists and method calls.

## Complete a helper’s result in the editor

Find `order.cents` in [the worksheet](examples/desktop-sheet/order.blasto). The editor now offers all four fields and jumps to the price in `Order` even though `Item` also has a field named `cents`. The local variable gets its type from the declared result of `quote`.

The [editor checks](tests/lsp.rs) cover a list result, selection, a loop and a callback as well as hidden and duplicate helpers. Separate completion, hover and definition requests covered 17 field uses in six examples. Use a direct call in a local declaration. The editor skips imported helpers, generic calls and chained results.

## Keep five guests selected in Next.js

Change the [seating rule](examples/frameworks/README.md#keep-the-guest-count-while-editing) while the client page is open. Fast Refresh alone could leave the previous answer on screen. The page now passes React the loader for the current Wasm file. A late reply from an older load cannot replace it.

The [browser check](examples/frameworks/next-live.test.mjs) edits a temporary copy, rejects a bad name and an incompatible signature, then restores the rule on the same page. The development loader watches one trusted file in webpack. It leaves the static export and the separate Server Component build alone. Restart the client after a type change.

## Refresh a seating signal in Angular

Choose five guests in the [Angular preview](examples/web-more/README.md#keep-the-guest-count-while-editing-in-angular). Widen a row to five and see the new answer without moving the slider. The [live checks](examples/web-more/live.test.mjs) also exercise a compiler error, the last working rule and a correction on the same page.

The preview uses Vite and Angular’s runtime compiler on loopback. The Angular CLI still builds the production page with the generated Wasm loader. Changes to a function signature can reload the preview.

## Read an async iterator of text

The [tea example](tools/async-js/README.md#read-strings-from-an-npm-package) accepts strings from an async generator. The adapter waits for a draft to finish displaying before pulling the next token. On an early stop it asks the iterator to close. The host remains responsible for cancelling its own work.

[Tests](tools/async-js/test.mjs) check the local packages, TypeScript, generated Wasm, byte and token limits, Unicode, slow updates and cancellation. The checks use fixed text without an external model. After Firefox restored an enabled Play button on reload, the example now disables both buttons when loading fails. For split UTF-8 bytes use the existing stream reader.

## Read each snack’s limit

The [generated TypeScript client](tools/http-client/README.md#read-the-count-for-each-snack) follows object fields and uses `*` for a list item. A form can read the count limits without creating a sample bag. The [menu form](examples/react-quote/README.md) keeps its existing calls for direct fields.

The [client checks](tools/http-client/test.mjs) cover optional and nullable inputs, invalid paths, a native request above the limit and the two endpoints of the range through Wasm and HTTP. The browser check expects one request and verifies local rejection of 256. The path describes a request schema. It cannot select a particular row.

## Match market logs with a local Collector

The [market gateway](examples/observed-api/README.md#send-the-logs-too) can now send a log record to `/v1/logs` with `--logs`. Its [exporters](examples/observed-api/traces.mjs) count dropped logs and traces separately. A full log queue leaves room for traces. The [tests](examples/observed-api/test.mjs) also check skipped standard output, rejected records and a stalled receiver.

The [optional market check](examples/observed-api/README.md#check-a-real-collector) sent four requests through the gateway. OpenTelemetry Collector 0.167.0 on Linux decoded four logs and six spans in separate files. The trace IDs, server span IDs, end times, durations and status codes matched. Both calls to Blasto had the expected parent. No traces or logs were dropped.

The default tests still use the small local recorder. The extra check needs an installed Collector and a built market server. It covers OTLP over HTTP with JSON and a temporary file. Production storage and dashboards remain unverified.

## Choose several stops on a tour

The [tour form](tools/browser-dom/README.md#choose-tour-stops) passes selected option values to a Blasto string list. Choose two stops to see a route. Resetting the form restores the original stop. The adapter takes a fresh copy on every change so a later selection cannot change an earlier request.

The [browser checks](tools/browser-dom/test.mjs) cover document order, empty and required menus, repeated values, reset, disposal and a missing Wasm file. The input supplies strings. Convert numeric option values separately.

## Check the worksheet’s Wasm memory

The [memory comparison](examples/desktop-sheet/README.md#check-wasm-memory-while-editing) checked 1,088 orders per build in Chromium, Firefox and WebKit. The app used one instance. The ordinary build created 1,088. In this run both started at 1,114,112 bytes per instance and neither grew. This measures linear memory on a private browser page. It cannot show whether the allocator reused space inside that memory.

[Tests](examples/desktop-sheet/benchmark.test.mjs) force a buffer change before and after warm-up, check totals across fresh instances and restore the constructor after failures. Run the timing benchmark separately.

## Change a seating rule in Nuxt

[Start the Nuxt preview](examples/web-more/README.md#keep-the-guest-count-while-editing-in-nuxt) and choose five guests. Edit the rule and see the answer change without moving the slider. A bad edit leaves the last working calculation available until the next successful save.

The [checks](examples/web-more/live.test.mjs) read the server response before opening the page. The slider starts disabled. The browser loads Wasm, handles an edit and a compiler error, and recovers on the original page. Only Nuxt’s client build gets the Blasto plugin. The static build keeps the ordinary loader. Changing a signature can reload the page.

## Keep five guests selected while editing an Astro page

Run [the Astro preview](examples/web-more/README.md#keep-the-guest-count-while-editing-in-astro) and change how many people fit in a row. A typo shows a warning beside the last working result. Correct the rule and the warning disappears.

Astro sent a full reload on the save after a compiler error. That reset the slider to four. The [Vite plugin](tools/vite-plugin/README.md#edit-a-calculation-without-losing-form-input) now offers browser events for this preview. The [live checks](examples/web-more/live.test.mjs) keep the page and guest count through a correction. The default overlay remains available to other starters. The [plugin checks](tools/vite-plugin/test.mjs) reject an invalid first import and production build. Signature changes can still reload a live page.

## Step over a ticket calculation

[Pause on line 11](tools/debugger/README.md#step-over-a-call) and use `next` to see the first total of 10. For the second sale, `step` enters `cost`. Use `stack` to see who called it and `finish` to reach the total of 15.

The [debugger checks](tools/debugger/test.py) cover breakpoints during both commands, repeated and recursive calls, generic helpers and unchanged overflow locations. Each named call gets a new number, so a second helper on the same line cannot take the place of the first. The stack shows each caller’s last available stop. Only the current call exposes values. This still needs a small trusted native program.

## Read two cups at a time

The [SQLite builder](tools/sql-builder/README.md#read-the-next-page) can order a filtered query by a column in the schema. When the matching IDs arrived as 3, 5, 1 and 4, a limit alone returned 3 and 5 first. Asking for ascending IDs now gives 1 and 3, then 4 and 5. The booking worker reads the morning in slot order.

The [booking tests](examples/booking/test.mts) check column names, direction, offsets, bound values and unchanged queries without an order. In a separate comparison, 720 SQLite pages matched independent sorting and slicing. Use a unique sort key and keep the rows stable while paging. Inserting or removing rows can move a page boundary.

## Split a ticket or a refund in whole cents

[Share a USD 3.63 lunch](examples/calendar-money/README.md#split-the-ticket) between two guests. They pay USD 1.82 and USD 1.81 in order. The [helper](examples/calendar-money/shares.blasto) also puts any leftover refund cents on the first shares. It supports 1 to 255 guests and the shop’s two-decimal currencies.

The [checks](examples/calendar-money/check.py) compare 35 receipts and six errors on native, WASI and the browser module under Node. The browser module also splits both signed amount limits across every supported group size.

## Use the lunch menu’s limits in React

The [quote form](examples/react-quote/README.md) reads numeric input limits from the [generated client](tools/http-client/README.md#use-the-api-limits-in-a-form). Lowering the extra charge limit to 100 cents in a copy of the menu used to leave the field at 200 after rebuilding. The browser check now expects 100, enters 101 and verifies the updated message and absence of a request.

The [client tests](tools/http-client/test.mjs) cover TypeScript and JavaScript callers, including invalid keys and changes to a returned range. The helper reads direct integer fields in a query or JSON body. Regenerate the client after changing the API.

## Keep one chat tab open while the other server restarts

Start [two copies of the studio](examples/chat/README.md#keep-the-room-open-during-a-restart) on one computer with `--shared`. Stop Maya’s server. Owen can still post a reply. After a restart on the same port, Maya sees the reply once and keeps her draft. The default room still lives in memory. The single-server `--save` option keeps its own file.

The [two-process check](examples/chat/test.mjs) first accepted two copies of a simultaneous duplicate. The shared room now checks the latest committed note with Blasto under a SQLite write lock. In a separate run of 24 races, exactly one copy won each time. Both streams agreed on order. A restart restored the last 20 notes. The [browser checks](examples/chat/browser.mjs) passed in Chromium, Firefox and Playwright WebKit. This local demo has no user accounts. Keep the directory private and use made-up messages.

## Jump to a calculation in an open file

In [the market prices](examples/market/prices.blasto), choose **Go to Symbol in Editor** and select `subtotal`. The language server lists `Order`, `subtotal` and `pickup` from the open text, including unsaved changes. It reads top-level declarations in one Blasto file up to 1 MiB. An unfinished body can hide a later declaration until you close the brace.

The [editor tests](tests/lsp.rs) check both flat and hierarchical responses, UTF-16 positions, nested blocks, unfinished code and names in comments or strings. A separate check matched the names and declaration ranges of 65 entries in 16 programs. The checks used the editor protocol over standard input and output.

## Check the dinner choices in Expo

Open [the restaurant preview](examples/expo/README.md) and choose **Tomorrow**. The web buttons now tell assistive technology which dinner and link are active. Android and iOS still use the React Native selected state.

The [browser test](examples/expo/web.test.mjs) originally found no pressed choices. It now finds two pressed buttons and four other choices with an explicit off state. Chromium, Firefox and Playwright WebKit passed with simulated touch at 320 pixels and keyboard input at 1024 pixels. Each run switches the export offline, changes the dinner and checks all four link states. The Android and iOS exports contain both menus. Device and screen reader checks remain open.

## Start over on the tour form

On the [tour form](tools/browser-dom/README.md), check **Include a guide** and choose **Start over**. The controls return to Mia and four guests. The answer returns to one row. Previously a native reset could leave the old answer visible until the next edit.

The [browser tests](tools/browser-dom/test.mjs) exercise the compiled booking rule in Chromium, Firefox and Playwright WebKit. They also check cancelled resets, controls linked to a form by ID, a separate output form, late replies and disposal. The adapter attaches listeners to the forms present at binding time. Bind again if controls change forms.

## Look up a book selected from a list

In [the library report](examples/job_101.blasto), place the cursor after the dot in `loan.title`. The editor follows `const loan = loans[index];` back to `loans: Loan[]`. It offers the three fields of `Loan`, shows each type on hover and jumps to the declaration. A later list with the same name cannot change which fields belong to the selected book.

The [editor checks](tests/lsp.rs) cover a named index, a number, shadowed names, a backtick message and a selection inside an `if` guard. Its fallback keeps the outer binding. A separate run checked completion, hover and exact declaration ranges at 62 locations across 18 programs. Native and WASI runs sorted two overdue loans, skipped a returned book, accepted an empty list and rejected an incomplete record. Use a named list with an explicit element type. The lookup skips nested lists, calls and fallbacks such as `rows[i] ?? other`.

## Find fields while searching a list

In [the price lookup](examples/job_010.blasto), the editor offers `item` and `cents` on both the row being checked and the price that `findLast` returns. The match is in scope only when the search succeeds. In [the library report](examples/job_101.blasto), hover over `loan.dueDay` inside `map` or `filter` to see `u32`.

The [editor tests](tests/lsp.rs) cover nested callbacks, shadowed names, matching and conflicting types and a missing result. The editor follows one named list with a declared item type. It skips chained calls and `reduce`. A separate check covered 69 field uses across 20 programs. The six price history cases and the [price edits](examples/job_041.blasto) ran on native and WASI.

## Change a seating rule in SolidJS

Try [the SolidJS preview](examples/web-more/README.md#keep-the-guest-count-while-editing-in-solidjs) to move from two rows to one without losing the five selected guests. The [Vite configuration](examples/web-more/solid/vite.live.mjs) resolves the refresh helper's dependency in the SolidJS project. The plugin changes the calculation in place, so the component updates its signal after a Vite update and removes the listener on cleanup. Without that update the old answer stayed visible until the slider moved.

The [shared checks](examples/frameworks/compat/live.mjs) start SolidJS from the checkout in Chromium and edit a copy in Chromium, Firefox and Playwright WebKit. They verify the answer, slider and page identity through an edit, a compiler error and recovery. These passed with only the SolidJS group's dependencies installed. All 24 keyboard and simulated touch scenarios also passed on production builds of Angular, Astro, SolidJS and Nuxt. The regular builds still use the generated kit. A changed function signature may reload the preview. Safari and physical devices need separate checks.

## Check each draft from a local model server

The [optional tea client](examples/streaming/README.md#check-a-short-answer-from-a-local-model) asks a fixed question on IPv4 loopback. The host reads newline-delimited JSON and uses the existing [stream helper](tools/async-js/README.md). The [Blasto rule](tools/async-js/example/answer.blasto) checks the length of each draft and requires a period on the finished card. Only a normal stop can finish a card. Use a trusted offline server. A local address alone cannot guarantee where a server sends the question.

All eight [fixture tests](examples/streaming/ollama.test.mjs) passed. The server waited for the client to display the first draft before sending the rest. A cancelled request closed the connection both before and after the first draft. A rejected draft stayed off screen. The checks include broken input, redirects and the command itself. The Linux build runs these tests against a temporary server. The four async adapter tests also passed, including the Chromium example. No model, API key or external inference service was used. The behavior and speed of a real model remain unverified.

## Share a dashboard request limit on one machine

[Two dashboard processes](examples/saas-dashboard/README.md#share-a-limit-across-two-servers) can share a rolling ten-second window without an extra service. The default still gives each server its own allowance. The [Blasto rule](examples/saas-dashboard/usage.blasto) rounds the wait up to whole seconds. The [host](examples/saas-dashboard/limits.mjs) checks the clock and records accepted reads in one SQLite transaction. A lock timeout or a clock behind the latest read for that workspace returns HTTP 503.

After seven reads, two processes used to accept seven more requests from a burst of twelve. The [test](examples/saas-dashboard/test.mjs) now admits exactly one. It checks a restart, a separate workspace, the exact expiry time, a clock change, a blocked writer and recovery. Twenty inline tests passed on both native and WASI. The loaded module matched the six overage and [seven retry cases](examples/saas-dashboard/retry.blastospec). Chromium passed the narrow touch and wide keyboard checks. In a separate run with the command-line option, two processes admitted eight of sixteen requests while an isolated server stayed available. The files are local and the workspaces are synthetic. Network storage, separate machines and tenant identity remain outside this example.

## Edit a seating rule in Vue and Svelte

Five guests can go from two rows to one while the slider stays at five. Try [the three live previews](examples/frameworks/README.md#keep-the-guest-count-while-editing). The Vite plugin updates the function in place. Vue refreshes the reference to the loaded module and Svelte assigns a new object so both update the answer. Each app removes its listener when the component closes. The production builds still use the shared Wasm kit.

The [browser tests](examples/frameworks/live.test.mjs) start each app from this checkout in Chromium. That caught a dependency lookup error hidden by the temporary copies. The shared Vite root contains the rule and the apps, with npm packages one level down in the framework project. Vite resolves imports from each app and serves Svelte as ES modules to avoid invalidating URLs on first load in Firefox. On copies, Chromium, Firefox and Playwright WebKit checked all three sliders through a successful edit, a compile error and recovery. A change to the function signature can reset the page. Safari and physical phones still need separate checks.

## Create a React seating planner

With the [React starter](docs/language/cli.md#start-a-react-project), five guests need two rows. A rule edit can change the answer to one row without resetting the slider. The compiler writes the same seating function as the browser starter, a TSX page, a lockfile and local copies of the Vite plugin and React preset. Creation does not invoke npm. An existing directory is left alone. The copies stay with the project when the compiler changes.

The [CLI tests](tests/templates.rs) cover all eight starters. The [React test](examples/frameworks/react/starter.test.mjs) created a project outside the checkout in a path with spaces. It installed cached dependencies with scripts disabled, checked a rejected TypeScript call and exercised development and production builds in Chromium, Firefox and Playwright WebKit. Blocking Wasm disabled the slider. The Linux build workflow runs the Chromium case. Real Safari and mobile devices need separate checks.

The Docker copy rules include the starter assets and previously omitted browser, native and editor sources. A local Docker build exported those inputs without a base image and Cargo checked the exported tree. The complete Rust container build still needs a run with the pinned image.

## Find the seat after reading a ticket

In [the ticket reader](examples/read-ticket.blasto), the editor uses the declared `Ticket` type after the JSON read succeeds. The expression reading the data, the fallback and the next statement still see any outer variable. A list declared in the same way also supplies the type of each row in a loop.

The [editor tests](tests/lsp.rs) check suggestions, hover and navigation for the seat field, nested guards, one-line branches, a shadowed name and a loop with numbered entries. Native and WASI both printed `Seat 7` and `Check your ticket.` A separate list check added 3 and 7 and handled a missing seat. The editor still requires explicit types on these bindings.

## Find a field inside a message

In the [ticket example](examples/job_047.blasto), hover over `seat` in `${ticket.seat}` to see its type. The editor reads expressions in backtick strings during lookup. It skips ordinary text and escaped dollar signs. Each nested expression tracks its own braces. Literal diagnostics still use the whole string.

The [editor tests](tests/lsp.rs) cover escaped text, emoji, partial names, nested strings and closing braces in quoted text and comments. Native and WASI runs agreed for duplicate and distinct seats. The [packing slip](examples/job_021.blasto) escaped the ampersand in Tea & Cake once and gave a total of 375 cents. An empty order gave the empty message. These lookups cover Blasto expressions inside `${...}`. The separate placeholders in `html.template` still belong to the HTML template language.

## Find the fields of a worksheet row

In the [worksheet](examples/desktop-sheet/order.blasto), each item has a number of bunches and a price in cents. The editor now follows the explicit `items: Item[]` input into the loop. Completion, hover and definition also work for the value in a numbered loop over `items.entries()`.

The [editor tests](tests/lsp.rs) check the worksheet fields, the index, nested loops, a local list with the same name, a one-line body and restoration of the outer variable. The worksheet sample gave 16,500 cents on native and WASI. A separate numbered list with prices of 100 and 25 cents gave 150 cents when each price was multiplied by its position starting at one. The editor looks up a single named list at the loop header. It skips untyped lists, calls, nested lists and generic parameters.

## Count browser JSON bytes without encoding every separator

For the first six-row [worksheet order](examples/desktop-sheet/README.md#compare-javascript-and-blasto-in-three-browsers), the generated adapter now calls `TextEncoder.encode` four times instead of 53 in Node. ASCII text has one byte per code unit. The adapter counts that length directly, then uses a UTF-8 encoder for any fragment containing other characters. The Wasm module and the 1 MiB limit stay the same.

The [browser record tests](tests/browser_records.mjs) compare encoder calls for one and 64 ASCII records. They check the last allowed byte, one byte over and the next small order with ASCII, accented letters, emoji and JSON escapes in both fresh and persistent calls. The [product example in the function tests](tests/functions.mjs) now checks a list with a Unicode name, a missing field, a negative price and a subsequent empty cart. Its previous expectation that browser builds reject all product lists predates record support. The worksheet comparison still favors JavaScript in Chromium, Firefox and WebKit. Costs depend on the order and host.

## Time a six-row order in three browsers

The [worksheet comparison](examples/desktop-sheet/README.md#compare-javascript-and-blasto-in-three-browsers) checks 64 six-row orders per batch, including the original $324.50 sheet and the $368.00 edit. The JavaScript calculation took less time in all three local browser runs. The persistent Blasto API does extra work to validate and transfer record data. Both measurements include checking every line and both totals. No fixed performance threshold is assumed.

Chromium, Firefox and Playwright WebKit ran 12 alternating pairs each. The [tests](examples/desktop-sheet/benchmark.test.mjs) catch incorrect lines even if the total stays the same. Use these results for the cost of a loaded call. Page load, editing, rendering and desktop hosts need separate measurements.

## Find the price and quantity in a market order

In [the market calculation](examples/market/prices.blasto), completing `order.` offers `unitCents` and `quantity`. Both are `u16`. Hover shows the field declaration and **Go to Definition** selects its name in the interface. The editor uses the explicit type on a function input or a local variable. It reads local and directly imported interfaces, including unsaved text and cached package pins.

The [editor tests](tests/lsp.rs) check both market fields, a partially typed name after an emoji, an unsaved import, optional and nullable fields, shadowed names and a helper with a matching prefix. The [shipping example](examples/shipping.blasto) checks that the editor finds `item.fee` in `Pickup.quote`. An inner binding hides outer fields only within its callback, guard, loop or match arm. The tests cover typed and untyped callbacks, braced and single-statement loops, nested conditions, a trailing comma in a match binding and restoration of the outer record. A generic helper call keeps its own definition. Commas in a helper call’s type arguments or a local arrow’s return type do not end the callback. The editor skips ambiguous bindings and does not infer types through calls, arrays or nested field access. References and rename still apply to functions.

## Complete a helper or a case after a dot

The [editor](editors/vscode/README.md) offers `Ticket.Group` and `Ticket.Cancelled` in the [ticket example](examples/match-guards.blasto). It keeps the prefix and replaces only the member name, including the old suffix if the cursor is in the middle. It uses declarations from the current file and named imports, including unsaved edits. It leaves arguments alone and does not infer expression types.

The [stdio tests](tests/lsp.rs) cover CRLF and UTF-16 offsets, local helpers, builtins, enum payloads, unions, shadowed outcome names, closed and unsaved imports, comments, decimals and a missing package pin. Completion uses the package cache. Diagnostics can still fetch a dependency when opening a program.

## Number items in a list

The [guest list](examples/numbered-items.blasto) uses `for (const [index, name] of names.entries())` to print names with row numbers. A named array or list uses the same work limit and local item copies as a value loop. Enumerating the iterator adds a zero-based `u32` position without building an intermediate list of pairs. A declared helper with the same dotted name keeps precedence.

The syntax cases check the numbered names and reject duplicate bindings. Type tests cover fixed arrays, empty lists, records, skipped items, local edits, loop limits and existing map helpers. The [shopping list tests](tests/growable.mjs) checked numbered rows on native, WASI and browser Wasm. All 76 syntax programs passed on native and WASI, with 215 expected rejections. The preview is limited to a named input in a two-name loop.

## Distinguish a missing reply from a group that needs another table

The [seating example](examples/outcomes.blasto) combines `Option<u32>` and `Result<u32, string>`. The compiler reuses the enum checks for exhaustive matches, storage size and tagged JSON. Source declarations keep their existing names.

[Type tests](tests/phase0_types.rs) exercise generic helpers, nested JSON, lists, name collisions and incorrect payloads. The [syntax suite](verification/syntax/README.md) checks the example on native and WASI. These built-in choices do not add user-defined generic enums or catch runtime failures.

## Check the price of different items

The [price helper](examples/priced.blasto) accepts any record with a required `cents` field of type `u32`. Blasto generates a Rust trait for each field name and implements it for records with that required field. A helper can return the original record. Chained reads such as `cart.items[i].name` borrow the list before indexing it. The generated-code test checks the borrow and the runtime test checks the selected name.

[Type tests](tests/phase0_types.rs) check two bounds, extra fields, missing and mistyped prices, optional and nullable prices, and the signature from `doc`. The syntax cases cover native and WASI. Bounds on generic interfaces remain open.

## Choose a shipping charge by type

After 0.8.0 the [shipping example](examples/shipping.blasto) uses a private trait and two explicit implementations. The generated Rust trait borrows the receiver and calls the checked helper for its type. The native and WASI tests returned 500 and 800 cents and covered all three helpers.

The [type tests](tests/phase0_types.rs) check method signatures, explicit opt-in and namespaced calls. A local with the same name hides the receiver until the end of its scope. Documentation lists possible targets. This first version keeps traits in the entry file and methods take no further arguments.

## Check a condition in a match

After 0.8.0 the [ticket example](examples/match-guards.blasto) puts groups of five at two tables. Both forms of `match` check the pattern before evaluating a boolean guard. Tests cover bindings, order, skipped conditions, fallthrough, repeated patterns and missing cases. Guards leave the usual coverage rules in place. Nested patterns remain open.

## Create a browser project

After 0.8.0 [blasto create](docs/language/cli.md#choose-a-starter) shares the template list and file creation rules of blasto new. The browser starter embeds a seating rule and a local page. Use a fresh directory, build the kit and serve only the public folder. The starter needs no JavaScript packages. All seven project templates passed and Chromium checked the slider with working and missing Wasm.

## Check an application before shipping it

The [application checks](docs/application-checks.md) connect the examples to their tests and list remaining platform and service checks. The results distinguish local runs, simulated inputs, cross-compilation and work that requires physical hardware. The [optional client check](tools/http-client/README.md#repeat-the-request-in-three-browsers) sent a nested record through Wasm and a native server in Chromium, Firefox and WebKit. Each returned the same bag.

## Build an application from source

The [application guide](docs/applications.md) connects 28 tasks to examples and lists the limits for each host. It separates the language features from code supplied by a framework or a host. These changes are source previews after 0.8.0.

The combined checks passed 631 compiler tests and 126 CLI tests. Three helper processes in the compiler suite are ignored as standalone tests. The syntax suite ran 66 programs on native and WASI targets and checked 201 expected rejections. The four web starters ran in Chromium. See the sections below for host checks and remaining device and database work.

## Run the seating checks with a local Safari driver

The [desktop runner](examples/frameworks/safari/README.md) uses an existing Mac WebDriver setup. It serves production files on loopback, starts a fresh session for each app and simulates a missing Wasm response without changing the build.

Five [protocol tests](examples/frameworks/safari/test.mjs) passed on Linux. A simulated driver exercised all eight production sites in Playwright WebKit and closed each session. Safari on macOS and iOS still need separate checks.

## Edit the React seating rule without losing the guest count

The [React live preview](examples/frameworks/README.md#keep-the-guest-count-while-editing) uses the Vite plugin only for `npm run react:live`. It loads the shared rule directly and renders the same React component again after an update. The regular starters and production builds keep their existing Wasm loader. Changes to the function signature can still reload the page.

The [live edit check](examples/frameworks/live.test.mjs) edited a temporary copy in Chromium, Firefox and Playwright WebKit. Five guests stayed selected as **Two rows** changed to **One row**. The keyboard still worked after a compile error. Restoring the rule showed **Two rows** without a reload. A separate run on the real starter checked a blocked Wasm load and recovery. Safari and physical devices still need a run. All four production starters passed the keyboard and simulated touch checks in Chromium, Firefox and Playwright WebKit.

## Check seating on desktop and touch screens

The [browser checks](examples/frameworks/compat/README.md) passed 24 scenarios across React, Vue, Svelte and Next.js in Chromium, Firefox and WebKit. They verify keyboard and touch input, layout, a missing Wasm asset and recovery. Firefox restored an enabled slider after a failed reload in Next.js. The shared React input now disables that restoration.

Touch checks use emulation. Verify Safari and physical phones separately.

## Take the first or last item on a waiting list

The [waiting list](examples/waiting-list.blasto) uses a checked branch to remove one guest. Tests cover stored false, empty lists, the text limit, existing helper names and read-only inputs. A queue uses the same 1,024-item limit as other growable lists. Removing the first item moves the rest forward.

## Preview a restaurant menu with React Native

The [Expo preview](examples/expo/README.md) builds eight states from two dinners and four booking link choices. Six Blasto checks and three Node tests passed. Both Hermes bundles contained the menu data. Chromium passed offline touch and keyboard checks. Blasto runs at build time. Device and simulator validation remain open. No reservations are sent.

## Build a library for a phone

Use [a supported target](docs/language/cli.md#link-a-static-library-into-an-app) to build a static archive and header. The [packaging commands](examples/mobile/README.md) use an Android NDK and JDK for an AAR or Xcode for an XCFramework. Keep the device and simulator slices separate.

Linux checks built both Android archives, the iPhone archive and both simulator archives. Their headers match and the bridge objects have the expected CPU type and price symbol. The C caller passed with a host static library. Synthetic packaging tests check the assembly steps. Final platform linking, signing and device checks remain open.

## Show a price in Flutter on Linux

The [Flutter example](examples/flutter/README.md) passed 606 prices in the Dart VM and again in a compiled program. Widget tests checked zero cents, disposal and a failed load. The Linux x86-64 release app ran under Xvfb with keyboard and pointer input. Removing the library disabled the control. Verify screen reader support and other systems separately.

## Pass a first name to a greeting

The [offline identity example](examples/oidc-local/README.md) uses PyJWT and synthetic replies. Four host tests cover twelve cases and check the data passed to Blasto. Two greeting tests passed on native and WASI. The sample has no sign-in flow, account permissions or token storage.

## Call a native helper from Python, Java and C#

The [price callers](examples/managed/README.md) work on Linux x86-64 with Python 3.12, Java 21 and .NET 10. Each passed 606 price cases plus invalid input, recovery and error checks. The Python caller loads without Tk. The desktop package also passed all five tests under Xvfb, including keyboard input. These adapters cover the example signature. Other signatures and operating systems need separate checks.

## Check the Expo build dependency

The [Expo example](examples/expo/README.md) pins minimatch 11.0.31 for @expo/fingerprint to address two advisories on 10.2.6. The example's npm audit found zero issues after the change. Fingerprinting path filters, Android and iOS exports, and the web touch and keyboard checks passed. Revisit the override when Expo updates its supported range.

## Check the dependencies of the additional web starters

The [web starters](examples/web-more/README.md) pin indirect dependencies under five build tools. A clean install and npm audit for that folder reported zero known advisories after the update. Production builds and Chromium interaction tests passed for all four. These pins include major version changes. Recheck the overrides with each parent update.

## Restore the disabled slider after a failed reload

The [shared browser test](examples/frameworks/compat/seating.mjs) covers eight starters, three engines and two input modes. Each group passed 24 scenarios. In Firefox, Astro could restore the previous enabled slider after a failed Wasm request. Setting `autocomplete="off"` keeps the slider disabled until the module loads.

The checks include an interrupted request, an HTTP 404 and a successful reload. Touch is simulated. Test Safari and real devices separately.

## Run the same rule in four more frameworks

The [Angular, Astro, SolidJS and Nuxt starters](examples/web-more/README.md) build the same seating rule. Chromium checks on the production builds passed for one, four, five and eight guests and for a missing Wasm file. Each development server also responded to input. These are browser examples. Rebuild after a rule change. Verify other engines and device layouts separately.

## Start a calculation in a native worker

A native CLI helper can start one calculation with `Task.spawn`, continue its own work and wait with `Task.join`. Leaving the block waits for any remaining workers. [Worker tests](tests/parallel_map.rs) check result ownership, launch and loop limits, early returns, failed calculations and target restrictions.

This preview needs a synchronous scalar calculation. Tasks cannot be cancelled, nested or detached. Host imports and web targets remain outside this preview.

## Catch an async React calculation

The [React component factory](tools/react/README.md#connect-one-module) expects an answer on each render. TypeScript checks that a calculation returns a synchronous value. The JavaScript bridge shows the calculation error fallback for promises and objects with callable `then`. A later render can recover.

[Chromium checks](tools/react/test.mjs) exercise resolved and rejected promises, a rejection from another window, a custom thenable and a new prop. The bridge leaves asynchronous work to the host.

## Send a smaller calculation to the browser

For the [tour example](tools/browser-size/README.md) the full release Wasm was 126,698 bytes. Selecting the price function alone gave 77,165 bytes. Removing name and producer metadata reduced this to 62,000 bytes, or 25,912 bytes with gzip. These measurements depend on the toolchain. Checks cover all 256 guest counts, the loader signature, unused imports and a size limit. Keep the full build for debugging.

## Render the seating rule in a Next.js Server Component

The [server example](examples/frameworks/README.md#calculate-the-rows-on-the-server) calculates the rows on each request with the Blasto Node.js loader. Keep the private package on the server. Use the existing static starter when the calculation belongs in the browser.

[Production tests](examples/frameworks/next-server/test.mjs) cover concurrent requests, invalid counts, HTML and React Server Component responses, server file tracing and browser asset separation. The form also worked in Chromium with JavaScript disabled. This preview uses the Node.js runtime and webpack.

## Retry an order after a worker stops

The [bakery](examples/jobs/README.md) uses Blasto and a private Redis process on a Unix socket. Ten tests passed on native and WASI. Five integration tests covered six competing workers, stale claims, delayed retries, dead letters and recovery after abrupt restarts on Redis 6.2.14. The stored packing plan is the only durable effect. External effects need their own duplicate checks.

## Reserve a workshop table once

The [workshop](examples/booking/README.md) uses generated types, two SQLite workers and bound query parameters. Native and WASI checks passed seven cases each. Six Node tests cover migration rollback, a locked writer, queue limits and competing servers. Chromium confirmed one booking and one conflict in two tabs. SQLite and the typed builder live in the Node host. Other databases need their own tests.

## Check stock and save a receipt

The [stationery shop](examples/local-shop/README.md) uses Blasto pricing and an atomic SQLite checkout. Nine tests passed on native and WASI. Six host and Chromium tests checked duplicate requests, stock races, rollback, restart and a lost confirmation. Receipts are local to the computer. Use synthetic orders only.

## Share notes between two tabs

[Studio notes](examples/chat/README.md) uses Blasto to check short notes, a local WebSocket to accept them and an event stream to replay them. Five rule tests passed on native and WASI. Six host tests check limits, origin, replay and storage failures. Two Chromium tabs resumed after a restart with the draft intact. This demo has no account checks. Optional storage keeps up to 20 notes in plain text on one computer.

## Print a pickup time and total

The [pickup libraries](examples/calendar-money/README.md) cover Gregorian dates, whole minutes, signed hundredths and USD, EUR and GBP. Both targets passed 64 tests with matching call counts. The release builds agreed with 16 independent Python calculations and six invalid cases each. Time zones and currency conversion remain outside the example.

## Check streamed text as it arrives

The [tea card](tools/async-js/README.md) checks a simulated reply in Blasto. JavaScript handles promises, UTF-8 decoding, cancellation and display. Offline npm installation, strict TypeScript, Node.js and Chromium tests cover late results, failed callbacks, limits and recovery. No model or external service is involved.

## Prepare Android and iOS bridge checks

The [mobile test projects](examples/mobile/validation/README.md) reuse the existing AAR and XCFramework builder. Linux JUnit and XCTest each covered 606 prices plus invalid inputs. Five static archives passed architecture, header and symbol checks. Eight fixture tests covered packaging and project preparation. Linking and running on mobile targets remain unverified.

## Stop a request while prices arrive

The [price stream](tools/async-io/README.md) confirmed cancellation at the local server. The complete response totaled 375 cents and the interrupted response stopped at 125. Sixteen network checks and thirteen assertions on each target passed. Fetch owns the connection. Synchronous Wasm calls cannot be interrupted.

The [Linux reader](tools/async-io/README.md#cancel-a-native-price-request-on-linux) uses asyncio and the native price library. It used to skip async progress updates. It now waits for each update before processing the next row. In the [cashier demo](tools/async-io/README.md#wait-for-a-slow-display), a 225-cent order finishes while another waits at 400 cents. The first can resume and finish at 625 cents or stop without a total.

The [nine checks](tools/async-io/native/check.py) use private socket pairs. Callback failure, cancellation and an expired deadline closed the stream. The [reader rules](tools/async-io/native/quotes.blastospec) cover update order and independent orders. Checks also covered split prices, malformed input, missing termination, rounding and the 64-row limit. Callbacks must cooperate with cancellation. The event loop waits for each synchronous native call to return.

## Check the price library on a JVM

The [JNI example](examples/mobile/README.md) packages the host library and a Java class for Kotlin callers. Linux JVM tests exercise the same 606 prices, invalid arguments, status mapping and recovery. Swift also has a status adapter and host fixture.

Kotlin/JVM 2.2.21 with OpenJDK 21 and Swift 6.2 each passed all 606 prices on Linux x86-64. Android and iOS device checks remain open.

## Connect browser controls to a typed function

The [tour form](tools/browser-dom/README.md) reads fields and a media query. TypeScript compares each input with the loaded helper’s signature. Chromium checks plain text, invalid data, stale replies and removal of listeners. A disposed binding ignores late replies. The caller still owns cancellation and any worker.

## Track usage for two workspaces

The [SaaS dashboard](examples/saas-dashboard/README.md) serves four synthetic reports on loopback. Fourteen tests and six spec cases passed on native and WASI. The host validates requests and limits each workspace to eight reads per ten seconds. Chromium checked touch, keyboard, retries and late replies. The example has no live accounts, tenant isolation or billing.

## Remember a display preference in a Worker

The [temperature example](examples/middleware/README.md) keeps a unit preference in a seven-day cookie. The host adds headers to successful same-origin HTTPS replies. It does not identify users or manage sign-in.

The [local checks](examples/middleware/check.mjs) cover missing, duplicate and malformed cookies, cache controls and unchanged errors and preflights. Run them with browser sharing off and with one allowed origin.

## Reopen a saved worksheet in Tauri

The [Tauri host](examples/desktop-sheet/tauri/README.md) embeds five local files from the same worksheet as Electron. The window denies popups and restricts navigation to the local page. The host grants no native commands to the page.

Rust navigation tests and Chromium checks passed. The [Linux window check](examples/desktop-sheet/tauri/check-linux.py) ran offline on x86-64 with both debug and unsigned release builds. It uses WebKitGTK under Xvfb, a temporary profile and a private D-Bus session. It reads the worksheet through AT-SPI and checks the process ID again after restarting. Changing B1 to 9 raised the total from $324.50 to $368.00. Entering 8.999 in C2 disabled Save. Escape restored the valid price. Saving and reopening the app kept the new total. Windows and macOS remain unverified.

## Edit a flower worksheet in Electron

The [worksheet](examples/desktop-sheet/README.md) uses a sandboxed renderer and a fixed price formula. Five Blasto tests passed on native and WASI. Chromium and Electron on Linux checked keyboard edits, bad prices and saved data. The Electron tests also checked isolation and blocked file access. One sheet is kept locally without encryption. Other operating systems remain unverified.

## Package a Linux sale calculator

The [desktop example](examples/desktop/README.md) places a Python window beside a checked native pricing library. The [tests](examples/desktop/test.py) compare 606 prices, verify package and input checks and exercise focus, keyboard controls and recovery after a mistake. Run with `--gui` for the window checks.

The host still needs Python and Tk. The local folder has no installer or signing step. Other desktop platforms remain open. See the [mobile libraries](examples/mobile/README.md) for Android and iOS.

## Read a temperature sample over serial

The [sensor monitor](examples/iot-monitor/README.md) checked 1,999 integer readings on Linux x86-64. Eight inline tests and six spec examples passed on both native and WASI. A pseudo-terminal supplied split, combined and invalid readings. The reader restored terminal settings after interruption. ARM devices, microcontroller firmware and physical lights remain untested.

## Call an exported calculation from C

Source preview. Generate a header and a shared library for the host. The ABI passes integers by value, checks its version and input ranges and reports calculation failures with a status code. The application stays in a separate crate with unsafe code forbidden.

[Native tests](tests/native.rs) cover the C caller, checked arithmetic, loop budgets, repeated calls and unsupported signatures. The [sample](examples/native/README.md) includes the Swift adapter and an untested Kotlin/Native sketch. The [host checks](examples/mobile/README.md) cover Swift and Kotlin/JVM on Linux. Device validation remains open.

## Keep form input when a calculation changes

The [Vite plugin](tools/vite-plugin/README.md#edit-a-calculation-without-losing-form-input) updates previously imported functions after a successful development build. Recalculate a displayed result on the next event or after a Vite update. A changed adapter reloads the page. Production builds still call the generated functions directly.

The [Chromium test](tools/vite-plugin/hmr.test.mjs) checks changes to a local dependency and the entry, preserves input through a compile error and reloads for a change from u8 to u16. Run it with the Vite and TypeScript tests on Linux.

## Supply a calculation from JavaScript

A [browser helper](docs/language/cli.md#supply-a-javascript-callback) can call a synchronous JavaScript function supplied for one call. A fixed Wasm import carries two integers and returns one integer. The application still forbids unsafe code. The host guards against reentry and checks every result. A Web Worker message cannot carry a function.

[Browser checks](tests/browser_records.mjs) cover fresh and persistent instances, large unsigned values, multiple callbacks, invalid results, rejected promises from another JavaScript realm, exceptions, recovery and strict TypeScript. The [worker test](tools/browser-worker/test.mjs) checks the main thread in Chromium and the worker type boundary. General npm imports in Blasto source remain open.

## Ask for a lunch quote in React

The [quote example](examples/react-quote/README.md) calls the public menu API through a generated TypeScript client. The local server allows the exact origin of the page. The example uses fictional names and only calculates prices.

[Chromium checks](examples/react-quote/test.mjs) cover keyboard and touch input, the two totals, an omitted name, escaped text, cancellation, invalid input and recovery from a malformed response. A changed query limit makes the saved client fail its freshness check.

## Check TypeScript calls against a versioned HTTP service

The [menu example](tools/http-client/README.md) keeps the original price response on v1 and offers a named quote on v2. Generate a standalone TypeScript client for one version or every HTTP route. The generator uses the compiler's existing OpenAPI output. It leaves authentication, WebSockets and non-HTTP calls outside this preview.

The [integration test](tools/http-client/test.mjs) checks static types, request and response shapes, stale client detection, cancellation and live requests to a loopback Blasto server. Version selection filters paths. It cannot detect changes to the calculation itself.

## Limit native SQL replies while reading rows

Source preview. Native `blasto:sql` consumes one result row at a time and checks the encoded size as it writes JSON. A reply can use up to 1 MiB. Any excess discards the entire reply. Keep using SQL limits for large queries. Drivers can allocate an entire row and D1 still buffers query results.

[SQL tests](tests/sql_values.mjs) check the byte boundary, escaping, binary values, early termination and reuse of SQLite after a failed read. PostgreSQL and MySQL share the native code path. They need separate tests with running databases.

## Share a basket between browser code and a server

The compiler builds a bounded OpenAPI schema for nested records and lists. The [client test](tools/http-client/test.mjs) passes a bag of snacks between Wasm, a generated Fetch client and a native server using one pair of interfaces. TypeScript checks both directions.

[HTTP tests](tests/http-json.mjs) send missing fields, extra keys, duplicate names, bad counts and oversized lists to the server, CGI and Worker handlers. The compiler rejects recursive types, large schemas and wide integers. Export only data that can be public.

## Share a public HTTP response with a browser origin

Source preview. Add `--cors-origin https://app.example.org` to allow that origin to read public API responses. The default remains off. A successful preflight checks the method, path and requested headers before returning 204. It skips the handler. No credentials are allowed.

The [CORS tests](tests/http-cors.mjs) exercise generated Workers, CGI and native HTTP. WebSocket origin checks stay separate. This flag does not authenticate users or protect private data.

## Check a server session before reading attendance

The [local example](examples/sessions/README.md) asks the host to verify each request. A Blasto rule checks the class assignment before a read. The [test](examples/sessions/check.mjs) covers expired and revoked sessions, different classes, lookup failures and simultaneous callers.

The example uses an in-memory stand-in for the provider. Login, cookie issuance and revocation stay with the host. It changes no deployed access rules.

## Check JSON input before calling a route

Source preview. A POST, PUT or PATCH handler can read a final interface parameter from a JSON body. Query parameters retain their numeric bounds. A handler that sends a body can return a record in the named response field. OpenAPI describes required, optional and nullable fields.

The [shared cases](tests/http-json.mjs) exercise native HTTP, CGI and a local Worker. They check the byte limit, content type, duplicate and unknown keys, invalid text, missing fields and response shape. Plain interfaces support simple scalar fields and lists. Use a host access check for private data.

## Return a reusable calculation

Source preview. A synchronous helper without type parameters can return a typed arrow that remembers a fee or another owned value. Save it in a local constant to call it again, supply it to a helper or map it over a list. The compiler rejects an attempt to keep a borrowed input.

[Callback tests](tests/named_callbacks.rs) cover lifetimes and signatures. [Browser tests](tests/browser_records.mjs) check a wrapper that returns the calculated data and reject returning a function to JavaScript.

## Install the same calculation in Node and a browser

Source preview. Add `--npm-package @shop/prices` to a browser build to create a private local package with the selected functions and their declarations. Node reads the bundled program on disk. Vite discovers the same Wasm file through the browser loader.

The [package test](tools/vite-plugin/standalone.mjs) packs the output, removes the original and installs the archive offline. It checks both loaders and a TypeScript consumer. Blasto source cannot import arbitrary npm code.

## Wait for two calculations or cancel a saved call

Source preview. Awaiting a pair runs two deferred calculations cooperatively on the calling thread. Each receives one poll per turn until it finishes. Their results stay in input order. Cancelling a saved call releases its borrowed inputs before the body runs.

[Runtime tests](tests/cooperative_promises.rs) check polling order and cleanup after failure. Syntax and CLI cases cover single use, matching result types and the shared loop budget. Blocking operations still block both calculations. Cancellation is available before work begins.

## Declare HTTP methods on a shared path

Source preview. Each public operation has an explicit method and path. A route list containing only GET fails if another method appears on the same path. POST, PUT, PATCH, DELETE, HEAD and OPTIONS share the existing numeric query checks and reject request bodies. Access checks remain the host's responsibility.

The [shared request cases](tests/http-methods.mjs) cover native, CGI and Worker dispatch, invalid input, method lists and empty HEAD responses. The browser flag `--public-get` and live trials still require an ordinary GET handler.

## Defer a calculation until await

Source preview. An async function can save a calculation and await it once. Arguments are evaluated when the call is made. The body starts when awaited. All work runs on the calling thread. This change leaves file, network and database operations synchronous.

[CLI tests](tests/cli.rs) and [syntax fixtures](verification/syntax/v2.json) check deferred evaluation, arithmetic failures, loop limits, entry points and invalid uses of promises on native and WASI.

## Choose one record type

Source preview. A record union keeps the selected case even when two records have identical fields. Declare a union with `type`, wrap the record with its named constructor and match on that name. The JSON reader checks the case and the corresponding record.

[Type tests](tests/phase0_types.rs) and [syntax fixtures](verification/syntax/v2.json) check distinct tags, exhaustive matches, imports and invalid declarations. The first version takes concrete record types. Browser callers can exchange these values as checked JSON strings.

## Explain a failed JSON read

Source preview. A guarded JSON read can bind `JSON.Error` in the failure branch. Apps can distinguish invalid data from a size limit and point to the affected field. Only declared field names and zero-based positions appear in the path. Plain guards and the earlier boolean binding keep their behavior.

Checks cover nested lists and records, limits, malformed values and unrecognized names. General error propagation outside JSON reads remains open.

## Preserve an explicit null in a record

Source preview. A booking can have a required seat field while its value is still unknown. Use `seat: u32 | null` and read it with a fallback or a guard. The JSON reader tracks key presence separately so a null still counts as a supplied value. JavaScript and TypeScript callers use the same rule.

[Record tests](tests/nested_types.rs) and [browser tests](tests/browser_records.mjs) cover missing keys, explicit null, concrete values and incompatible declarations. Nullable fields cannot also be optional. General unions and standalone nullable expressions remain open.

## Pass a calculation to another helper

Source preview. Give a helper a callback with a stated input and result type. Call it, forward it to another helper or pass it to a list method. The callback is borrowed for the call. Browser builds can expose a wrapper that supplies its own callback. Command-line and route inputs remain data.

[Syntax fixtures](verification/syntax/v2.json) cover named functions, typed arrows, argument and result mismatches, capture safety and privacy. [Browser tests](tests/browser_records.mjs) call a wrapper with different fees and reject direct callback inputs. Returning closures remains open.

## Put child folders in a list

Source preview. A plain interface can declare a child list of its own type. Empty lists terminate a branch. Each new parent checks the depth of its child lists. The JSON decoder checks the number of recursive records on the path before descending, and the browser checks before passing data to Wasm. Each recursive interface gets 16 levels including the root. A round-trip test keeps a full-depth folder intact inside a separate branch type.

The [folder example](docs/language/types.md#put-folders-inside-folders) runs on native and WASI. [Nested tests](tests/nested_types.rs) cover built and decoded trees, optional child lists and siblings. [Browser tests](tests/browser_records.mjs) reject excessive depth and cyclic inputs and reuse the API afterward. Indirect and generic cycles and recursive enums remain open.

## Keep a calculation local

Source preview. A typed local arrow can capture a fee, adjust one price and then adjust every price in a list. The compiler resolves local names before file helpers and keeps their scopes separate. A capture is read-only through the last use of the arrow. Function parameters in user-defined helpers and returning an arrow remain open.

[Syntax fixtures](verification/syntax/v2.json) check calls, callback results and rejected inputs. [Browser tests](tests/browser_records.mjs) vary the fee, trigger overflow and try again. [Parallel map tests](tests/parallel_map.rs) check native callback execution.

## Allow a missing record field

Source preview. A guest can omit a name. An optional field requires a fallback or an explicit presence check when read. JSON skips absent fields. Explicit null remains invalid. Browser builds include the optional keys in the signature and mark the fields in the generated TypeScript interface.

[Syntax fixtures](verification/syntax/v2.json), [nested types](tests/nested_types.rs) and [browser tests](tests/browser_records.mjs) cover omissions, supplied values, malformed objects and incompatible signatures. Nullable values remain open.

## Lower the loop allowance for a deployment

A source build can set `--loop-limit` for a run, test, build or local server. The compiler accepts 1 through 1000000. It emits a single allowance shared by the entry point and all its helpers. Existing builds keep the million-iteration default. Isolated builds and live hotfixes reject the flag because those paths rebuild separately.

The [CLI tests](tests/cli.rs) check argument errors, imported helpers, test resets and CGI responses. [Parallel tests](tests/parallel_map.rs) cover the shared counter. [Browser tests](tests/browser.mjs) check WASI tests and repeated calls with both instance modes. Host time and memory limits remain separate.

## Reuse one browser instance for frequent calls

Source preview. `--persistent` adds a separate mode to the browser signature. Each loaded API keeps one WASI reactor. The loader replaces arguments on every call, resets output and discards the instance on a trap. The guest resets its loop allowance. Memory can stay at its largest size until the API is released. Fresh instances remain the default.

The generated guest keeps `forbid(unsafe_code)`. A separate fixed [bridge](src/browser/reactor.rs.template) names one linker symbol with `unsafe(no_mangle)` to export the entry point. No user code is interpolated into that bridge. The guest cannot supply foreign symbols in browser builds.

[Browser tests](tests/browser.mjs) count actual instances and check overflow recovery, separate loads, loop and output limits, mismatched bundles and changing Unicode output. [Record tests](tests/browser_records.mjs) switch between several helpers in one instance. Longer sessions and cross-browser memory measurements remain open.

## Import a calculation in Vite

The [Vite 7 plugin](tools/vite-plugin/) builds selected helpers from trusted local files. It passes an explicit Wasm asset URL to the browser loader. A client import can use the same method in development and in a production build under a custom base path. Server rendering remains open. In a source build, set `declarations: true` to write TypeScript declarations for the named imports next to each entry. The plugin refuses to replace handwritten or edited files.

The plugin tests exercise a price change from $12 to $18 on a running dev server, the production bundle and rejected file and function selections. The plugin is private and has no published package.

## Check browser calls in TypeScript

In a strict TypeScript project, importing the generated JavaScript produced TS7016. Browser builds now include `blasto.d.mts`. It describes only the selected methods and keeps argument names private. TypeScript checks the call and the adapter still checks numeric ranges at runtime.

The default loader now uses a literal URL for the sibling Wasm file. A production Vite 7 test under `/store/` failed on 0.8.0 because the build omitted the asset. With the source build the test found the hashed Wasm file and the correct price. The [browser test](tests/browser.mjs) checks the declaration files and runs strict TypeScript cases when supplied a path to tsc. [The language spec](spec/language.blastospec) records the new artifact in revision 88. No package or site was published.

## Describe the Blasto products as free

The README, goals and plan said Blasto Vibe is available by invitation. Every Blasto product is now free, needs no invitation and runs on the owner's own computers or cloud account. The [Blasto Node note](docs/blasto-node.md) and the agent guides say the same. Only text changed. The compiler, its license and the self-hosting guide stay as they are. No website or package was published.

## Put several functions in one browser module

Source preview. A browser build exposed one helper, so a page with three calculations loaded three WebAssembly files. `--function` can now be repeated up to 64 times in `blasto build --emit=browser`. JavaScript gets one method per name. Browser functions can also take and return `float`.

- A build with one function writes the same signature and takes the same arguments as before.
- With several functions, the signature lists all of them and the first program argument picks one. A module and a JavaScript file from different builds still refuse to load together.
- Exports that are not named, private helpers and tests stay out of the file.
- Each call still starts a fresh WebAssembly instance. In a local Node.js check, a call took about 0.14 ms and a two-function module with a float was 135 KB, or 58 KB compressed. Use it for shared rules, not for code that runs thousands of times per frame.

`tests/browser.mjs` covers both functions, extreme floats, rejected values, mixed builds and rejected names. [language.blastospec](spec/language.blastospec) revision 87 records the rule for owner review. No website or package was published.

## Run a browser calculation in a Web Worker

[The optional worker adapter](tools/browser-worker/) loads a reviewed program once, returns promises for its methods and stops pending calls on timeout, crash or disposal. Each call still runs in a fresh Wasm instance. The dedicated worker is a browser feature, separate from the Cloudflare Workers adapter.

Chromium and strict TypeScript checks cover concurrent calls, 64-bit integers, invalid inputs, recovery, missing files, unreadable replies and cleanup. No package was published.

## Compile JSX and TSX with a Blasto import

The [React preset](tools/react/README.md#build-jsx-and-tsx-with-vite) checks components against the generated declarations before a production build writes assets. [Tests](tools/react/vite.test.mjs) cover JSX props, a changed function signature, missing Wasm, recovery, text escaping and deployment below a subdirectory. The component source remains JSX or TSX in a React client app. Blasto compiles the calculation to Wasm.

## Check one seating rule in four web frameworks

[React, Vue, Svelte and Next.js](examples/frameworks/) use the ticket desk's Blasto helper in a browser. Each framework owns the slider. A shared loader resolves the Wasm URL on the page origin, including the root-relative URL emitted by Next.js. The Next.js example is a static export with a client component.

The Chromium tests open each production build, check the guest count at both ends and at the four-to-five boundary, and confirm the calculator disables its input when the Wasm download fails. No application or package was published.

## Keep MySQL connections on a Node.js server

Source preview. The compiled host opened and closed a MySQL connection for every call. On a server that connects by address, each call paid for a new encrypted connection and a sign-in. The host now keeps up to ten connections for each address.

- Between two calls it resets the connection, goes back to the database in the address and asks for the same character set again. MySQL drops open work, locks, temporary tables and settings. A connection is closed instead if the call left rows unread or broke off, or if the address names no database.
- A connection that waited more than a second must answer a ping first. After a statement is sent, a failure is an error and nothing is repeated.
- A connection that opens after the 30-second limit is closed at once. Before, it could still run the statement after the caller had an error.
- Workers still open one connection for each call. Cloudflare does not allow a connection to be used by another request, and Hyperdrive keeps the real ones.
- `node.mjs` connections have `ref` and `unref`, so a waiting one does not keep a program from ending.

`tests/mysql_worker.mjs` checks this on a real server: what a call can leave behind, twelve calls at once, closed and killed connections, and a program that ends by itself.

## Pass a shopping list into Wasm

A [browser helper](docs/language/cli.md#pass-a-shopping-list-from-javascript) can take or return a record or list directly in the source preview. The generated adapter handles JSON and checks each field. Blasto decodes the same input again. Only reachable record shapes appear in the declaration file and signature. A different field type invalidates a stale adapter.

The [browser tests](tests/browser_records.mjs) cover nested values, returning a filtered list, copies, wrong shapes, sizes, Unicode and TypeScript errors. Nested 64-bit integers are rejected to avoid losing precision in JSON. The top-level BigInt path is unchanged. No website or package was published.

## Return lists from helpers

A helper can now return a list directly in the source preview. The caller owns the result. List arguments remain borrowed, and the existing item and text limits apply. Native and WASI checks include a filter that returns two prices, followed by a caller edit that leaves the source list unchanged. Tests cover early returns, typed empty lists, generic helpers and invalid result types. This does not change the HTTP route contract. Revision 89 of the language spec includes the new result type.

On Rust 1.93.1, the deep match test overflowed the default debug test thread stack. It now runs with the same 16 MiB stack as the compiler and still requires the original nesting diagnostic. The compiler stack size and nesting limit are unchanged.

## Send a file of any size to S3

Source preview. `link("PUT", bucket, key)` in `blasto:s3` returns a signed address that another program can use for that one file until it expires. A file passes through a Blasto program as text, so it could hold at most 16 MiB, or 4 MiB in a Worker. With a link, the file never enters the program. Blasto Pulse, Command Center and Blasto Core need this for large files.

- A link works for one method, one file and 1 to 604,800 seconds. Anyone who has it can use it until then, so the guide says to keep it out of logs.
- Making a link sends nothing and never reveals the secret key.
- Nothing changed for the other functions.

`tests/signed_worker.mjs` checks each signature separately, sends and reads a file larger than 16 MiB with a native program and a Worker, and confirms that a changed or expired link fails. No real S3 account was used. [language.blastospec](spec/language.blastospec) revision 86 adds the rule for owner review. No website or package was published.

## Catch a request field that older apps still send

Source preview. `node spec/contracts.mjs check SPEC --against BASE` compares a changed service with its approved version. It said a change was safe when a route dropped a request field or changed its type. An app that was not updated still sends the old field, so both are now breaking changes. Renaming a field counts as removing one and adding another.

- `removed-request-field` names the route and the field. `retyped-request-field` also gives the old and new type.
- Requests and responses now follow the same rules for removed and retyped fields.
- `blasto spec check` reads one service file and does not compare two, so it did not change.

`spec/contracts.test.mjs` covers both kinds, a renamed field and an endpoint that drops all its request fields. Nothing was published.

## Send a larger file from the disk

Source preview. `readBase64` and `writeBase64` in `blasto:fs` read and save a file of up to 16 MiB as base64 text. Every module that sends a file accepts 16 MiB, but a native program could read only 1 MiB from its disk. Blasto Node needs this to keep large checkpoints in S3.

- Text that is not exact base64 fails and leaves the old file alone.
- The functions that return bytes keep their limit of 1 MiB.

Tests save and read a file of exactly 16 MiB and refuse one more byte. [language.blastospec](spec/language.blastospec) revision 85 adds the two functions for owner review. No website or package was published.

## Keep building when a download server is down

The Linux build downloads Kafka, MongoDB and Redis to test against real servers. On 29 December 2026 `archive.apache.org` reset every connection, so each build stopped at Kafka after about 25 minutes.

- Kafka now comes from the main Apache server first, and from the archive if that fails.
- All three downloads also try again after a dropped connection.
- Each file must still match its checksum, and every test still runs.

## Keep a key out of a request body

Source preview. Some services want a key as a field in the body. `bodyEnv: { license_key: "CAFE_KEY" }` names the field and the variable, and the program never holds the key. Command Center needs this to check its license.

- It works with a JSON object and with a form. The rest of the body stays as the program wrote it.
- Nothing is sent if the body already has that field, is of another kind, or the call may follow redirects.
- The service modules that send keys this way already used the same code. They now follow the same three rules.

Tests cover a native program and a Worker. [language.blastospec](spec/language.blastospec) revision 84 updates the redirect and secret rules for owner review. No website or package was published.

## Encrypt mail to a server without a password

Source preview. `send(mail, { relay: true, startTls: true })` switches an `smtp://` connection to encryption before it sends anything. Command Center supports a mail server that needs no password but does need encryption, and `relay` alone sent such mail unencrypted.

- If the server offers no encryption or its certificate cannot be trusted, nothing is sent. That also holds for a server on the same computer.
- Without `startTls`, nothing changed.

`tests/smtp_worker.mjs` checks a native program, a Worker and Node.js. [language.blastospec](spec/language.blastospec) revision 83 updates the mail rule for owner review. No website or package was published.

## Save files on a private S3 server

Source preview. `allowHttp: true` in `blasto:s3` accepts a plain `http` address, such as `http://storage:9000` for a MinIO server on a private network. Blasto Pulse and Command Center support such servers today, and `blasto:s3` refused every `http` address that was not on the same computer.

- Without `allowHttp`, nothing changed. The other modules take no such option.
- A signed request never holds the secret key, but the files travel unencrypted. The guide says to keep `https` for everything that leaves the private network.

`tests/signed_worker.mjs` saves and reads a file this way as a native program and as a Worker. [language.blastospec](spec/language.blastospec) revision 82 adds the rule for owner review. No website or package was published.

## Send mail through a private server

Source preview. `send(mail, { relay: true })` sends through a mail server that trusts its own network and asks for no password. Blasto Pulse supports such servers today, and `blasto:smtp` always wanted a user name and password.

- A relay never reads or sends a user name or password. A call that also names one fails.
- With `smtp://` nothing is encrypted, even if the server offers it, because private servers often have a certificate that nobody can check. `smtps://` still checks the certificate.
- Without `relay`, nothing changed. A server away from the computer still needs encryption.

`tests/smtp_worker.mjs` compares the mail from a native program, a Worker and Node.js. [language.blastospec](spec/language.blastospec) revision 81 updates the mail rule for owner review. No website or package was published.

## Stop a long reply early

Source preview. `maxBytes` in `blasto:http` sets the most bytes a reply may have. Blasto Pulse reads public pages from other sites and stops each one at 256 KiB, which the fixed limit of 1 MiB could not do. The option can only lower a limit. A longer reply fails with a reason and is not downloaded further. Open replies refuse the option, because they are read in parts.

`tests/stdlib_mock_server.rs` checks native programs and `tests/stdlib_worker.mjs` checks Workers. [language.blastospec](spec/language.blastospec) revision 80 adds one rule for owner review. No website or package was published.

## Room for larger programs

Source preview. One program can now write 4,096 list items instead of 1,024. The count covers every imported file, and Blasto Pulse reached it with 26 files of rules. The limit still bounds what one source can make the compiler build. A single list still holds 64 items.

[language.blastospec](spec/language.blastospec) revision 79 updates one rule for owner review. No website or package was published.

## Check an Ed25519 signature

Source preview. `verifyEd25519(text, signature, publicKey)` in `blasto:crypto` answers `true` or `false`. Blasto could already check these signatures inside a sign-in token, but not on their own. Blasto Pulse needs it for its signed license.

- The public key is an ordinary input, since it is not a secret. It can be the bare 32 bytes or the usual SPKI wrapper.
- A signature or key of the wrong size is a failure with a reason, not `false`.
- Native programs use `ring` and Workers use Web Crypto, both already in use here.

`tests/stdlib_crypto.mjs` compares both with signatures from Node.js in hex, base64 and base64url, and tries changed text, another key and wrong sizes.

[language.blastospec](spec/language.blastospec) revision 78 updates the crypto rule for owner review. No website or package was published.

## Connect from your own Node.js server

Source preview. A program built with `--emit=worker-module` could make web requests from Node.js but could not open MySQL, SMTP and other lasting connections, because those came only from Cloudflare.

- `node.mjs` offers the same `connect` as `cloudflare:sockets`. An app passes it to `useConnect` once, so a Worker never loads Node.js code.
- `blasto:mysql` can now use an address without Hyperdrive. It asks for encryption before it sends the user name.
- The default checks the certificate. This is stricter than a native program, which follows the driver and can fall back to an unencrypted connection. That difference is worth settling later.
- Each call opens its own connection. A busy server may need a pool later.

`tests/mysql_worker.mjs` runs its cases through Node.js over an encrypted connection to a real MySQL server, and `tests/smtp_worker.mjs` compares the mail from all three. A trusted MySQL certificate, a wrong name and an unknown signer were checked by hand. Redis, MongoDB, RabbitMQ, Kafka, Memcached and IMAP use the same `connect` but were not run from Node.js.

[language.blastospec](spec/language.blastospec) revision 77 adds one rule for owner review. No website or package was published.

## Ask another Worker directly

Source preview. Calls in `blasto:http` take `serviceBinding`, the name of a Cloudflare service binding. Workers in one account cannot always reach each other at their public addresses, so apps such as Blasto Pulse need the binding to check a license.

- The name is fixed text in the source, like the names of secrets.
- A missing binding is a failure. The call never falls back to the public address, because a wrong setup should show itself.
- A redirect to another site leaves the binding for good. Keys stay behind too, as before.
- A native program refuses the option before it sends anything.

`tests/worker_calls.mjs` covers the request, a missing binding and both kinds of redirect.

[language.blastospec](spec/language.blastospec) revision 76 adds one rule for owner review. No website or package was published.

## Let visitors in over a WebSocket

Source preview. `@WEBSOCKET("/path")` above a `void` function keeps a connection open for each visitor of a native server or Worker. The first input stands for the visitor, so the functions of `blasto:websocket` work unchanged.

- The path is public and has no sign-in. `--expect-get`, `routes.json` and `doctor` list it. OpenAPI cannot describe it and says that it is left out.
- A request with an `Origin` header must come from the same host. Otherwise any website could use a guest's browser to connect.
- A native server gives each visitor a thread and allows 64. It pings every 20 seconds, so someone who vanished does not keep a place.
- A Worker with such a path uses the runner that pauses the program, as in `--emit=worker-module`. Other Workers are unchanged.
- Visitors cannot reach each other yet. That needs shared state, such as Redis or a Durable Object.

The runner for older runtimes lost what a program printed just before it failed. It now passes that text on.

`tests/websocket_server.mjs` checks a native server and Cloudflare's local runtime, with and without pausing.

[language.blastospec](spec/language.blastospec) revision 75 changes two rules for owner review. No website or package was published.
## Make WebSocket messages smaller

Source preview. `connect` now takes `compress`, which offers the usual compression of WebSockets, `permessage-deflate`.

- It is off by default. The size of a compressed message can give a secret away when strangers can add text to the same connection.
- Cloudflare does the work in a Worker once the program asks for it. A native program does it with `flate2`, because `tokio-tungstenite` cannot.
- A message that opens to more than 16 MiB is refused before it fills the memory.
- Messages under 64 bytes go out as they are, because they would only grow.

`tests/websocket.mjs` checks the text and the bytes on the line with a server of its own, and with the `ws` server when Wrangler is there.

[language.blastospec](spec/language.blastospec) revision 74 changes the rule for owner review. No website or package was published.
## Open a WebSocket again after a break

Source preview. A WebSocket that broke off stayed closed, so a program that runs all day had to notice that and connect again itself. `connect` now takes `reconnect` and `startWith`.

- `startWith` goes out first on every connection, because most services forget what a visitor asked for.
- One call opens the connection at most once. A service that turns everyone away cannot keep a program busy, and the program hears the reason.
- `nextFull` reports the break. `next` returns only text, so it goes on without a word.
- A normal goodbye is still the end.

`tests/websocket.mjs` breaks connections off, restarts a server on the same port and compares a native program, a Worker and Cloudflare's local runtime.

[language.blastospec](spec/language.blastospec) revision 73 changes the rule for owner review. No website or package was published.
## Share a Kafka group between programs

Source preview. `consume` with a group works for one program at a time. `joinGroup` now makes a program one of several that share the topics of a group. `next` and `nextFull` read its part, `done` saves the place and `close` hands the part to the others.

- It uses Kafka's usual way to share, with the `range` rule, so Java programs can be in the same group.
- Kafka knows a member by a name and not by its connection. Nothing stays connected between two calls, and a Worker can take part too.
- `done` is a step of its own. A program that stops halfway never loses a message, but it can see one twice.
- Two readers of one group in the same program would wait for each other, so the second one gets a reason.
- A web handler leaves its groups at the end of the visit. A program with its own `main` should call `close`.

In `tests/kafka.mjs` a native program, a Worker and Kafka's own Java reader share one group while messages arrive, and every message is read. The test also covers a program that never says `done` and one that works for too long.

[language.blastospec](spec/language.blastospec) revision 72 changes the rule for owner review. No website or package was published.
## Sign in to Amazon's Kafka with an AWS key

Source preview. `blasto:kafka` could not sign in to Amazon MSK with an AWS key. With `awsRegionEnv` it now can, from native programs and Workers. It signs an address with the key and sends that as the access token, in the form that Amazon's own signing package makes. The secret key is never sent.

- Every connection gets a fresh signature, so nothing has to be renewed.
- The key comes only from the usual AWS variables. Finding the role of an AWS server would need Amazon's larger package.
- `awsRegionEnv` together with a named password or token stops with a reason.

In `tests/kafka.mjs` a small door in front of two real Kafka servers checks the signature and then lets everything through. No AWS account was used.

[language.blastospec](spec/language.blastospec) revision 71 changes the rule for owner review. No website or package was published.
## Sign in to MongoDB in more ways and read from a copy

Source preview. A Worker could sign in to MongoDB only with a user name and password and always asked the main server. It now also signs in with an AWS account or through LDAP, and it follows `readPreference` and `readPreferenceTags` in the address.

- Native programs get the AWS sign-in of MongoDB's own driver. It adds the AWS packages to the first build of a program that uses `blasto:mongodb`.
- A certificate works only in native programs, since a Cloudflare socket cannot show one. A Worker says so.
- A native transaction failed when the address sent reads to a copy. It now runs on the main server.
- `maxStalenessSeconds` keeps the reads of a Worker on the main server, which is never behind.

`tests/mongodb.mjs` adds a second real server and asks which one answered. `tests/mongodb_sign_in.mjs` signs in to a real server with a certificate. The free MongoDB server has no AWS or LDAP sign-in, so a local stand-in checks those, including the signature. No Atlas account was used.

[language.blastospec](spec/language.blastospec) revision 70 changes the rule for owner review. No website or package was published.

## Save and read any file with the storage functions

Source preview. `s3Put`, `blobPut`, `storagePut`, `putFile`, `spacesPut`, `r2Put`, `kvPut` and the `upload` functions could save only text. Now they take the `Content-Type` with `;base64` that `put` in `blasto:s3` already knew, and most of them keep other headers too. Twelve new functions whose names end in `Bytes` read any file of up to 16 MiB as base64.

- One way of writing a file for every service was chosen over a second function for each save. Without headers nothing changes.
- `put` in `blasto:r2` through a binding dropped headers such as `x-amz-meta-page`. It now keeps them as custom metadata, honours `If-None-Match`, `Content-MD5` and the storage class, and names a header that a binding cannot use.
- Text replies stay at 1 MiB. That limit protects a program that reads text into memory. Files have the larger limit.
- A native `blasto:cloudflare` program accepts `R2_ENDPOINT_URL` and `CLOUDFLARE_API_URL`, as `blasto:r2` and `request` do. The test needs them.

`tests/storage_files.mjs` saves and reads through every one of these functions, native and in a Worker, with a local stand-in for each service that checks the signatures of S3. The options of the R2 binding were also tried once by hand on the R2 of Cloudflare's local runtime. No real cloud account was used.

[language.blastospec](spec/language.blastospec) revision 69 changes the rule for owner review. No website or package was published.

## Save files in MongoDB and follow its changes

Source preview. `blasto:mongodb` gains `uploadFile`, `downloadFile` and `deleteFile` for files, and `watch`, `next` and `close` for change streams. They work in native programs and Workers.

- Files use GridFS, the form of every MongoDB driver, with parts of 255 KiB and the usual indexes. A failed upload removes its parts. A download checks that no part is missing. A file can hold 16 MiB, since it travels in parts.
- A watch continues after a lost connection or a change of the main server without losing a change. `resumeAfter` continues an earlier run.
- A native program that ends right after `close` leaves its place on the server open. The server removes it after some minutes.

`tests/mongodb.mjs` uses a real MongoDB server. Each side reads the files of the other, and the server steps down during a watch. MongoDB's Python driver read a file from Blasto and Blasto read one from it. That comparison was run once by hand.

[language.blastospec](spec/language.blastospec) revision 68 changes the rule for owner review. No website or package was published.
## Follow a Redis Cluster, use sharded channels and reconnect

Source preview. `blasto:redis` talked to one server and stopped with a code when a cluster sent it elsewhere. It now follows the cluster in native programs and Workers, for single commands, transactions and subscriptions.

- A server that does not hold a key runs nothing and names the right one, so asking there is safe. Blasto remembers the slot and, for a command whose first value is the key, goes straight there next time. If that server is gone, it starts again at the address. No command is sent twice after a server accepted it.
- `REDIS_URL` can hold several addresses with commas between them.
- `sharded` listens with `SSUBSCRIBE`. `reconnect` subscribes again after a break and follows a sharded channel to another server. Messages in between are lost, so it is off unless a program asks for it.
- A native connection now notices a server that went away without a word.

`tests/redis_cluster.mjs` starts a cluster of three real servers. It moves a key and a channel between them, breaks connections and stops a server. No hosted cluster was used.

[language.blastospec](spec/language.blastospec) revision 67 changes the rule for owner review. No website or package was published.
## Send any everyday command to an older Memcached sign-in

Source preview. An address with a user name uses the older binary form of Memcached, and there `command` always failed. It now sends the 18 everyday commands in that form. The reply is the same JSON as in the text form, so a program does not need to know which one its server uses. The newer commands that start with `m` do not exist in the binary form, except `mn`. They still return a reason that names `?protocol=ascii`.

`tests/memcached.mjs` runs the same list of commands against both forms, from a native program and a Worker. The binary form now also runs against a real Memcached with a saved password when `saslpasswd2` is installed. Before this, only a stand-in spoke it.

[language.blastospec](spec/language.blastospec) revision 66 changes the rule for owner review. No website or package was published.
## Call all of Google Drive with your Google sign-in

Source preview. In `blasto:gdrive`, `request`, `requestBytes` and `requestFull` needed a token in a variable. A native program now uses the Google sign-in of the computer when `GOOGLE_DRIVE_ACCESS_TOKEN` is not set, as `download` and `upload` already did. A named `tokenEnv` or a connected account still comes first and never falls back to another account.

`tests/stdlib_sdk_mock.rs` signs in with a made-up service account and reads the header on a local server. No Google account was used. A Worker still needs a token or a connected account.

[language.blastospec](spec/language.blastospec) revision 65 changes the rule for owner review. No website or package was published.
## Send Kafka messages as snappy, lz4 or zstd

Source preview. `blasto:kafka` read all four forms of Kafka but sent only gzip. `compressAs` now picks `gzip`, `snappy`, `lz4` or `zstd` for `produce` and `produceMany`. `compress: true` still means gzip.

- The four forms share one search for repeated text. Snappy uses the blocks of Java programs. Zstd keeps its text plain and uses the usual tables, so it is quick to write and less small than the official program makes it.
- In `tests/kafka.mjs`, Kafka's own tool opens messages of each form from a native program and a Worker. Topics that store gzip make the server open them too.
- Not included: a choice of levels.

[language.blastospec](spec/language.blastospec) revision 64 changes the rule for owner review. No website or package was published.
## Show Kafka and RabbitMQ a client certificate

Source preview. Some servers know a program by its own certificate. `blasto:kafka` and `blasto:rabbitmq` could not show one. `KAFKA_CERTIFICATE` and `RABBITMQ_CERTIFICATE` now name it, as a path or as text, with the key in a second variable.

- Without a name in the address, RabbitMQ signs in with the certificate itself, through `EXTERNAL`.
- A Worker returns a reason. In a test with Cloudflare's own runtime, `node:tls` took a certificate and left it out without an error, so the server saw none.
- `tests/kafka.mjs` and `tests/rabbitmq.mjs` use real servers. They try a known, an unknown and a missing certificate, a wrong key and files of the wrong kind.
- Not tested: a hosted service. Not included: keys with a password, and certificates for the management API of RabbitMQ.

[language.blastospec](spec/language.blastospec) revision 63 changes both rules for owner review. No website or package was published.

## Call Dropbox as the app

Source preview. Dropbox has calls that take the key and the secret of an app, not the token of a person. [`blasto:dropbox`](docs/language/dropbox.md#reach-the-rest-of-dropbox) could not send them. `appKeyEnv` and `appSecretEnv` now choose this sign-in for `request`, `requestBytes` and `requestFull`.

- `/2/check/app` and the old token exchange take nothing else, so they use it by themselves. The list comes from the official Dropbox package that Blasto already uses.
- `tests/stdlib_sdk_mock.rs` and `tests/stdlib_office_worker.mjs` compare the sign-in header from a native program and a Worker. A real app was not tested.

[language.blastospec](spec/language.blastospec) revision 62 changes the rule for owner review. No website or package was published.

## Connect someone's own account

Source preview. Every service module used one token from an environment variable, so all people shared one account. [`blasto:oauth`](docs/language/oauth.md) lets a person sign in to a service, and one person can connect several accounts.

- Twelve services work: Google, Microsoft, Slack, GitHub, Dropbox, HubSpot, Notion, Airtable, X, Shopify, Salesforce and QuickBooks. Their accounts work with 22 modules through the option `account`.
- An account is one text that `blasto:crypto` encrypts. Blasto has no store of its own, so a program keeps it in any database. No function returns a token.
- The option is lowered to a guard around one call. The account is set after every other value of the call is known and cleared at its end, even after a failure.
- An account names its service, so its token cannot go to another one. Shopify and Salesforce accounts also carry the address they belong to.
- `tests/oauth.mjs` connects every service with a local sign-in server from both targets. It compares each request and tries wrong states, late and refused sign-ins, redirects and loud refusals.
- PKCE is used only where the guide of a service allows it next to an app secret. Salesforce and QuickBooks refuse automated readers, so their addresses and rules are not confirmed.
- Not tested: a real account of any service. Not included: more services, IMAP and SMTP with an account, and changing `OAUTH_KEY` without a new sign-in.

[language.blastospec](spec/language.blastospec) revision 55 adds the rule for owner review. No website or package was published.

## Remove the old module generator

`scripts/generate_phase34_sdks.py` wrote the first version of some service modules. Those modules now live in `src/stdlib/` and are edited there, so the script only printed a reason and stopped. The owner asked for it to go. The language, the modules and the packages stay the same. Older notes below still name it.

## Save photos and other files on disk

Source preview. A program could download a photo but not save it, because [`blasto:fs`](docs/language/core-modules.md#files-and-folders) wrote only text. New functions are `writeBytes`, `appendBytes`, `readPart`, `fileInfo`, `copyFile`, `moveFile` and `removeDir`.

- `readPart` reads a piece of a large file, so larger files can be read too. Its start can be up to 4 GiB.
- One call still reads or saves up to 1 MiB, the most that encoded bytes can hold in Blasto.
- A copy of a file onto itself would empty it, so `copyFile` stops first. On Linux and Mac this also covers two names for one file.
- `removeDir` removes only an empty folder. Nothing deletes a folder with its files.
- Rust's own library does all of it. No package was added.

[language.blastospec](spec/language.blastospec) revision 54 changes the rule for owner review. No website or package was published.

## Connect accounts of eighteen more services

Source preview. [`blasto:oauth`](docs/language/oauth.md) also connects Linear, Discord, Asana, Calendly, ClickUp, Figma, Intercom, LinkedIn, Meta, Reddit, Spotify, Square, TikTok, Zendesk, Jira, DocuSign, Xero and Coinbase. Their modules take the option `account`.

- Jira, DocuSign and Xero need to know which site, account or company to use. `finish` asks the service, and stops when more than one fits.
- An account of Zendesk, Jira or DocuSign carries its own address, so its token cannot go to another company.
- `tests/oauth.mjs` runs every service with a local sign-in server from both targets. A native program cannot reach a local copy of Jira or Zendesk, so their calls are tested only from a Worker.
- Their sign-in pages were compared with the guide of each service, except Xero and the sign-in page of Zendesk, which could not be read. The addresses for tokens answered a made-up request.
- Coinbase ends the access only when the current token is sent twice, and answers 200 either way. `signOut` follows its guide and refuses an old token. Discord refuses PKCE with `role_connections.write`, so that sign-in goes without it. `tests/oauth.mjs` covers both.
- Not tested: a real account of any service.

[language.blastospec](spec/language.blastospec) revision 60 changes the rule for owner review. No website or package was published.

## Read and send mail with a connected account

Source preview. [`blasto:imap`](docs/language/imap.md) and [`blasto:smtp`](docs/language/smtp.md) take a Google or Microsoft [account](docs/language/oauth.md#read-and-send-mail), so one program can serve several people. `user` names the mailbox in the call. `blasto:smtp` also takes `accessTokenEnv`.

- A token goes to the mail server of its own company. Another server needs `urlEnv` in the call, so a variable such as `SMTP_URL` alone cannot redirect it.
- A user name with a line break or another control character is refused, because it could change the sign-in.
- `tests/imap.mjs` and `tests/smtp_worker.mjs` cover both services, a wrong token, a wrong person, an account of another service and the default addresses.
- Addresses and scopes come from the guides of Google and Microsoft. A real mailbox was not tested.

[language.blastospec](spec/language.blastospec) revision 57 changes the rules for owner review. No website or package was published.

## Sign in to Apple with a key file

Source preview. [`blasto:appstore`, `blasto:apns` and `blasto:cloudkit`](docs/language/sdks.md#sign-in-to-apple-with-a-key-file) needed a token made somewhere else, while Apple gives people a private key file. These modules now sign with that file.

- A native program signs with `ring`. A Worker signs with Web Crypto and never passes the key to the program.
- App Store and push tokens are kept in memory for 40 minutes from their own start, because Apple refuses push tokens that change more than once in 20 minutes. App Store tokens end after an hour.
- The file can be in the form Apple gives or the form `openssl` makes, and on one line with `\n`.
- `tests/apple.mjs` checks every signature with a local server, from a native program and a Worker.
- Apple's guide does not say how to encode the CloudKit signature. This uses DER in base64, the usual form.
- Not tested: a real Apple account, and push delivery from a Worker.

[language.blastospec](spec/language.blastospec) revision 55 changes the rule for owner review. No website or package was published.

## Longer lists of else if

Source preview. A list of choices stopped at 31 `else if` branches, because each one counted as a [nesting level](docs/language/syntax.md#loop-limits). An `if` with all its branches is now one level and can have 256 of them. Blocks inside each other still stop at 32 levels. Lists inside each other share the 256.

Tests cover both limits, a chain inside a chain and a program that picks from 257 conditions. A list of 257 `JSON.parse` conditions also builds for WebAssembly.

## Send smaller Kafka messages

Source preview. Blasto could open packed Kafka messages but sent its own unpacked. [`compress: true`](docs/language/kafka.md#keep-orders-from-one-person-in-line) of `produce` and `produceMany` now packs them as gzip.

- `src/stdlib/pack.rs.template` is a small gzip writer that both targets share, so no package was added. It uses the fixed codes of the format, which are simpler and a little less tight than what other programs make.
- A group that would grow is sent as it is.
- Unit tests pack and open runs, copies of every length and distance, and random bytes.
- `tests/kafka.mjs` lets Kafka's own Java program read 1000 packed messages from each target. It also uses a topic that Kafka must repack as zstd, and compares the room on disk.
- Sending as snappy, lz4 or zstd is not included. Set `compression.type` on a topic to let Kafka store another form.

[language.blastospec](spec/language.blastospec) revision 53 changes the rule for owner review. No website or package was published.

## Use Supabase as a signed-in person

Source preview. Every function of [`blasto:supabase`](docs/language/supabase.md#act-for-a-signed-in-person) takes the option `userToken`. Supabase then applies the row rules of that person, even when the program holds a secret key.

- The key goes in the `apikey` header and the token in `Authorization`, as Supabase's guide says. An older key, which is also a token, no longer fills `Authorization` in such a call.
- An empty or broken token stops the call. Without that, the call would use the key, which can reach every row.
- `tests/supabase.mjs` covers both kinds of key and both targets with a local server. A real Supabase project was not tested.

[language.blastospec](spec/language.blastospec) revision 58 changes the rule for owner review. Revisions 56 and 57 belong to other open changes. No website or package was published.

## Ignore an encrypted greeting in the mail test

`tests/imap.mjs` points a program that wants encryption at a pretend server that has none. The greeting holds random bytes. When they looked like a broken command, the pretend server stopped the whole test. It now ignores a greeting that it cannot read. With such bytes forced in, the old test fails each time and the new one passes. Blasto itself did not change.

## Wait for new mail over IMAP

Source preview. A program could read a mailbox but had to keep asking for news. [`waitForMail`](docs/language/imap.md#wait-for-new-mail) of `blasto:imap` waits with the `IDLE` command and returns the lasting ID of the next message.

- The input is the last known ID. The call first looks for anything newer, so mail between two calls is not missed.
- It opens the folder with `EXAMINE`, which changes nothing.
- The server can announce mail while it answers another command. Both targets look at those lines too.
- A server without `IDLE` is asked every second.
- When the time is over, the connection closes even if the server keeps sending other news.
- `tests/imap.mjs` compares the commands of both targets with a stand-in server, and waits for real mail on Dovecot.
- Not tested: a deployed Worker, and Gmail or Microsoft.

[language.blastospec](spec/language.blastospec) revision 52 changes the rule for owner review. No website or package was published.

## Save files in Redis and wait for messages

Source preview. [Redis](docs/language/redis.md) could keep only text, and a program could not listen to a channel. It now has `getBytes`, `setBytes`, `subscribe`, `next`, `nextFull` and `close`.

- Files travel as base64 in Blasto and as plain bytes in Redis and Workers KV. `command` and `transaction` accept `base64: true`, so files also work with every other command.
- With `base64: true`, the key is base64 too. A key can hold any bytes, and one rule for every text is easier to remember than a list of exceptions.
- `next` fails when no message comes in time and the subscription stays open. An empty message is therefore different from silence.
- A pause in the middle of a message loses nothing. The Redis package skips one message after a paused `recv_response`, so the native program reads through its publish and subscribe interface. Another thread does this, so a message that trickles in cannot make `next` wait longer than its limit.
- A web route closes the subscriptions it left open.
- `tests/redis.mjs` compares both targets with a real Redis server. A stand-in server covers a message between two confirmations, a message in two pieces and a lost connection.
- Not tested: a deployed Worker and `rediss://` from a Worker. Not included: Redis Cluster, sharded channels and connecting again by itself.

[language.blastospec](spec/language.blastospec) revision 51 changes the rules for owner review. No website or package was published.

## Print part of a line

Source preview. `console.log` always ends the line, so an answer that arrives in pieces took one line per piece. [`process.stdout.write`](docs/language/syntax.md#print-one-line-in-steps) prints a string as it is, as in Node.js.

- It takes one string. A number is a compile error with a hint to use a template string.
- The text goes out right away in a native program. In a Worker it goes out before the next call.
- It is a statement for a `void` function, like `console.log`. It returns nothing, unlike Node.js.
- The [syntax cases](verification/syntax/v2.json) compare native and WASI output. The [Worker check](tests/worker_live.mjs) reads part of a line while a call is still open.

[language.blastospec](spec/language.blastospec) revision 50 changes the rule for owner review. No website or package was published.

## Keep a connection open with a WebSocket

Source preview. A program could read a long reply, but it could not write back over the same connection. [`blasto:websocket`](docs/language/websocket.md) now opens a WebSocket from a native program, a web route or a Worker.

- The start of the connection is a request of `blasto:http`. The address, the headers, the secrets, the retries and the time limit follow the same checks.
- `next` returns text and `nextFull` returns any message as JSON. Empty text means a normal end. A broken connection is a failure, so a program can tell the two apart.
- A file message is never lost when a program asks for text. It waits for `nextFull`.
- A native program uses `tokio-tungstenite` for the messages. A background task reads ahead up to 256 KiB, answers pings and then lets the service wait.
- A Worker uses Cloudflare's own WebSocket. It cannot make a service wait, so unread messages have a limit.
- A subprotocol that the program did not offer ends the connection.
- [The WebSocket check](tests/websocket.mjs) runs the same calls on both targets and in Cloudflare's local runtime. It covers refusals, a false handshake, pings, files, long messages, lost connections and 20 visitors at once.
- Cloudflare's runtime reports a false handshake as `HTTP 502`. A native program says that the server did not open a WebSocket.
- Not tested: a real service and a deployed Worker. Not included: accepting connections in a Blasto server, and message compression.

[language.blastospec](spec/language.blastospec) revision 49 changes the rules for owner review. No website or package was published.

## Read the whole reply of a service

Source preview. A service module returned only the body of a good reply. A program could not see the next page in a `Link` header, a request limit, or why a service refused. [`requestFull`](docs/language/stdlib.md#read-the-whole-reply) now returns the status, the headers and the body.

- All 85 modules with `requestBytes` have it. The inputs, options and checks are the same.
- A refusal such as 422 is a normal reply here, with the words of the service in `body`. `request` still turns it into a short reason without those words.
- The address is left out, because Firebase, Google Maps and others carry the key there.
- `requestFull` tries again after the same replies as `request`. That includes an AWS 400 that means "slow down".
- [The reply check](tests/replies.mjs) compares both targets for one module of each kind of sender, with refusals, files, empty replies, repeated headers and a reply that is too large.
- Not tested: a real account at any service.

[language.blastospec](spec/language.blastospec) revision 48 changes the rules for owner review. No website or package was published.

## Reach all of Memcached, also from a Worker

Source preview. [Memcached](docs/language/memcached.md) had a function for each everyday command, but not the newer ones that start with `m`. It also had no encryption and no Worker support. It now has all three.

- `command` sends any command and returns the reply as JSON. Blasto adds the size of the value and checks each word, so a word cannot start a second command.
- `getBytes` and `setBytes` carry any file as base64 text.
- `memcache+tls://` adds encryption. A Worker requires it, except for a server on the same computer. A native program still accepts a plain address, as before.
- Shared Rust code writes and reads both forms of the protocol. A native program and a Worker only connect, sign in and carry bytes.
- A native program now needs Cargo and `rustls`, even for a plain address. Before this, it needed no package.
- [The Memcached check](tests/memcached.mjs) runs the same calls on both targets. It uses two real servers, one with a password file. Small servers in the test add encryption and stand in for the binary form.
- The check found that `lru_crawler metadump` ends its lines without the usual two characters. Blasto now reads them.
- Not tested: a hosted service and a deployed Worker. Not included: `command` on the older binary form.

[language.blastospec](spec/language.blastospec) revision 47 changes the rules for owner review. No website or package was published.

## Send files with request

Source preview. Many services take photos, sounds or PDFs, but `request` could send only text. That left part of their API out of reach. It now [sends files and upload forms](docs/language/stdlib.md#send-a-file) in every module that has a `request` with `headers`.

- There is no new option. A `Content-Type` such as `image/png;base64` says that the body is base64 text. `multipart/form-data` says that it is a list of parts, as for `postMultipart`.
- `put` in `blasto:s3` and `blasto:r2` takes the same header. An R2 binding in a Worker stores the same bytes and the same kind of file.
- A signed request to Amazon, S3 or R2 signs the real bytes of the file.
- Before this, `multipart/form-data` without a boundary sent a form that no service could read. `image/png;base64` sent the base64 text as it was.
- The limit is 16 MiB in a native program and 4 MiB in a Worker.
- [The upload check](tests/uploads.mjs) sends every byte value, forms and broken input from both targets to a local server and compares what arrives. It covers one module of each kind of sender. A one-time run with a stand-in network sent a file and a form from a Worker through all 85 modules that take these headers.
- Not tested: a real account. The named functions of Google Cloud, Azure, Cloudflare, bunny.net, Dropbox and Google Drive still take text. Use `request` for other files.

[language.blastospec](spec/language.blastospec) revision 46 changes the rules for owner review. No website or package was published.

## Reach all of RabbitMQ, also from a Worker

Source preview. [RabbitMQ](docs/language/rabbitmq.md) could send one text and read one text. It now has 24 functions. `command` and `commands` send any command of a channel, and `request` reaches the whole management plugin. The same program runs in a Worker.

- Shared Rust code writes and reads every command from one short list. A native program and a Worker only connect, sign in and carry bytes. This replaces `lapin`.
- `take` holds a message until `ack`, `reject` or `requeue`. If the program stops first, RabbitMQ offers the message again. A server handler gives back what it left open.
- `publish` waits until RabbitMQ has the message. It makes a queue only if the message comes back, so the settings of a queue that exists stay as they are.
- Away from the computer, the address must now start with `amqps`. An existing program with a plain address must change it.
- [The RabbitMQ check](tests/rabbitmq.mjs) runs the same calls on both targets against a real server, with streams, transactions, encryption, users and the management plugin. It found that RabbitMQ 3.12 drops the connection when it reports a missing queue whose name holds letters such as ☕. `publish` no longer causes that report.
- Not tested: a hosted RabbitMQ service and a deployed Worker. Not included: client certificates.

[language.blastospec](spec/language.blastospec) revision 45 changes the rules for owner review. No website or package was published.

## Wait for a new Kafka partition

Source preview. Right after a topic grew, one of its servers could answer that it did not know the new partition. `describeTopic`, `consume` and `readMessages` then stopped with "Kafka has no topic with that name, or no partition with that number". They now ask again for about two seconds, as `produce` already did. Saving the place of a group does the same.

- A unit test plays a server that needs a moment. It failed before the change. It also checks that the call gives up in the end and that other problems do not wait.
- The full Linux check met this once with two real Kafka 4.4 servers.

## Reach all of Kafka, also from a Worker

`blasto:kafka` could send one text and read partition 0. It now has 16 functions, and `command` sends any of the 79 requests in the protocol of Kafka 4.4. The same program runs in a Worker.

- Shared Rust code writes and reads every message. A native program and a Worker only connect, sign in and carry bytes. The list of requests comes from Kafka's own files through [a script](scripts/kafka-schema.py). This replaces `rskafka`.
- Blasto opens messages packed with gzip, snappy, lz4 and zstd with its own small readers, because a Worker program is built without Cargo. The files of four real tools were read back whole, and damaged copies never crashed the readers.
- [The Kafka check](tests/kafka.mjs) runs two real Kafka 4.4 servers, and each leads some partitions. Both targets run the same calls. Kafka's own Java tools write packed messages, read ours and confirm that 40 keys go to the same partitions.
- The check found a real mistake. In a new topic one partition can save its messages while another is not ready. Only the refused part is now sent again.
- Not tested: a hosted Kafka service and a deployed Worker. Not included: client certificates and Amazon's own sign-in.

## Reach all of a mailbox over IMAP, also from a Worker

Source preview. [IMAP](docs/language/imap.md) gained `command`, which sends any command with safe values, and now runs in a Worker.

- `getAttachment` used to return the whole message. It now returns one file as base64, and `listAttachments` names the files. An existing program that read the whole message should use `getMessage`.
- `listThreads` used to be the same as `listMessages`. It now returns groups if the server can make them.
- New calls: `renameLabel`, `copyMessage`, `addFlag` and `removeFlag`. New options: `folder`, `uid` and `accessTokenEnv`.
- The server can name its own Drafts, Sent, Archive and Trash folders, so other languages work.
- Moving and deleting use the exact commands for one message if the server has them.
- Shared code plans every call, and each target only runs the plan. That keeps both the same.
- Not included: waiting for new mail with `IDLE`, renewing an access token and unencrypted servers away from the computer.

`tests/imap.mjs` runs every call on both targets, first against a small server that records each command and then against Dovecot, a real mail server. Gmail, Microsoft and a deployed Worker were not tested. [language.blastospec](spec/language.blastospec) revision 43 changes the rules for owner review. No website or package was published.

## MongoDB user names with a comma

Source preview. A native program can now sign in to [MongoDB](docs/language/mongodb.md) as a user whose name has a comma, such as `lee, a=b`. A Worker already could.

- The Rust package sends the name as it is, but a comma ends the name in the sign-in message. Blasto now writes the comma in its safe form.
- This works with SCRAM-SHA-256. The older SCRAM-SHA-1 also mixes the name into the password, so a native program stops there with a reason.

`tests/mongodb.mjs` signs in to a real MongoDB 8 server with such a name from both targets. It fails without the change. No website or package was published.

## Reach all of MongoDB, also from a Worker

Source preview. [MongoDB](docs/language/mongodb.md) grew from 5 functions to 16. `command` sends any database command, and `transaction` runs several that all succeed or all fail.

- A Worker now connects to the database itself. Before, it needed a REST gateway. MongoDB closed its own gateway, the Atlas Data API. A gateway still wins if its address is set, so existing programs keep working.
- The Worker client is part of Blasto. It signs in with SCRAM, follows the main server of a group and looks up `mongodb+srv` addresses with Cloudflare's DNS service.
- A gateway request now checks the filter and the document first. Before, text such as `{}, "database": {}` could add a value of its own.
- Not included: certificates and AWS sign-in from a Worker, reading from a second server, GridFS files and change streams.

`tests/mongodb.mjs` starts a real MongoDB 8 server with a password and compares both targets, call by call and value by value. An encrypted connection from a Worker, a deployed Worker and MongoDB Atlas were not tested. [language.blastospec](spec/language.blastospec) revision 42 changes the rules for owner review. No website or package was published.

## Use every everyday Memcached command

Source preview. [Memcached](docs/language/memcached.md) grew from 4 functions to 17.

- Blasto now speaks the protocol itself. The `memcache` package reported success when `add` saved nothing, and its `stats` was always empty with text commands. A build no longer downloads a package.
- An address without a password now uses text commands. Memcached calls the binary form deprecated. An address with a password still uses it, as before, because servers with a password expect it.
- A call can start with a list or leave out its first input, such as `getMany(["tea"])` and `stats()`.
- The newer commands that start with `m` are not included. Encryption is not either, so Workers stay out.

`tests/memcached.mjs` uses two real servers, one with a password file. A small server in the test stands in for the binary form. I also ran that form once by hand against a real server with a password. [language.blastospec](spec/language.blastospec) revision 41 changes the rules for owner review. No website or package was published.

## Send any Redis command, also from a Worker

Source preview. [Redis](docs/language/redis.md) gained `command` and `transaction`, so a program can use lists, hashes, streams and scripts and not only text.

- A Worker with a Redis address now uses that server through a socket. Before, it could use only Workers KV. KV stays the store of a Worker without an address, and of a call that names a binding.
- Numbers in the list keep every digit. They never pass through a float.
- `command` refuses commands that wait for messages or change the connection, since later calls share it.
- Redis has one code for many mistakes. Three common ones now have their own reason. The message of the server stays hidden, because it can repeat a value.

`tests/redis.mjs` starts a real Redis server and compares a native program with a Worker. The secure `rediss://` connection of a Worker was not tested. No deployed Worker was used. [language.blastospec](spec/language.blastospec) revision 40 changes the rules for owner review. No website or package was published.

## Reach all of DigitalOcean Spaces, also from a Worker

Source preview. [DigitalOcean](docs/language/digitalocean.md) gained `spacesRequest` and `spacesRequestBytes`. The whole module now uses the shared signer and the shared REST transport, so it runs in a Cloudflare Worker and no longer needs the `aws-sdk-s3` package.

- DigitalOcean documents addresses with the bucket in the path and a signature with the real region, such as `nyc3`. Blasto uses both.
- `DO_API_URL` and `DO_SPACES_ENDPOINT` now also take an `https` address, like the other modules.
- Some reasons have new words, since they come from the shared code. The guide lists them.

`tests/signed_worker.mjs` makes the same Spaces and API calls from a native program and a Worker, and a local server checks each signature. No DigitalOcean account was used. [language.blastospec](spec/language.blastospec) revision 39 changes the rules for owner review. No website or package was published.

## Reach all of Google Cloud and Azure

Source preview. [Google Cloud](docs/language/gcp.md) and [Azure](docs/language/azure.md) gained `request` and `requestBytes`. They use the same sign-in as the older calls and the shared REST transport.

- A token goes only to `.googleapis.com` or to a fixed list of Microsoft's own addresses. A site that anyone can open, such as `.azurewebsites.net`, is not on it.
- Each Azure service wants a token of its own. The list holds only names that Microsoft's guides state. For the other services the program has to give the `scope` option.
- Cosmos DB reads the token in a form of its own. Storage also wants a version and the time, and Azure Files wants one more header. Blasto adds all of these.
- `timeoutMs` covers the sign-in and the call together.

`tests/gcp_worker.mjs` and `tests/azure_worker.mjs` make the same calls from a native program and a Worker and compare them. They also check that a Worker keeps one token for each scope and drops one that is refused. No account was used, so the scopes are read from the guides and not tried. [language.blastospec](spec/language.blastospec) revision 38 changes the rules for owner review. No website or package was published.

## Sign every request to S3, R2 and SQS, and reach all of AWS

Source preview. [S3](docs/language/s3.md), [R2](docs/language/r2.md), [SQS](docs/language/sqs.md) and [AWS](docs/language/aws.md) now share one signer. S3, R2 and AWS gained `request` and `requestBytes`. SQS gained `run`, because every SQS action takes one JSON object.

These were wrong before.

- With `S3_ENDPOINT_URL`, `R2_ENDPOINT_URL` or `SQS_ENDPOINT_URL` set, a native program sent its requests without a signature.
- A Worker failed without one of those variables, ignored `AWS_SESSION_TOKEN` and signed a file name with a space in the wrong form.
- R2 left the bucket out of the address when it signed a request in a Worker.
- An empty file came back as `OK`. `send` and `receive` gave another answer in a Worker than in a native program.

- `blasto:aws` signs only for addresses of Amazon. The table of signing names comes from the official Python client, botocore 1.45.8.
- A refusal shows the short code of AWS and never the message beside it.
- The named calls of `blasto:aws` keep the official SDK. The other three modules use only its sign-in, so they build with fewer packages.
- `send`, `receive` and `delete` in `blasto:sqs` now want the full address of the queue. A file name with a part that is only dots is refused, because an address cannot hold it.

`tests/signed_worker.mjs` builds one native program and one Worker, makes the same calls and compares them. A local server checks every signature with its own code. No account was used. Uploads still hold text only. [language.blastospec](spec/language.blastospec) revision 37 changes the rules for owner review. No website or package was published.

## Reach every part of the file and cloud services

Source preview. [Dropbox](docs/language/dropbox.md), [Google Drive](docs/language/gdrive.md), [bunny.net](docs/language/bunny.md), [Cloudflare](docs/language/cloudflare.md) and [DigitalOcean](docs/language/digitalocean.md) gained `request` and `requestBytes`. The older calls keep their own transport, because it turns each problem into a clear reason such as `nothing in Dropbox has this path`.

- `headers`, `maxRetries` and `timeoutMs` work only with the two new calls. The compiler refuses them elsewhere, so an option is never ignored in silence.
- Dropbox serves its paths from three addresses and reads the fields of a file call from a header. The lists of those paths come from the official Python client, version 12.
- Bunny Stream has its own address and key. A path under `/library/` uses them.
- The generated Cloudflare examples used `/client/v4/user`, which the module refuses. They now use `/user`.

`tests/stdlib_sdk_mock.rs` builds a program for each module with the real packages and checks the address, sign-in and body on a local server. `tests/stdlib_office_worker.mjs` does the same in a Worker for all but DigitalOcean, which does not run there. No account was used. Uploads still hold text only, and Google Drive needs a token for these calls. [language.blastospec](spec/language.blastospec) revision 36 changes the rule for owner review. No website or package was published.

## Make seven app services work, and reach all of them

Source preview. [Supabase](docs/language/supabase.md), [Firebase](docs/language/firebase.md), [Auth0](docs/language/auth0.md), [Clerk](docs/language/clerk.md), [Datadog](docs/language/datadog.md), [Sentry](docs/language/sentry.md) and [PagerDuty](docs/language/pagerduty.md) now share the REST transport and have `request` and `requestBytes`. Each call was checked against the service's guide or its official client.

- Sentry could not have worked. It posted plain JSON to an address that is not part of a project. It now reads the DSN and sends an envelope.
- Datadog logs went to the wrong address, and a metric had no time. Reading now sends the application key.
- PagerDuty needed a token that alerts do not use. Alerts now need only the routing key. The REST API has its own address and key.
- Supabase takes a new key only in the `apikey` header. A write now names the schema in the right header and returns the saved row. An empty filter no longer changes a whole table.
- A Firebase ID token or database secret goes in the address, where the database reads it. `update` and `push` are new.
- An Auth0 ID such as `auth0|1` is now encoded. Auth0 and Clerk can change and delete a user.
- `extraEnv` is gone from Firebase, Auth0 and Clerk, which never read it.

A web Worker runs a route again for each reply, but the clock moved between the runs. A route that used the time in a call could disagree with itself, and a Sentry event came back with the wrong ID. Every run of one request now sees the same time and the same random bytes. A Worker had no random bytes at all before, so two requests in the same millisecond could have sent one Sentry event ID or one Fastmail message ID twice.

`tests/stdlib_mock_server.rs` checks the address, sign-in and body of every named call on a local server. `tests/stdlib_office_worker.mjs` and `tests/stdlib_worker.mjs` check each module in a Worker. No account was used. [language.blastospec](spec/language.blastospec) revision 35 changes the rules for owner review. No website or package was published.

## Make Fastmail work, and reach all of X

Source preview. [Fastmail](docs/language/fastmail.md) could not have worked with a real account. It called an address and a method that Fastmail does not have, never named a sender, and reported a refused change as a success. It is now written from the mail standards, [RFC 8620](https://www.rfc-editor.org/rfc/rfc8620.html) and [RFC 8621](https://www.rfc-editor.org/rfc/rfc8621.html). It uses the shared mail writer and the shared REST transport. `run` calls any Fastmail method. [X](docs/language/x.md) moved to the same transport and gained `request` and `requestBytes`, so every module for mail, shops, social apps and office tools now has them.

`tests/fastmail.mjs` runs every call from a native program and a Worker against a local server that follows the standards. The server refuses a change to a missing message, a second identical message and a folder that still has mail. The test checks that a token never goes to an unsafe address and that a failed send stays in Drafts. No Fastmail or X account was used. `scripts/generate_phase34_sdks.py` wrote the old versions and now stops with a reason. [language.blastospec](spec/language.blastospec) revision 34 changes the rule for owner review. No website or package was published.

## Write one safe email in every mail module

Source preview. [Gmail](docs/language/gmail.md) and [Outlook](docs/language/outlook.md) built a message by looking for field names in the text. A name inside the body could be taken for a field. Only the first attachment was sent, a list of people failed, and `cc`, `bcc`, `html` and other alphabets in a subject did not work. A line break in `to` or `subject` could add a header, such as a hidden copy to someone else.

The careful writer from `blasto:smtp` and `blasto:imap` is now one file, `src/stdlib/mail.rs.template`, and all four modules use it. Outlook gets a new message as a whole email, because it accepts the link to an earlier message only that way. It changes a draft through plain fields, and says so when a draft has files. A label name with a quote or a backslash now stays whole.

Tests on a local server compare the exact message with two people, a copy, a blind copy, a reply, a web page and two files. No account was used. Microsoft documents `BCC` in a whole email for drafts, but does not mention it for sending. [language.blastospec](spec/language.blastospec) revision 32 changes the rule for owner review. No website or package was published.

Tests on a local server compare the exact message with two people, a copy, a blind copy, a reply, a web page and two files. No account was used. Microsoft documents `BCC` in a whole email for drafts, but does not mention it for sending. `blasto:fastmail` keeps its old writer until its own rewrite. [language.blastospec](spec/language.blastospec) revision 33 changes the rule for owner review. No website or package was published.

## Reach every part of the shop, social and office modules

Source preview. The 27 modules for shops, social apps and office tools, such as [Shopify](docs/language/shopify.md), [Trello](docs/language/trello.md) and [Google Calendar](docs/language/gcalendar.md), had between 2 and 20 calls each. `request` and `requestBytes` now reach the rest of each service. They share the transport of the main services instead of 27 copies.

Checking the calls against each service's guide showed that many could not have worked. The older tests asked only whether a local server answered, never what it was sent.

- Shopify and Amazon now get the token in their own header. Trello gets a key and a token. ClickUp takes a personal token as well as an OAuth token.
- LinkedIn posts use the current address and name a version. A new post returns its ID.
- Jira search uses the address that replaces the removed one. Amazon orders use the 2026 version. Meta uses version 27 and Shopify 2026-10.
- DocuSign and Amazon read an account or marketplace ID from an environment variable. The word `me` never named a DocuSign account.
- Google contact search, YouTube playlists, Microsoft calendar search and Outlook search send what those services accept.
- Lists that take fields send `limit=10` as it is. Before, the service saw one long name and ignored it.
- Asana tasks get the `data` wrapper. Reddit posts go as a form. TikTok names the fields that it wants back.
- A OneDrive download follows the service to the file, without the token. IDs from Outlook, Teams and OneDrive are no longer refused.
- `listOrders` in `blasto:paypal` is gone, since PayPal has no such call.

`tests/stdlib_saas.rs` checks the address, sign-in and body of 43 calls on a local server, and `tests/stdlib_office_worker.mjs` checks 12 in a Worker. No account was used. The Microsoft calendar filter and the Reddit form could not be confirmed in a current guide. The mail writer in Gmail and Outlook is unchanged and needs its own review. [language.blastospec](spec/language.blastospec) revision 31 changes the rule for owner review. No website or package was published.

`tests/stdlib_saas.rs` checks the address, sign-in and body of 43 calls on a local server, and `tests/stdlib_office_worker.mjs` checks 12 in a Worker. No account was used. The Microsoft calendar filter and the Reddit form could not be confirmed in a current guide. `blasto:x` and `blasto:fastmail` keep their own transport for now. The mail writer in Gmail and Outlook is unchanged and needs its own review. [language.blastospec](spec/language.blastospec) revision 32 changes the rule for owner review. No website or package was published.

## Service specs in `blasto spec check`

Source preview. `blasto spec check spec/language.blastospec` failed because the file had grown past 64 KiB. The size hid a second problem. The command could not read version 5 service specs at all, so even the 2 KB service examples failed. CI missed both because it ran only the coverage script on this file.

Splitting the file would not have helped, since each part would still be version 5. The 64 KiB limit arrived with the first checker. The commit gives no reason, but `spec/data.mjs`, the AI tools and exact boundary tests share it, so it stays for versions 1 to 4, reports and proposals. Version 5 now has the 256 KiB limit that `spec/contracts.mjs` already used. `blasto spec check` and the editor apply the same rules as that file to one service spec. Comparing services and finding breaking changes still need the Node command. The coverage script and `blastospec.enforcement.json` are unchanged and still read one language file.

A new test in `tests/spec_cli.rs` runs the command on every file under `spec/` and fails on Linux, macOS and Windows if one is invalid. `spec/contracts.test.mjs` compares the native and Node answers, including the error text. The language file passes with 168 rules and no other problem. It is about 73 KiB, so it has room to grow. [language.blastospec](spec/language.blastospec) revision 31 updates three format rules for owner review. No website or package was published.

## Check every spec file on each pull request

The test that checks every file under `spec/` is part of the build workflow. That workflow now starts only by hand, so a broken or oversized spec could reach `main` unnoticed. The BlastoSpec coverage workflow still runs on each ready pull request, and it now also runs `node spec/check-files.mjs`. This uses the two existing Node checkers with the same rules and size limits, so it needs no Rust build. `spec/check-files.test.mjs` tries broken, oversized and unmatched files. The native test stays in the build workflow. The language and the command did not change. No website or package was published.

## Keep the old mail code out of the module script

`scripts/generate_phase34_sdks.py` still held the first version of `blasto:smtp`, which sent the password without encryption. Running the script replaced the safe module and its guide with that version. The script no longer writes SMTP files, as it already does for IMAP. It also left out `uses_http`, so none of the modules it wrote would compile. A full run now changes no files. The language and the modules stay the same. No website or package was published.

## Reach every part of the main services

Source preview. The 14 modules in [Payments, messages and other services](docs/language/services.md) had between 1 and 29 named calls each. `request` and `requestBytes` now reach the rest of each service with the same key, in native programs and Workers.

- Every function also takes `headers` and `timeoutMs`. A program cannot replace the sign-in or leave the service's address. A server still stops after 4 seconds.
- A general request that can change something is sent once, unless the program sets `maxRetries` or a Stripe `idempotencyKey`.
- Stripe fields can hold lists and other objects. Twilio fields can hold lists, so one message can carry several pictures.
- Twilio has one address per product. `product` names it, such as `lookups`.
- Text written as `\ud83c\udf75` in the fields now becomes one emoji instead of an error.

`tests/stdlib_rest.rs` and `tests/stdlib_rest_worker.mjs` check these on a local server. No account was used. These modules cannot upload a binary file yet. [language.blastospec](spec/language.blastospec) revision 30 changes the rule for owner review. No website or package was published.

## Match the services' current guides

Source preview. Several calls in the [SDK modules](docs/language/sdks.md) did not do what they said, because a service had changed or the call was wrong from the start. Each fix follows the service's own guide.

- `deleteResource` in `blasto:cloudinary` updated an image and deleted nothing. It now deletes it, and no longer takes JSON.
- App Store history uses version 2 at Apple's current address. Apple Pay uses the documented path but still needs a certificate that the module cannot send.
- CloudKit sends its token in the address, as Apple asks. Push messages go over HTTP/2 with a push type.
- UPS uses version 2409 and sends the two headers that tracking requires. USPS labels send a payment token.
- Zendesk accepts an OAuth token. Google Maps gains routes and places, since the older route calls are legacy.

`tests/stdlib_sdks_mock.rs` checks every path, header and body on a local server. A native build also reached Apple's push server, which refused a made-up token as expected. No account was used. FedEx, Coinbase and the retirement date of USPS tracking 3.0 could not be confirmed, so those calls are unchanged. [language.blastospec](spec/language.blastospec) revision 29 changes the rule for owner review. No website or package was published.

## Reach a whole service from the SDK modules

Source preview. The 24 modules in [the SDK guide](docs/language/sdks.md) named only one to four calls each. Every one now also has `request(method, path, body)` and `requestBytes`, so a program can use any part of the service with the module's own address and sign-in. Every function takes `headers`, `maxRetries` and `timeoutMs`. The [language spec](spec/language.blastospec) is at revision 28.

- One shared check keeps the path on the service, rejects a header or address part that would replace the sign-in, and runs in tests too.
- Text calls now ask for JSON. Xero answers with XML otherwise.
- ElevenLabs speech requests now say that they send JSON. A body on `DELETE` is no longer dropped.
- Each module builds its request in one place, not once per function.

`tests/stdlib_sdks_mock.rs` sends the general calls through all 24 modules to a local server. No real service or account was used. Some named calls no longer match the services' guides. Those fixes are separate.

## Read a reply while it arrives

Source preview. `blasto:http` has `getStream`, `postStream` and `requestStream`, which return once a reply starts. `next` returns the text that has arrived and `nextEvent` the next server-sent event. Empty text means the end, so an ordinary `while` loop reads a whole reply. No new syntax was needed. The [language spec](spec/language.blastospec) is at revision 27.

- The rules for messages live in shared Rust, so native programs and Workers split them the same way. Each host only supplies text and never cuts a character in half.
- A native program reads in a task that `close` stops at once, even while the service is silent. A Worker reads a little ahead with `fetch`. A Worker that cannot pause gets the saved parts again after each restart, so a long reply costs more work there.
- Reading does not count toward the 20 calls of one Worker visit. There is a separate limit of 10,000 parts.
- A server closes what a handler left open as soon as that handler ends. A reply opened in one `parallelMap` thread cannot be read in another. A Worker closes them when the program ends or the visitor leaves.

`tests/http_stream.mjs` runs the same programs natively, in a restarted Worker and behind web routes. `tests/worker_live.mjs` compares a paused and a restarted Worker in Cloudflare's local runtime. A local server sends text one byte at a time, stops halfway, stays silent or sends bytes that are not text. No AI service, account or deployed Worker was used.

## Azure from a Worker

Source preview. `blasto:azure` now works in a Cloudflare Worker with the same five calls. A Worker cannot run the Azure SDK, so `host.mjs` calls the REST services with `fetch`. Native programs still use the SDK. A Worker signs in with a client secret, because it has no `az login` or managed identity. The secret can go only to four fixed Microsoft addresses.

`tests/azure_worker.mjs` runs one program both ways against a local server and expects the same requests and replies. It covers odd file names, an empty and a long file, queue text with markup, missing items and bad settings. The test then answers in place of Azure to check the sign-in, the addresses, token reuse, a refused token and a busy service. No Azure account was used, and sign-in for Azure China and Azure Government was not tried against the real services. [language.blastospec](spec/language.blastospec) revision 26 changes the rule for owner review. No website or package was published.

## Google Cloud from a Worker

Source preview. `blasto:gcp` now works in a Cloudflare Worker with the same five calls. A Worker cannot run Google's Rust libraries, so `host.mjs` calls the REST services with `fetch`. Native programs still use the libraries. A Worker signs in with the JSON key of a service account from `GOOGLE_SERVICE_ACCOUNT_KEY`, because it has no `gcloud` sign-in to read.

`tests/gcp_worker.mjs` runs one program both ways against a local server. Both send the same requests and give the same replies for odd file names, long text, short and full topic names, missing items and bad settings. The test then answers in place of Google to check the signed note with the public key, the addresses, token reuse, a refused token, a busy service and broken keys. No Google account was used. [language.blastospec](spec/language.blastospec) revision 25 changes the rule for owner review. No website or package was published.

## AWS from a Worker

Source preview. `blasto:aws` now works in a Cloudflare Worker with the same five calls. A Worker cannot run the AWS SDK, so `host.mjs` signs each request with Web Crypto. Native programs still use the SDK.

`tests/aws_worker.mjs` runs one program both ways against a local server. The server follows Amazon's published steps to check each signature, and it accepts the SDK and the Worker. Both send the same request and give the same reply for file names with spaces, accents and symbols, long text, a busy service, missing files and refused keys. Two things differ and are in the guide. A Worker looks for keys only in its own settings, and `fetch` cannot ask for a name with a part that is only dots. No AWS account was used. The older `blasto:s3` and `blasto:sqs` modules were not changed. [language.blastospec](spec/language.blastospec) revision 24 changes the rule for owner review. No website or package was published.

## Live text from a Worker program

Source preview. A program built with `--emit=worker-module` could only answer after its last call. `stream(program, inputs, env)` in `host.mjs` now sends each line as the program prints it.

The program also no longer starts again for each call when the runtime can pause WebAssembly. `host.mjs` checks for `WebAssembly.Suspending` and `WebAssembly.promising`. If they exist, the program writes its request after the random mark and waits for the reply on stdin. If not, it restarts as before. Node.js 22 takes the second path. Cloudflare's local runtime takes the first. Its public guide says Workers support the same WebAssembly features as Chrome but does not name this one, so no live Worker has confirmed it.

`tests/worker_live.mjs` runs both paths in Cloudflare's local runtime and expects the same text. It checks that the first line arrives while a call is still open, plus forged text, long text, limits, failures, parallel runs and a visitor who leaves. That runtime reports a lost visitor at the next line, so one more call can go out. Reading a reply piece by piece and WebSockets are still open. [language.blastospec](spec/language.blastospec) revision 23 changes the rule for owner review. No website or package was published.

## Safe sign-in for IMAP

Source preview. `blasto:imap` sent the user name and password without encryption, even to an `imaps://` address. It removed quotes from both, so a password with a quote could never work, and a backslash or line break reached the server as part of a command. It looked for JSON fields by searching the text, then saved the JSON itself as the draft. A line inside a message could also look like the end of the server's answer.

The module now follows the approach of `blasto:smtp`, with the same `rustls` lines and the same way to write a message. Port 993 is encrypted from the start, and other ports must switch with STARTTLS. The certificate is checked before the password is sent. Only a server on the same computer can skip encryption. Quotes and backslashes are escaped, text in other alphabets is sent with its length, and line breaks are refused. `sendDraft` now copies only the message to Sent, and `updateDraft` removes the old draft after it saves the new one. Calls that move or delete a message find its UID first, so a position that changes during the call cannot name another message.

This can stop an old setup. A server away from this computer without encryption now fails. Message IDs must be numbers, which is all that IMAP accepts. Unknown JSON fields are refused.

`tests/imap.mjs` runs a native build against local mail servers and covers every call, both kinds of encryption, untrusted and wrong certificates, a forged reply, awkward text and refused values. It moved here from `tests/stdlib_saas.rs`, since the module now needs a package, and runs on Linux only. A build also read, saved and moved mail on a local Dovecot 2.3.21 on ports 993 and 143. No real mail account was used. `scripts/generate_phase34_sdks.py` held a copy of the old code and no longer writes this module.

Still open: IDs are positions in the mailbox, so they can shift when another program deletes mail between two calls. `listThreads` does not group messages, `getAttachment` returns the whole message, `removeLabel` moves the message to Trash, and replies are the server's own text, not JSON. The guide says so. IMAP and SMTP each hold a copy of the message writer, which can be shared later. [language.blastospec](spec/language.blastospec) revision 19 adds the rule for owner review. No website or package was published.

## Email from a Worker

Source preview. `blasto:smtp` now works in a Cloudflare Worker, and its native version was rewritten. The old version sent the password without encryption and looked for JSON values by searching for quotes, so a quote cut the text short. A line break in a value could add a header or a recipient. It also dropped `cc`, `bcc` and every address after the first.

The program now reads the JSON and writes the whole message in shared Rust, so both targets send the same one. Text travels as base64, which cannot hold a header, a command or a line that starts with a dot. Both targets use an encrypted connection and check the certificate before signing in. Only a server on the same computer can skip that, for practice. A server that never offers encryption now fails instead of getting the password, which can stop an old setup from working.

`tests/smtp_worker.mjs` sends from a native build and a Worker to local mail servers, and Python's mail reader checks what arrived. It covers both kinds of encryption, two ways to sign in, untrusted certificates, a forged reply, refused recipients and a lost confirmation. The [example](examples/worker-mail/) and both kinds of encryption also ran under Wrangler 4.176.0. No real mail account was used and no email left this computer. The native test moved here from `tests/stdlib_saas.rs`, since the module now needs a package. It runs on Linux only. [language.blastospec](spec/language.blastospec) revision 18 adds the rule for owner review. No website or package was published.

## MySQL from a Worker

Source preview. A Worker could reach MySQL only through a web gateway. `blasto:mysql` now talks to a Cloudflare Hyperdrive binding with a small client written for this module, so no package or `nodejs_compat` flag is needed. Hyperdrive has no prepared statements for MySQL, so the client writes each value as quoted text, hex or a number. It finds placeholders only outside quotes and comments, and it works the same whether or not the server treats a backslash as special. The client never allows two statements in one message.

`transaction` is new on both targets. `changes` sets how many rows a statement must match, so a program can refuse a sale or a lost update without keeping a connection open. Native programs now return columns the way `blasto:sql` does. That changes `BOOLEAN` from a number to `true` or `false`, and adds decimals, dates, bytes and JSON, which failed before. The reference example for `transaction` in `blasto:sql` used a form that the module rejects. It is corrected.

The MySQL driver sends extra values without a warning, and MySQL then reads the wrong bytes. A native `UPDATE` with one value too many could save a number nobody sent. `blasto:mysql` now counts the `?` marks before it runs a statement. `blasto:sql` had the same mistake, and two more. All three are fixed.

- SQLite treated a missing value as empty, so `UPDATE menu SET price = ?` with no values erased every price.
- PostgreSQL ignored an extra value.
- PostgreSQL also remembered the type of the first value. Sending 5 and later 2.5 through the same SQL saved 4612811918334230528. The program now forgets the statement when the types change.

`tests/sql_values.mjs` sends too many and too few values to SQLite, MySQL and PostgreSQL and checks that no row changes. It also covers the D1 reason.

`tests/mysql_worker.mjs` runs one program as a native build and as a Worker against a real MySQL 8.0 server and compares every reply. It covers sign-in, awkward text under three server settings, 35 kinds of column, undone transactions and limits. MySQL rounds `FLOAT` to six digits in text replies, the only kind Hyperdrive allows, so the guide shows how to ask for every digit. The [example](examples/worker-mysql/) also ran under Wrangler 4.176.0 with a local MySQL. No Cloudflare account or live Hyperdrive was used. Hyperdrive caches reads for about a minute by default, and the guide says when to turn that off. [language.blastospec](spec/language.blastospec) revision 17 adds the rule for owner review. No website or package was published.

## Lists of database values

Source preview. A database call needed its values as JSON text, so mixing a name and a price meant building that text by hand with `JSON.stringify`. `query`, `queryOne` and `execute` in `blasto:sql`, `blasto:mysql` and `blasto:postgres` now take `[name, price]`. Ordinary Blasto lists still hold one type. Only this list can mix text, numbers, booleans and `null`. Bytes, objects and nested lists stop at compile time with a hint.

JSON text still works, and so does an expression that starts with a list, such as `[a, b].join(",")`. A decimal such as 2.0 stays a decimal, so `price / ?` keeps its fraction. `transaction` still takes JSON text. [language.blastospec](spec/language.blastospec) revision 22 adds the rule for owner review.

## PostgreSQL columns and values

Source preview. In a native program, `blasto:postgres` could not read an `INTEGER`, `SMALLINT`, `NUMERIC`, `DATE`, `TIMESTAMP`, `UUID` or `JSONB` column, and it refused `null` for a number. It now reads the columns `blasto:sql` reads. This only adds results. Columns that worked before return the same JSON.

Two mistakes could change data without a warning. The driver remembers the type of the first value, so sending 5 and later 2.5 through the same SQL turned 2.5 into 4612811918334230528. The program now forgets the statement when a type changes. PostgreSQL also ignored an extra value. The call now fails before it runs. A rejected statement now shows its short PostgreSQL code.

`tests/postgres_native.mjs` checks 19 columns and these cases against a real server. Workers still need a web gateway for PostgreSQL. [language.blastospec](spec/language.blastospec) revision 21 adds the rule for owner review.

## Calls from a program inside a Worker

Source preview. Programs with their own `main` could not use modules such as `blasto:http` in WebAssembly. `blasto build --emit=worker-module` now writes `program.wasm`, `host.mjs` and `host.d.mts`. An existing Worker calls `run(program, inputs, env)`. The host makes one call at a time and starts the program again with the same inputs, a fixed time and all replies. Replies travel as WASI environment variables, which inputs cannot set. Requests follow a random mark that changes on every run, so printed text cannot pass for a request. The generated Rust still forbids unsafe code. A run can make 20 calls. Modules without a Worker version stop the build with the usual target error.

`tests/worker_calls.mjs` builds the [three examples](examples/worker-calls/) and checks replies, missing secrets, forged text, single delivery, parallel runs and limits against a local server. The examples also ran under Wrangler 4.176.0 on this computer. Real applications were not changed. Streams and WebSockets are still open. [language.blastospec](spec/language.blastospec) revision 16 adds the rule for owner review. No website or package was published.

## Stripe billing calls and safe retries

Source preview. `blasto:stripe` gains 24 calls for saved cards, checkout, subscriptions, the billing portal, invoices, transfers and card readers, with `idempotencyKey`, `account` and `apiVersion` options. It also fixes a retry problem. A payment or refund that got no reply was sent up to three times without an `Idempotency-Key`, which could charge a customer twice. Now a POST without a key is sent once unless the program sets `maxRetries`. Local mock servers cover each path and both retry cases on native and Worker builds. No call reached Stripe. See [the guide](docs/language/services.md#charge-a-customer-once). [language.blastospec](spec/language.blastospec) revision 15 lists the calls. No website or package was published.

## Twilio calls, numbers and sign-in codes

Source preview. `blasto:twilio` gains 14 calls for picture messages, phone calls, phone numbers, messaging services and Twilio Verify. Paths were checked against Twilio's API reference. It also fixes a retry problem. A text that got no reply was sent up to three times. Now a call that sends or changes something runs once unless the program sets `maxRetries`. Local mock servers cover each path. No call reached Twilio. A2P registration and messages with several pictures still need lists in form fields. See [the guide](docs/language/services.md#every-twilio-call). [language.blastospec](spec/language.blastospec) revision 14 lists the calls. No website or package was published.

## Sign-in tokens and webhook codes

Source preview. `blasto:crypto` gains `verifyJwt` and `signJwt` for RS256, ES256 and Ed25519, and `hmacSha1` and `verifyHmacSha1` for services such as Twilio. Both HMAC checks now accept base64 as well as hex. `verifyJwt` always needs an issuer and an audience, refuses shared-secret and unsigned tokens, and refuses a token without an end time. Native builds use `ring`. Workers use Web Crypto. `tests/stdlib_crypto.mjs` runs the same calls on both and compares them with Node, including forged and expired tokens. Keys still come only from named variables, and no real service was contacted. `verifyJwt` does not download or cache keys and does not check a nonce. See [the guide](docs/language/crypto.md#check-a-sign-in-token). [language.blastospec](spec/language.blastospec) revision 13 lists the calls. No website or package was published.

## Find and rename helpers in the editor

After 0.8.0 [Find All References](editors/vscode/README.md) follows calls and imports across open files. Rename checks the proposed changes to a plain private helper in an entry file. Tests cover callbacks, shadowing, UTF-16 positions, versioned documents and conflicting names. Renaming public names and working with Rust projects still need manual review.

The [pickup ticket](examples/calendar-money/README.md) calls `multiplyDecimal` in a file that can stay closed. Reference lookup now checks the resolved modules of open programs, including transitive imports. It reports each file once, keeps import and call offsets relative to that file and uses a cache-only package session. The [editor tests](tests/lsp.rs) cover two entry files, a shared dependency, edits in memory, UTF-16 positions after an emoji and a missing package pin. Unrelated files stay outside the search.

## Format a source file without overwriting it

The [formatter and layout checks](docs/language/cli.md#format-a-file-and-check-its-layout) share a whitespace pass with the language server. Tests cover CRLF, template whitespace, escaped quotes, unbalanced input, idempotence, tabs, UTF-16 positions and an unchanged input file. More lint rules and embedded Rust formatting remain open.

## Editor lookups, coverage settings and review tests

Daily review of the project map, editor symbols, arithmetic fix hook and BlastoSpec coverage. Hover and go to definition now use the full namespaced name, so `cart.total` and `cart.tax` stay distinct. If that full name is not a helper, the editor still looks up the name under the cursor, so `Light` in `Light.Red` finds the enum. A half-written declaration such as `function (` no longer hides the functions below it. The editor can also open a function imported from a `pkg:` package. A broken `blastospec.enforcement.json` or an invalid `BLASTOSPEC_*` override now fails the coverage check instead of dropping a required check back to warn. New tests cover those cases and the remaining arithmetic crash reasons. See [BlastoSpec enforcement](docs/blastospec-enforcement.md) and the [CLI guide](docs/language/cli.md). This checkout has no website folder. No package was published.

## Required BlastoSpec coverage

`coverage_check` and `require_spec` are now `required`, so a gap fails the GitHub, Bitbucket and Origin builds. The scan also reads `.blasto` files for `@GET` routes, path comparisons, match arms, prefixes, help text and screens. It found two routes missing from the spec, `GET /` and `GET /total`, in the starters that `blasto new --template` creates. [language.blastospec](spec/language.blastospec) revision 12 lists them for owner review. Programs under `examples` and `tests` are still skipped. See [BlastoSpec enforcement](docs/blastospec-enforcement.md). No compiler, website or package change.

## Restore only pinned package versions

The [locked package option](docs/language/packages.md#keep-dependency-versions-fixed) permits a cold cache while keeping the lockfile unchanged. Local Git mirror tests check missing pins, missing cached files, imports from other modules and new subpaths. This option covers Blasto packages. It leaves Rust dependency resolution unchanged.

## Package loading fixes and import tests

Daily review of module loading and pkg: packages. A pinned package now restores its recorded commit even after its branch or tag is deleted. A changed cache copy is checked against a fresh checkout before it is pinned. Only a top-level or [package] entry in blasto.toml selects the package entry. Package git commands ignore repository variables set by git hooks and use their own index, and checkouts keep committed line endings. A warm cache no longer resolves a branch deleted upstream. Programs without package imports no longer fail on an invalid blasto.lock or cache setting. An entry named main.blasto inside src finds the project lockfile. An empty or relative XDG_CACHE_HOME is ignored. A wildcard import from a blasto: module now says only rust: accepts it. New tests cover these fixes and add coverage for import limits, diagnostics, lockfiles, package limits, subpaths and links. Full cargo test and BlastoSpec coverage passed locally.

## Unified Windows and Mac certificate signing

Windows signing still uses Azure Artifact Signing with GitHub OIDC, SHA256 digests and the Microsoft timestamp service. `AZURE_SIGNER_NAME` is optional: if it is set, the publisher must match; if it is unset, the signed file must show a non-empty publisher. Every signed EXE and MSI is checked with `Get-AuthenticodeSignature`. Mac signing reads only `MACOS_CERTIFICATE_P12`, `MACOS_CERTIFICATE_PASSWORD` and `APPLE_API_KEY_P8`, plus `APPLE_API_KEY_ID`, `APPLE_API_ISSUER_ID` and `APPLE_TEAM_ID`. The older Apple certificate secret names are gone. The Mac job signs with the hardened runtime, notarizes with `notarytool` and verifies with `codesign --verify --deep --strict`. A bare compiler uses an online notarization check. An `.app`, `.dmg` or `.pkg` would be stapled and assessed with Gatekeeper. Linux GPG signing is unchanged. The `blasto-windows-signing`, `blasto-mac-signing` and `blasto-linux-signing` environments stay in place. Release tags and release builds fail closed and name any missing setting. Pull request and CI builds stay unsigned. See the [signing guide](docs/CODE_SIGNING.md). Nothing was published.

## Standard release signing names and fail-closed publishes

Windows signing still uses Azure Artifact Signing and the existing `AZURE_*` settings. Mac signing now reads `MACOS_CERTIFICATE_P12` and `MACOS_CERTIFICATE_PASSWORD`, with a fallback to the older `APPLE_CERTIFICATE_*` names. Linux signing writes a `.asc` file for the archive, the extracted compiler, and `SHA256SUMS`, then publishes `blasto-release-key.asc` and checks every signature against `LINUX_GPG_FINGERPRINT`. Publishing GitHub or npm files now requires signing. A missing credential stops the run. Pull request builds still pass without signing secrets. See the [signing guide](docs/CODE_SIGNING.md). Nothing was published.

## Blasto 0.8.0 presentation and project links

The README, goals and plan describe Vibe as available by invitation. The README and goals link to Blasto OS, which is in development with no release date set. The repository had only the PDF, so the rebuilt 21-slide deck uses the tour example throughout. All three bookings returned the expected counts on native and WASI with the 0.8.0 source build. Both saved tour reports matched the spec. These checks ran directly because the sandbox blocked the Node test runner. The edited files and extracted slide text contain no em dashes. No website or package was published.

## Third-party mock servers and sandbox probes

The remaining REST modules now compile and run against a local mock server in `tests/stdlib_third_party.rs`. The Google Cloud, Azure, DigitalOcean, Bunny, Dropbox, Drive and Memcached modules build with their real packages in `tests/stdlib_sdk_mock.rs` and talk to a local server. A native program can point those modules at `http://127.0.0.1`. Local Google Cloud calls send `Authorization: Bearer local-token`. Production still uses the usual HTTPS addresses. The [sandbox guide](docs/live-sandbox-testing.md) adds read-only live probes. A missing setting skips that service. An empty setting fails. Write-only modules are checked and skip the live write. The live workflow runs by hand or once a night and stays green when only some secrets are set. This checkout has no `website/` directory. No live site or package was published.

## Keep a private copy of a local compiler

The [per-user helper](packaging/user-install/README.md) accepts trusted Linux x86-64, Windows x64 and Apple silicon builds. It checks the local receipt before an upgrade or removal. Linux copies only the file contents with mode `0700`. All 26 fixture tests passed on Linux, including invalid headers, interruption, locks, links and unrelated files.

In a temporary Linux home, the helper installed a local debug build and upgraded to a different release build. Each copy matched the expected digest, printed its version and ran the pickup ticket for USD 3.63. Removal left the unrelated file in place.

The [repeatable upgrade test](packaging/user-install/test-builds.py) now checks both installed copies against their original builds and runs the [market program](examples/market/main.blasto). On Linux each returned 375 cents for three bags. Identical inputs were rejected to avoid skipping the upgrade. All 26 fixture tests passed again. The existing native build jobs include both checks. Native Windows and macOS results are still needed.

## Windows desktop test timeout

The Windows `desktop` test failed with socket error 10060 because the first `/api/metrics` request waited on PowerShell `Get-CimInstance` for uptime. Passing Windows runs spent about 4 seconds in that first server session, and the test only waits 5 seconds for a reply. Linux and macOS finished the same session in under 100 ms. The desktop app now reads uptime with `sysinfo`, accepts `--port 0`, and prints the bound address. The offline test waits for that line instead of opening a silent TCP probe. This checkout has no website folder. No live site or package was published.

## Public docs cleanup

Dead `https://blasto.dev/docs/` links now point at the live [language guide](https://blasto.dev/blasto/guide/). Coding-agent pages use [llms.txt](https://blasto.dev/llms.txt) or [guide.md](https://blasto.dev/blasto/guide.md). The extra `llms-*.txt` files on blasto.dev return 404. Install notes name 0.7.0 after checking GitHub, npm, crates.io, Docker and Homebrew. WinGet still does not list Blasto, so Windows installs keep the signed MSI. Public pages no longer name private repositories or internal Node setup. Frozen study files under `benchmarks/open-model/` were left unchanged. No live site or package was published.

## External package imports

A source build can import a reusable `.blasto` library with `pkg:owner/repo@v1`. `blasto:` stays reserved for compiler modules, and `rust:` stays reserved for crates. The compiler checks every part of a `pkg:` path before it touches a cache folder, git or a URL. It pins the commit and a content hash in `blasto.lock`. A later fetch uses `FETCH_HEAD`, so a cached branch follows the new commit. Cache checkouts use a unique staging folder. The offline SDK loads a complete cached package and refuses to restore a missing checkout. The editor keeps unsaved local files and can follow a `pkg:` import from a local dependency. Those editor tests use the same encoded `file:` URIs on Windows and Linux. When a local file is read from disk, the editor canonicalizes the entry folder first so Windows `\\?\` paths still load. `blasto.toml` accepts quoted entry names and inline comments. Later builds can reuse the cache offline. The same package source is compiled for native programs and Cloudflare Workers. `cargo test` checks the Worker program and builds the Worker when `wasm32-wasip1` is already installed. Linux CI builds that Worker after it adds the target. Tests use a local git mirror and do not call GitHub. This checkout has no `website/` directory. No live site or package was published.

## Instructions after the website move

The website source left this repository in PR #277. `AGENTS.md`, `CLAUDE.md` and the pull request template still told contributors to edit `website/home.blasto` and run `node website/build-docs.mjs`. They now point to the website repository and to `python3 scripts/generate-docs.py`, which builds `docs/generated/`. `ai/job_016.mjs` reads the growth build spec from `spec/website/` again and passes. The tour comparison in the [assistant guide](ai/README.md#which-tour-build-missed-a-seat) copies the `.blastospec` reports the checker expects. The [Homebrew guide](packaging/homebrew/README.md) names 0.7.0, the version the formula pins.

The Cargo, npm, Windows and SDK guides now name 0.7.0 after checking GitHub, npm, crates.io, Docker and Homebrew. WinGet still does not list Blasto, so Windows installs keep the signed MSI. Older notes here and in `docs/handoffs/` may still mention `website/` paths from before the site moved. Specs that remain in this repository now live under `spec/website/`. Public pages are on https://blasto.dev/. Nothing was published.

## Complete CLI and library reference dumps

`blasto doc --cli --json` and the `commands` list in `blasto doc --reference --json` now export every help command, including spec, d1, map, serve, repair tools, `--licenses`, `--help` and `--version`. Each command keeps `command` and `summary` and adds `category`, `flags` and runnable `examples`. Stdlib modules, builtins and error codes include a non-empty summary or description and an example. Unit and catalog tests fail if a help command, stdlib function or example is missing. This checkout has no `website/` directory. Generated docs are rebuilt from the compiler. No live site or package was published.

## Try expressions in a terminal

The [local REPL](playground/README.md#try-an-expression-in-a-terminal) checks saved source with the same compiler and execution limits as the local browser playground. Tests cover multi-line helpers, tests, printed results, undo, invalid declarations and oversized input. The session repeats saved statements when it runs. It has no persistent heap.

## Preview a layout change in the playground

The [local playground](playground/README.md) can run the two source preview commands `fmt` and `lint`. The editor keeps the original text while Output shows the formatted copy or a line to fix. [Local checks](tests/playground.mjs) cover Unicode, invalid syntax, a clean copy, the command list and cross-origin rejection. The existing process and size limits still apply.

## Starter projects and local playground

Based on `889bb2b`. The six starters ship inside the CLI. Plain `new` still writes Hello and refuses an existing directory. The Worker uses a fresh build directory. The CGI starter prints an HTML response as a native executable and returns HTML inside JSON through the route adapter.

The Node playground runs trusted code on loopback with the user's permissions. Temporary directories and time and size limits do not isolate programs from files, credentials or the network. The browser streams output as it arrives. API clients receive one JSON result by default.

- Clippy passed with warnings denied. All 116 CLI, two catalog and two starter integration tests passed. Every starter passed check and test outside the checkout. Cargo listed all seven embedded files for packaging.
- Checked both cafe routes, built the Worker and CGI adapter, ran the HTML executable and verified the scheduled log with and without a configured task. Chromium ran all three commands for five presets at widths of 390 and 1360 pixels. A timed process stopped at the ten-second limit and its directory was removed.
- Generated docs and checked freshness. BlastoSpec coverage passed locally with sibling comparisons skipped. The extension is in PR #335. This checkout has no website directory. No live deployment, package publication or remote review.

## Compiler hardening and sandbox checks

The seeded [compiler suite](tests/compiler_fuzz.rs) checks 1,000 distinct mutations of five examples, the five originals, 24 integer boundaries and 31 malformed or deeply nested inputs. Each runs through `check --json` in a separate process. No input caused a compiler panic, stack overflow or internal error. [Diagnostic tests](tests/error_messages.rs) check source positions and local hints for imports, function signatures, calls, templates, punctuation and unsupported targets.

All 129 tests in the CLI, documentation catalog, compiler fuzz, error message and sandbox suites passed. The syntax suite passed 41 native and WASI programs and 88 expected rejections. Generated docs were current. BlastoSpec coverage passed in warning mode with sibling repositories unavailable.

The [sandbox guide](docs/live-sandbox-testing.md) explains how to verify six read-only calls. All programs passed offline checks. A synthetic non-test Stripe key was rejected. Live responses still need verification with sandbox credentials. Nothing was published.

The Windows debug build overflowed its 1 MiB main-thread stack on 4,096 nested parentheses, so `malformed_and_deep_inputs` failed there. The CLI now runs on a thread with a 16 MiB stack. With a 512 KiB main stack on Linux, the debug CLI reports `expression too complex` for that input. The compiler fuzz, error message, sandbox and CLI unit tests passed.

## Phase 1C native apps

[blastokit](examples/apps/devtools-cli/) searches files, converts data and saves links. [Blasto Desktop](examples/apps/desktop-app/) shows local system details and stores notes in the working folder. The dashboard uses a loopback server and the system browser. A single server serializes note edits and replaces the saved file only after writing a new copy.

- Started at `b87a827`. Checked the project handoffs and open heads #328, #329 and #330. The format imports use the standard library alias patch and tests from #330 (`ba9f27b`). Typed guards now check the result of a module call, including bytes and booleans. A constant true loop emits Rust `loop` and keeps the iteration budget.
- `readBytes` and `sha256Bytes` handle binary files up to 1 MiB. A zero byte and an invalid UTF-8 byte gave the same SHA-256 result in the native app and the Worker host function.
- Desktop targets now reach Cargo for Rust crates and native modules. The compiler looks for the executable in the target's folder with its platform suffix. Native Linux and explicit Linux builds ran here. The Windows and macOS paths have compiler tests. Running on those systems and opening the bundle in Finder remain to be checked.
- The [offline tests](tests/example_apps_phase1c.rs) passed with cached crates. CI fetches those crates before testing. The Linux browser checks passed at widths of 360 and 1200 pixels. The macOS launcher script used a temporary home and a simulated browser opener on Linux.
- Compiler unit tests, core modules, crypto, formats, Rust interop, formatting and focused Clippy passed. Syntax passed for 41 programs on native and WASI and 88 rejected inputs. Regenerated and checked the docs. The coverage script passed with no sibling repositories supplied. The separate operation checker cannot read the v5 language service spec, which already exceeded its 64 KiB limit. All-target Clippy on the installed toolchain flagged existing parallel, HTTP, compression and SQL code.
- Reviewed the goals, plan, examples and packaging guides. The apps require a source checkout. This checkout has no website folder. No website, package or release was published.

## Phase 1A web apps

Reviewed the handoffs at 4048ebd and checked the file lists of open PRs 326 and 327 for handoff changes. The [Worker](examples/apps/cloudflare-worker-api/) makes dated cafe labels. Local Wrangler returned HTTP 500 until the shared WASI host supplied the clock import required by the generated module. The [guestbook](examples/apps/cgi-guestbook/) uses a new native `blasto:cgi` form reader. A route-free CGI program that calls it can use environment variables and files and print its own HTML. Existing JSON routes keep their GET and body checks.

[Integration tests](tests/example_apps_phase1a.rs) check both programs, run their inline tests, build both hosts, decode a label and exercise escaped, persistent and rejected submissions. Worker doctor, local Wrangler and its deploy dry run, Python CGI, the native and WASI syntax suite, server and CGI tests, compiler and catalog tests, generated reference and local BlastoSpec checks passed. The coverage script skipped the sibling repository check. This checkout lacks the website directory. Apache, nginx and lighttpd setup remains untested. Use a small trusted guestbook until writes are serialized and abuse controls are in place. No deployment or publication.
## Pause a small native program

The [debugger](tools/debugger/README.md) checks each stop against Rust emitted by the compiler. It adds pauses only in a temporary native build. Five checks cover repeated breakpoints, stepping, values, program output, checked arithmetic and unsupported inputs. The debugger relies on the current output format. Stack views and imported modules remain open.

## Trace and time the market API

The [market gateway](examples/observed-api/README.md) logs a route and trace ID, leaving out the raw query and client details. The local recorder received two test traces. Eight Node checks passed. A separate benchmark verified 8,000 direct server replies. Each thread count led in two of four pairs on the shared host. Repeat under stable load before drawing a performance conclusion.

## Count native allocations

The [standalone allocation driver](benchmarks/allocations/README.md) wraps the system allocator in a separate benchmark executable. Three instrumented runs matched the release output and three failures produced no report. On Linux x86-64, the guest example requested 9,605 bytes for three names and 127,992 bytes for 601 names. These toolchain-specific samples include I/O. Per-expression attribution remains open.

## Watch a local program

The [market example](docs/language/cli.md#watch-a-wasi-command) can rebuild a WASI command after a save. One watch session keeps the same target and reuses its private Rust cache. The default stays native. The [watch tests](tests/watch.mjs) exercise both targets with changed and unchanged imports, missing files, type errors and recovery. They verify that a native filesystem call fails on WASI, that fixing the source restores a runnable Wasm file and that invalid target options fail before watching. The watcher does not execute the output.

The [watch command](docs/language/cli.md#rebuild-after-a-save) compares local module contents and keeps a Rust incremental cache in a private temporary folder. The [save test](tests/watch.mjs) ran each new binary, recovered after deletion and type errors, skipped unchanged inputs and confirmed cleanup on Enter. A filesystem regression repeats a write and read across saves to check native library linking. This first version excludes package and Rust imports. Forced termination can leave the temporary directory behind.

## Editor preview

Based on main at `889bb2b`. Checked the Blasto, Spec and AI handoffs and open PR heads. The [VS Code and Cursor extension](editors/vscode/) starts `blasto lsp` over stdio. It sends full documents. The server checks buffers with the project map frontend and strict spec reader, uses UTF-16 positions and reads all 110 modules from the compiler catalog. It never runs the program. A small scanner handles navigation while code is incomplete and catches simple literal type mismatches. Use `blasto check` for type errors that require Rust. Spec syntax errors point to the JSON error location. Schema errors appear at the start of the document.

- All 116 CLI, two catalog and two stdio tests passed. A separate JSON-RPC client checked the market example’s on-disk definition and valid, incomplete and duplicate-key specs.
- The debug CLI passed 41 native and WASI programs and 88 expected rejections with Node 22. Documentation regeneration and the bundle check passed. BlastoSpec coverage passed in warning mode with sibling checks skipped.
- All six extension JSON files and JavaScript syntax passed. Packaged and checked the VSIX archive. A desktop editor smoke test remains. The website directory was absent. No publication or deployment.

## Local chat and weather apps

Built from `b87a827`. [Common Room](examples/apps/realtime-chat/) polls every 1.5 seconds and saves 50 messages per room. [Weather desk](examples/apps/weather-app/) shares one ten-minute cache between the terminal and dashboard. Both use Rust interop for loopback HTTP because the built-in server accepts GET and returns JSON only. Run these examples with trusted local users. Chat tokens expire on restart and display names are public.

Chat imports `get` from both `blasto:sync` and `blasto:env`. The parser now accepts `get as envGet` for a standard library function. It checks the original name against the catalog and checks the local name for collisions. Local files and named Rust imports keep their existing rules.

- All 19 inline tests and both `example_apps_phase1b` tests passed with Cargo offline after fetching dependencies. The native CI job fetches the app crates before testing. The tests use temporary directories, loopback servers and sample or cached weather.
- Chromium checks passed for two chat tabs, room switching and weather unit changes on phone and desktop layouts. Live Open-Meteo lookups and cache reuse worked.
- Module, core library, crypto and HTTP suites passed. Syntax checks passed for 41 native and WASI programs and 88 rejected inputs. Regenerating the documentation bundle produced no changes.
- BlastoSpec coverage passed without sibling repositories. The separate `spec check` command rejects the language reference because it already exceeded 64 KiB on the base branch. The website directory is absent from this checkout. No deployment or release.

## Mail, shops and office modules

The source preview adds REST modules for Gmail, Google Docs, Sheets, Slides, Calendar and Contacts, Outlook, OneDrive, Teams, Microsoft Calendar, Fastmail, Shopify, WooCommerce, Square, PayPal, Amazon, X, Meta, LinkedIn, YouTube, TikTok, Reddit, Airtable, Asana, Jira, ClickUp, Trello, Calendly and DocuSign. Native programs and Workers send the same HTTPS calls. `urlEnv` can point at `http://127.0.0.1` for tests.

`blasto:gmail`, `blasto:outlook` and `blasto:fastmail` cover inbox search, full messages, attachments, drafts, send, labels, read state, archive, trash and delete. `blasto:imap` does those mailbox jobs on a native server. `blasto:smtp` sends a message, a reply or a forward, including attachments. IMAP and SMTP stay native. Tokens stay in environment variables. `blasto doc --stdlib` lists these modules with the rest of the library. See the [standard library](docs/language/stdlib.md) and [language.blastospec](spec/language.blastospec). Nothing was published.

## Hybrid SDK modules

The source preview adds REST modules for Apple, finance, support, shipping, media, maps and weather. Each module sends its calls through [`blasto:http`](docs/language/http.md), so a native program and a Cloudflare Worker share one client. Keys stay in environment variables. A `*_BASE_URL` variable can point a module at a mock server. See [web service modules](docs/language/sdks.md).

- Importing one of these modules also loads `blasto:http` and `blasto:env`.
- A status outside 200 to 299 becomes JSON with `ok` false, the status and a short code.
- `blasto:elevenlabs` `textToSpeech` returns the audio as base64.
- Unit tests stay offline. [Mock server tests](tests/stdlib_sdks_mock.rs) compile each module against `127.0.0.1`. Nothing was published.

## Nested values, more methods and file formats

The source preview lets [records, lists, maps, sets and enums hold each other](docs/language/types.md#put-records-and-lists-inside-each-other). It adds [list](docs/language/syntax.md#sort-group-and-pair-a-list) and [text](docs/language/syntax.md#tidy-search-and-line-up-text) methods, and [`blasto:csv`](docs/language/core-modules.md#spreadsheets), [`blasto:yaml`](docs/language/core-modules.md#settings-in-yaml) and [`blasto:toml`](docs/language/core-modules.md#settings-in-toml). No package was added.

- A list or a map inside another value owns its contents. Reading one gives a view, and changing one means replacing it, so two names never share a value that can change. In 99 existing programs only the shared support code changed. The code for the programs themselves stayed the same.
- `JSON.parse` names the place of a bad value with field names and positions only. An inner list has the limits of any list.
- `sort`, `reverse` and the other new list methods return a copy. Using one as a statement is an error, since JavaScript would change the list.
- `indexOf` needs a fallback instead of returning `-1`, like `find`. `chars()` still returns a count, because programs already use it that way. `contains`, `toLower`, `toUpper`, `any` and `all` are second names for existing methods. A helper with a dotted name such as `menu.sort` still wins over a new method.
- The three format modules turn text into JSON text, so `JSON.parse` checks the types. They are plain Rust without a host, so they also run in tests, in browser and CGI builds and with `--target`. YAML covers what JSON can hold and rejects anchors, aliases and tags.
- A helper still cannot return a bare list, and an interface still cannot contain itself. Repair and generation refuse files with nested values.

[Nested values](tests/nested_types.rs), [methods](tests/list_text_methods.rs) and [formats](tests/stdlib_formats.rs) have their own tests, which also compile the generated Rust with warnings as errors. The TOML reader agreed with Python's `tomllib` on 180,000 changed files, about 12,500 of them valid. The CSV module agreed with Python's `csv`. Text written by the YAML and TOML writers was read back correctly by PyYAML and `tomllib`. The YAML reader differs from PyYAML where YAML 1.2 differs from 1.1, and where it rejects the features above. The WASI tests ran on Node 20 with the check for Node 22 turned off. No Worker was deployed. Nothing was published.

## Phase 2 SDKs

The source preview adds dedicated modules for PostgreSQL, MySQL, Kafka, RabbitMQ, SQS, Supabase, Firebase, Auth0, Clerk, S3, R2, Datadog, Sentry and PagerDuty. Native programs use sqlx, rskafka, lapin, the AWS SDK or reqwest. Workers use REST or an R2 binding, so those native crates stay out of the Worker build. [`blasto:mongodb`](docs/language/mongodb.md) now works in a Worker through `MONGODB_REST_URL`. [`blasto:redis`](docs/language/redis.md) was already complete and was left as it is. Keys and addresses come from environment variables. Local tests may use `http://127.0.0.1`. Nothing was published.

## Service modules for payments, messages and AI

The source preview adds REST modules for Stripe, Slack, Twilio, SendGrid, Resend, Discord, OpenAI, Anthropic, xAI, GitHub, Linear, Notion, HubSpot and Salesforce. They share one HTTP transport, so a native program uses `reqwest` and a Worker uses `fetch`. Keys stay in environment variables. `baseUrlEnv` points a call at a local test server. See [payments, messages and other services](docs/language/services.md) and [language.blastospec](spec/language.blastospec).

[Mock server tests](tests/stdlib_rest.rs) compile programs with the `reqwest` stand-in and call each module on `127.0.0.1`. A [Worker test](tests/stdlib_rest_worker.mjs) does the same through a Worker build. `blasto doc --stdlib` lists every service function, and `python3 scripts/generate-docs.py` writes those modules into `docs/generated/`. Nothing was published.

## Generated language reference

The source preview adds `blasto doc --stdlib`, `--cli`, `--errors` and `--reference`. Those dumps read the builtin table, the `blasto:*` registry, CLI help and JSON error codes. `python3 scripts/generate-docs.py` writes `docs/generated/` with Markdown, HTML, `llms.txt`, `llms-full.txt` and per-module JSON. CI rebuilds the bundle, runs [examples/docs](examples/docs/) and fails if the committed files drift. The website still publishes from its own repository. A merge to `main` uploads the `blasto-docs` artifact and skips the website dispatch when `WEBSITE_DISPATCH_TOKEN` is unset. Nothing was published.

After `#317` added `docs/language/spec-ask.md`, the committed `llms.txt` was stale and the Documentation job on `main` failed. This rebuild lists that guide and adds `spec describe` and `spec ask` to the CLI catalog.

## Documentation links and Worker Rust checks

The README now opens the [language guide](docs/language/) and the live [Blasto page](https://blasto.dev/blasto/) anchors. Broken `https://blasto.dev/docs/` links in the README and `docs/language/` now point at the matching local chapters. The [SDK guide](docs/language/sdk.md) still names the verified 0.5.0 artifact and does not invent a 0.6.0 download.

A Worker build now inspects inline `rust { ... }` blocks. It rejects `std::fs`, `std::net`, `std::process`, `std::thread`, `std::os` and the matching file, socket and process types, and it still allows a calculation. Comments and string literals are skipped. See [Where Rust works](docs/language/rust-interop.md#where-rust-works), the [Worker guide](docs/language/worker.md) and [language.blastospec](spec/language.blastospec).

## Language and type foundations

The source preview adds [`float`, `bytes`, `Map`, `Set`, `enum` with `match`, and type parameters](docs/language/types.md). `blasto:crypto` gains [`base64UrlEncode` and `base64UrlDecode`](docs/language/crypto.md#function-reference). No package was added to the compiler.

- A `float` is a plain Rust `f64`. Every operation is checked, so infinity and `NaN` stop the program instead of spreading. Inferred Rust float results now use the same finite check as `rust(float)`, so negative zero becomes zero before printing or JSON encoding. `float(n)` fails when a whole number has no exact float, including the largest 128-bit literal.
- The parser checks that a `match` handles every case, so the message names the missing one. Rust checks the types as before.
- Maps and sets use sorted Rust trees and the limits of growable lists. The order differs from JavaScript, but it is the same on every target.
- The [nested tests](tests/nested_types.rs) check canonical JSON keys and the 1,024-entry limit for maps and sets inside other values.
- `float`, `bytes`, `enum`, `match` and `new` are not reserved, so programs that use them as names keep working. `Bytes` is now reserved before a dot, like `Math`.
- A program that uses none of this keeps its generated code. Repair and generation refuse files that use it.
- `@GET` routes and browser calls still take and return only the old types. They can use the new ones inside.

The types and modules audit passed the binary tests, six integration suites, BlastoSpec checks and native and WASI syntax cases. Both targets printed `0 [0] true` for inferred negative zero, its JSON list and its comparison with zero. Cross-repository checks need sibling checkouts.

[Integration tests](tests/phase0_types.rs) build and run each feature and check the rejected programs. The [syntax cases](verification/syntax/v2.json) also run on WASI. The Worker version of the new crypto calls ran in Node, not in Cloudflare. A standalone server that uses these types was not built, since that needs a download. Nothing was published.

## Send files, try again and save together

The source preview extends [`blasto:http`](docs/language/http.md) with whole replies, base64 files, forms, retries and redirects. [`blasto:sql`](docs/language/sql.md) gains `transaction` and reads more kinds of columns. Existing HTTP calls keep their inputs, results and defaults.

- Retries and redirects are off until a program asks for them. Keys never follow a redirect to another site, and stay dropped if that site sends the call back. `reqwest` only does this for its own list of headers, so the module follows redirects itself.
- `timeoutMs` covers every try and wait. A server keeps its limit of 4 seconds.
- A transaction is one call with a list of statements. Calls share no connection, and a Worker restarts the program after each reply, so `begin` and `commit` as separate calls could not work.
- `blasto:sql` now uses the PostgreSQL, MySQL and SQLite drivers of `sqlx` directly. Its shared `Any` driver rejects dates, `NUMERIC`, `UUID` and SQLite `BOOLEAN`. A BLOB is now always base64. Before, one that held UTF-8 came back as text.
- `sqlx` cannot tell MySQL text with a `_bin` collation from bytes. The guide shows the cast.

[Mock server tests](tests/stdlib_mock_server.rs) run compiled programs against servers on `127.0.0.1`. By default a stand-in replaces `reqwest`, because `cargo test --offline` cannot download it. The ignored tests passed on Linux with real `reqwest`, SQLite and the AWS SDK. A [Worker test](tests/stdlib_worker.mjs) passed in Node with SQLite in place of D1. Column types, `null` values and transactions were also checked by hand on local PostgreSQL 17 and MariaDB 11.8. MySQL itself, live D1 and the ignored tests on macOS and Windows have not been run. Of the cloud and file modules, only `blasto:aws` accepts a local address, through `AWS_ENDPOINT_URL`. Nothing was published.

## Run programs and share values

The source preview adds [`blasto:process`](docs/language/core-modules.md#other-programs) and [`blasto:sync`](docs/language/core-modules.md#shared-values) to the core modules. Both use only Rust's standard library and work in native programs and servers.

- `run` starts a program directly, never through a shell. It refuses Windows batch files, which need one. Each output stops at 1 MiB. In a server, `run` stops the other program after 4 seconds.
- `exit` works only in a command-line program. In a server it fails like any other call, since one visit could otherwise stop the server for everyone.
- `blasto:sync` keeps text in one store behind a lock, with up to 10,000 names. It has no Worker version, since copies of a Worker share no memory.
- Tests stay offline. A test cannot start a program or depend on a value that another test saved.

The code was reviewed by reading only. Formatting, Clippy and all tests still need to pass in CI. Nothing was published.

## Sign packages as a build option

The [build](.github/workflows/build.yml) workflow can sign on a manual run on `main`. Pull request and CI builds stay unsigned. Release tags fail closed. See the [setup guide](docs/CODE_SIGNING.md).

- A signed build first checks the owner, `main` and every required setting for all three platforms. A missing setting stops it by name before anything is signed. Each signing script repeats its own check.
- Each platform has a protected environment, so a job sees only its own credentials. Windows reuses the existing Azure Artifact Signing workflow without changes.
- GPG runs last because it signs the final `SHA256SUMS`, including the MSI. A signed release publishes those exact files.
- Mac downloads stay as `.tar.gz` files. Apple cannot staple a ticket to a bare executable, so the first check needs a connection. A stapled `.pkg` would need a separate Developer ID Installer certificate.

[Offline tests](packaging/signing/test.sh) sign with a temporary GPG key on Linux CI. They reject missing settings, a wrong fingerprint and a changed file. Real Apple, GPG and Azure credentials have not been used with this option. Run a signed rehearsal before the first signed release. Nothing was published.

## Run the queue with Blasto Node

The [Node guide](docs/blasto-node.md) now points to the public Node overview and no longer documents private queue settings. The benchmark guides now link to `blastoinc/blasto`. Current prompt
checksums changed with the link. [Archive checks](benchmarks/open-model/archive_prompts.py)
restore the original link in memory to verify past runs against their saved hashes.

The offline queue and benchmark tests passed. No live queue or model ran.
Checking the old command alias still requires Blasto Core.

## Option 2 hosting guidance

Reviewed the Worker and Docker examples, v5 contracts and project handoffs at main `1e7c204`. The [hosting plan](docs/self-hosting.md) adds no schema or runtime changes. Static review covered links and licensing scope. Implementation and cross-host checks remain open. The website lives separately.

## Check pull requests across hosts

The [optional Python adapter](.github/scripts/vcs_provider.py) defaults to GitHub for an owner and repository name. A Git URL selects the host, and an explicit provider overrides it. Pass a bearer token directly to the client. The four repository bindings assume matching names under `blastoinc`. Existing GitHub setup and repair tools keep their own settings.

[Bitbucket Pipelines](bitbucket-pipelines.yml) and [Origin CI](origin.ci.ts) share the Linux build and tests. The [Origin manifest](.origin/actions.yml) lists the adapter operations. Origin lists checks by commit and can request a rerun of an eligible check. Cancel from the CI page. Origin supports merge and squash, and a merge may include earlier pull requests in a stack. On Bitbucket an open pull request alone leaves mergeability unknown. No job merges or publishes.

Nine mocked adapter tests, the setup assertions and seven repair PR tests passed locally. Both YAML files parsed and the shell and Origin entry point passed syntax checks. Hosted runs, live API calls and the Rust 1.88 build remain unverified.

## Separate the marketing website

For PR #277, merging `0e7980e` kept all three conflicting files under `website/` deleted. Before this note, the non-website changes matched the patch from `main` exactly. The conflict marker scan, whitespace checks and JavaScript syntax checks passed. GitHub Actions will run the full checks.

The site build and deployment moved out of the compiler workflows. The six rules now sit beside their saved reports in `spec/website/`. The workstream check still builds the tour programs on native and WASI. Local checks cover JavaScript syntax, fixture identity and workflow structure. The full Rust and Node suites await GitHub Actions.

## Run a small batch of local work

The [VM kit](tools/Blasto-VM-Paced/HANDOFF.md#3-check-readiness-and-stop-for-the-owner) stops on a full page of 100 open PRs before filtering stream branches. A simulated GitHub response reproduced the missed stop. The updated test accepted a short page of 99 stream PRs and kept the queue on hold when one of those entries was a coordinator PR. The kit still checks the original runner hashes. The changes in [#248](https://github.com/blastoinc/blasto/pull/248) and [#250](https://github.com/blastoinc/blasto/pull/250) require a separate compatibility review before live use.

The [queue guide](tools/work_queue/README.md#start-with-three-jobs) now reflects [the new limit](https://github.com/blastoinc/blasto/pull/248). The total and each stream accept 0 through 12. A fresh queue still starts with one job overall and six slots per stream. All 21 offline tests passed. A preview listed 100 tasks with four slots per stream. No live jobs ran, so account capacity remains untested.

The [optional queue](tools/work_queue/README.md) lets one person choose how many Blasto, Spec and AI jobs can run at once. A local zero pauses new jobs for that stream. An existing PR or a pause on main still takes priority. The runner exports source copies, keeps candidate patches private and leaves integration to the coordinator.

After copying each job, the runner rechecks protected main and open PRs before reserving a slot. It leaves the local limits lock free during those checks. On Linux with Python 3.13.5, all 20 offline tests passed. Three new tests reproduced the problem before the fix using mock GitHub replies and worker launches. They cover a new main commit or stream PR during copying and a coordinator PR between launches. Remote changes after the final check can still race with a launch.

In an earlier run on Linux with Python 3.12, 17 offline tests passed. These include pausing during setup, recovery after an interrupted settings write and rejecting changes to all existing files, including embedded tests. A separate simulation used fake GitHub and Codex commands to process 100 different tasks with five running at once. It saved 100 reports and patches. A second run submitted zero jobs. The original checkout stayed unchanged. No real sessions ran. This does not establish account capacity, model quality or the result of a live launch. Keep the queue on a dedicated machine because the CLI write sandbox does not isolate reads.

## Follow one business rule from question to repair

With [two full discounts open](ai/README.md#which-reopened-price-comes-first), changing one scenario ID switched the first question in two of four batches. Reversing the files changed none. The [same 12 synthetic preferences](ai/README.md#does-renaming-a-reply-help) gave four wanted questions, six wrong ones and two interruptions each time. Two owners gained their preferred question and two lost it. The shop prompt stayed at 509 UTF-8 bytes. No model ran and no owner decision or selection rule changed.

All eight offline AI suites passed over `80176b3`. An independent replay checked 288 combinations of names, file order, coverage and pauses.

Keeping both names for the second price changed the first question in one of four batches. One owner gained their preferred question and one lost it. One pause hid both names. An independent replay checked 384 combinations of prices, names, pauses and reply order. Next, check what happens when one of the names is already used by a covered example.

When a [reopened price had no saved reply](ai/README.md#what-if-the-reply-for-501-cents-is-missing) in the batch, [asking about rounding](ai/README.md#ask-about-rounding-or-wait) helped four fictional owners, interrupted four and gave four the wrong question. Waiting gave four correct silences and missed eight wanted questions. Restoring the reply under a new name brought back the exact question in all four batches with either choice. The shop prompt stayed at 509 UTF-8 bytes. No model ran or pricing decision changed.

All eight offline AI suites passed over `edc5184`. A separate replay checked 252 combinations of pauses and reply order. Supplying an unreadable path stopped the entire review. Next, reopen two prices at once and check whether renaming a reply changes which question comes first.

After two full discounts were paused, a [third price](ai/README.md#ask-at-a-third-price-or-wait) prompted four wanted reminders, two interruptions and two wrong questions across eight synthetic preferences. Pausing all three prices let the shop ask two wanted questions about other discounts. It missed four reminders, twice in silence and twice with the wrong question. Reopening one earlier price restored its question in all four batches.

The [walkthrough](ai/README.md#reopen-one-of-three-prices) and 192 separate combinations of pauses and reply order passed over `aa3db87`. The shop prompt stayed at 509 UTF-8 bytes. Only the test sees the preferences. No model ran. The owner still decides when to reopen a price. Next, try a missing reply for that price.

The [shop exercise](ai/README.md#would-a-reminder-at-another-price-help) compares ten synthetic preferences. Pausing 100% off one price gave five wanted reminders, three interruptions and two wrong questions. Listing every full discount in the batch avoided all three interruptions but lost all five wanted reminders. The shop stayed quiet three of those times and asked the wrong question twice. The prompt stayed at 509 UTF-8 bytes. No model ran. Each pause still applies only to the exact price and discount the owner lists.

All eight offline AI suites passed over `d4d0b13`. Separate work on the same base checks a missing slot in `remove` and a changed greeting request limit. The guarded removal should still offer a fallback. Stale greetings should leave both cart reports visible.

In the [website comparison](ai/README.md#did-the-second-cart-stop-charging-for-free-items), the second cart corrected a charge for free items. Swapped request numbers skipped the first greeting. Restoring them showed that the failed visit was new. The comparison requires two complete reports for that rule and keeps paths and measured values private. All eight offline AI suites and 256 synthetic comparisons passed over `64a5152`. No model ran or owner decision changed.

Separate work on the same base checks that a new greeting revision skips stale reports without hiding a cart failure. A draft still needs review with `--against`. The Blasto checks cover a failed `set` at the list index and text limits and the guarded `trySet` fallback.

The [two website checks](ai/README.md#check-two-sets-of-carts-and-greetings) show a charge for free items in the first cart and a failed visit in the second greeting. Swapping two request numbers skipped the entire first greeting. Restoring them revealed a failed `override`. All eight offline AI suites passed on the changes over `3587a37`. Both Spec checkers agreed on 81 synthetic groups. The explanation omits paths and reported values. No model ran. Video playback still needs a decision.

In separate checks on the same base, the Spec walkthrough showed that the second cart corrected `free` while the first greeting was stale. The Blasto change pointed to `push` in `addPlum` at line 3, column 11 when the list was full. The `tryPush` fallback still worked. Both Spec suites and 177 focused Blasto tests passed on their respective changes.

The [two restaurant folders](ai/README.md#compare-two-restaurant-folders) show a correction and a new mistake on the same Reserve button. The second sample waits for verification but still shows the button after the link is removed. Its missing confirmation report leaves the first failure visible. The comparison uses both Spec checkers on each folder and keeps paths and private text out of the explanation. All eight offline AI suites and both restaurant tests passed on the changes over `a87d2e3`. Both checkers agreed on 128 separate synthetic groups. No model ran. Link checks, build approvals and booking decisions stay with people.

The [restaurant explanation](ai/README.md#check-all-three-restaurant-rules) now shows Reserve, test builds and table confirmations from one folder check. The sample failed three native examples and skipped all three missing WASI reports. A bad report hides only its own results. All eight offline AI suites and both restaurant tests passed with the changes on base `239eee5`. Both Spec checkers agreed on 81 synthetic groups. No model ran. The explanation cannot verify the destination, approve a build or assign the table.

In the [Reserve comparison](ai/README.md#check-both-reserve-reports), native showed a link before verification and WASI hid a verified link. The explanation names both failures and skips only the target whose report is missing or invalid. All eight offline AI suites and both restaurant tests passed with the changes on base `178d25e`. A separate check covered 529 synthetic pairs. Fresh runs matched all eight Reserve examples. No model ran or link opened. The owner still checks the destination.

The [installation plan](PLAN.md#11-installation-and-package-manager-rollout) now points to the published 0.5.0 release. The local release build created, checked and built the sample project. Running it printed `Hello, Blasto!`. WinGet verification remains separate.

On `165c09f`, [checking both confirmation reports](ai/README.md#check-both-confirmation-reports) identified two failures when neither version confirmed the last table. Correcting one kept the other failure visible. A missing or invalid report skipped only its three examples. All eight offline AI suites passed with the local changes. A separate replay checked 225 pairs with reversed rows and a failed test build. Fresh native and WASI runs matched all six counts. No model ran or booking changed.

In the [restaurant build comparison](ai/README.md#check-both-restaurant-builds-together), native allowed a test build before approval and the WASI report was missing. The explanation names the failed `pending` example and the skipped target. A bad final input withholds only that target’s results. All eight offline AI suites and the restaurant growth test passed on `4ced36b` with the local changes. A separate replay covered 361 pairs without exposing private text. Fresh native and WASI measurements matched all eight build examples, even when a separate confirmation example failed in a copy. No model ran or approval changed.

The Reserve button story asks whether the booking link goes to the right restaurant. Blasto can test whether the button waited for the owner’s check. The owner still has to open the link. The local D1 round trip preserved the document byte for byte, and native and WASI rendered the same page. The blog index and article fit phone and desktop widths.

In the [last table example](ai/README.md#did-anyone-get-a-confirmation), two requests got no confirmation. The offline explanation identified `two` even when both other restaurant reports were missing. Two confirmations withheld the entire report, including an earlier failure. The Reserve and test build failures stayed visible. All eight AI suites passed on the local change over `467e5c4`. A separate replay covered 16 combinations across native and WASI and rejected 48 invalid reports without exposing private text. No model ran or booking changed.

On `2054a58`, the [Reserve example](ai/README.md#did-reserve-appear-too-soon) showed the link before the owner verified it. The explanation identifies the failed `unchecked` example even when the test build report is missing. A missing or stale Reserve report skips all four examples. Both restaurant commands use the same checks on Spec’s results. All eight offline AI suites passed. A separate replay covered 32 combinations across native and WASI and withheld all 34 malformed reports. No model ran or link opened.

The [restaurant test build](ai/README.md#did-the-test-build-wait-for-approval) failed `pending` when a sample allowed a build before owner approval. A missing Reserve report left that failure visible. A stale input in the build report made the whole build unchecked. The explanation uses Spec’s checked IDs and fixed wording. All eight offline AI suites passed. A separate check covered 32 combinations across native and WASI and withheld all 24 malformed cases. No model ran or approval changed.

In the [tour comparison](ai/README.md#which-tour-build-missed-a-seat), both builds missed the same seat on one trip. Only WASI missed a seat on another. The cart and tour explanations now use the same checks on Spec’s failure lists. Changing one wrong count identified a disagreement without hiding either failure. Missing or invalid evidence withheld the comparison. All eight offline AI suites passed. A separate replay checked 125 combinations of results and 24 invalid reports. No counts or paths appeared in the explanation. No model ran or owner decision changed.

In the [cart comparison](ai/README.md#which-cart-still-charges-for-free-items), both reports charged for free items. Spec found no difference between their totals. Checking each failure list exposed the shared mistake and identified the remaining failure after one correction in either order. Missing or invalid evidence withheld the comparison. All eight offline AI suites passed, along with 256 synthetic pairs of reports. The explanation uses fixed wording without totals or paths. No model ran.

On [four synthetic trips](ai/README.md#ask-again-when-the-guide-suggestion-returns), a guide suggestion went quiet and then returned. Repeating the question helped twice and interrupted twice. Across ten scored third visits, including trips where the suggestion mentioned tickets or stayed quiet, repeating when guides came up again recovered four wanted reminders and added three interruptions. Neither choice switched rides. All eight offline AI suites passed. Only the test remembers visits. The prompts, default and operator decisions stayed unchanged.

On [eight synthetic trips](ai/README.md#ask-again-when-the-suggestion-changes), the suggestion changed to guides while the bus list stayed the same. Compared with waiting for a confirmation or withdrawal, asking again recovered four wanted reminders and interrupted three people. One preference was undecided. Both choices respected pauses and settled counts. All eight offline AI suites passed. Only the test keeps visit history. The default stays unchanged pending evidence from operators.

The tour example connects the homepage, quick start, one-page PDF and repair guide. The guide rides free but needs a seat. The three [examples](spec/website/tour.blastospec) are written by a person. Blasto calculates the counts when we build the page. Switching groups changes the visible result without sending data or calling a model.

When a guide withdraws a confirmation, the dispatcher may still be working out who will ride. On 18 scored [synthetic third visits](ai/test-tour.mjs), asking after either change recovered two wanted reminders and caused two more interruptions compared with asking only on confirmation. Two visits had no stated preference and stayed out of the score. Only the test remembers earlier visits. Keep the default until there is evidence from real operators.

On `df608a2`, [waiting for a guide to confirm](ai/README.md#ask-again-after-a-guide-confirms) avoided four interruptions and missed four wanted reminders compared with always asking again. Twelve synthetic visits had an open count. All three choices stayed quiet on eight more visits with a pause or an answer. All eight offline AI suites passed. Only the test remembers earlier visits. These paired examples cannot tell us when a real dispatcher wants a reminder, so the default stays the same.

On base `e0b6adc`, [asking again](ai/README.md#ask-again-on-the-next-visit) recovered four wanted questions and added four interruptions across eight synthetic visits with the count still open. On eight more visits, both approaches respected every pause and settled count, even when three dispatchers wanted another check. Neither switched rides. Only the test remembered the first question. The prompts, default and operator decisions stayed unchanged. No model ran.

All eight offline AI suites and `node ai/check-workstreams.mjs` passed with Node 24.22.3. The tour test excluded 22 invalid samples from scoring. A temporary copy passed 126 reminder calls and rejected 160 invalid calls without printing questions or private text.

On base `b115cc2`, an [optional reminder](ai/README.md#when-does-a-reminder-help) raised wanted questions from five to eight and interruptions from three to four on 16 synthetic trips. It never switched rides or reopened a settled count. Both replies must pass validation. The default and prompts stayed unchanged. All eight offline AI suites and `node ai/check-workstreams.mjs` passed with Node 24.22.3. The tour test excluded 20 invalid samples from scoring. No model ran or operator decision changed.

On base `7673065`, [pausing both questions](ai/README.md#what-changes-when-both-questions-wait) avoided three interruptions and lost five wanted questions compared with deferring one ride. Across the 16 synthetic trips, both choices missed two more questions when a reply suggested paid tickets or stayed silent. The existing choices cover both cases. The default and prompts stayed unchanged. All eight offline AI suites and `node ai/check-workstreams.mjs` passed with Node 24.22.3. The tour test excluded 18 invalid replies from scoring. No model ran or operator decision changed.

On base `bf80022`, [staying with one ride](ai/README.md#ask-about-the-other-ride-or-wait) avoided three interruptions and missed seven wanted questions on 16 synthetic trips. The default still asks the other question when useful. Both replies must pass review. All eight offline AI suites passed with Node 24.22.3. The prompts stayed at 266 and 265 UTF-8 bytes. The CLI rejected 27 invalid samples under each of five choices without credit for silence. No model ran or decision changed.

On base `f502fc6`, [choosing the ride to discuss first](ai/README.md#choose-which-ride-to-discuss-first) changed four questions on 16 synthetic trips. The default gave six wanted questions and the local choice gave seven. Two changes helped, one missed the operator’s preferred direction and one still interrupted. Both orders gave two correct silences, missed two questions and interrupted twice. No model ran in the test. No decision changed.

All eight offline AI suites passed with Node 24.22.3. The prompts stayed unchanged at 266 and 265 UTF-8 bytes including newlines. The default and both explicit orders passed all 36 pairs of states. A temporary copy rejected 162 command lines with missing, malformed, stale or altered replies without printing a question or private text.

On base `cfc156b`, [the round trip](ai/README.md#the-ride-back) keeps outward and return answers separate. Both replies must pass review before the assistant asks one question. The prompts use 266 and 265 UTF-8 bytes including newlines. All eight offline AI suites passed with Node 24.22.3. The tour test covers all 36 combinations of answers and deferrals, swapped replies, stale revisions and extra fields.

Ten handwritten round trips gave 20 chances to ask or stay quiet. Following each field gave four wanted questions, two correct silences, two misses, two wrong topics and ten interruptions. After review there were three wanted questions, eleven correct silences, five misses and one interruption. Four misses came from silence or a suggestion about paid tickets. Asking about the outward trip first interrupted an operator who wanted the return question and missed that question in the same review. No model ran. No owner decision or spec changed.

On base `485ed98`, the [two-guide exercise](ai/README.md#two-guides-assigned-one-riding) asks how many ride even when the operator has said yes. The 252-byte UTF-8 prompt includes the final newline and neither rider counts nor seat totals. In ten handwritten trials, acting on the suggested field gave two wanted questions, one correct silence, one miss, one wrong topic and five interruptions. Local review gave two wanted questions, five correct silences, two misses and one interruption. The two misses came from a paid ticket suggestion and a silent reply. These are development examples. No model ran or decision changed.

All eight offline AI checks passed with Node 24.22.3. `node ai/test-tour.mjs` checks both prompts and rejects stale, swapped or malformed replies and private fields even after a decision. The homepage uses the existing Blasto calculation to show four, five or six seats for four guests depending on how many guides ride. Its 11 tests passed on native and WASI. This illustration leaves the three saved cases unchanged.

On base `a16b5e4`, [the offline assistant](ai/README.md#ask-about-a-tour) used one fixed booking and an earlier trip with no guide. The prompt used 236 UTF-8 bytes including the final newline. It contained no seat totals or review decisions. On eight handwritten trials, `node ai/test-tour.mjs` showed one wanted question, stayed quiet correctly four times, missed two questions and interrupted once. It rejected stale replies and replies with answers or approval fields separately. No model ran.

On base `b3f8c88` the guest-only implementation failed both groups with guides. The [saved suggestion](docs/CHANGE_REVIEW.md) passed the two original tests and the separate two-guide case on native and WASI builds. We checked all three corrected counts against the spec on both targets. The class example stays in the guides, where zero remaining seats and the decision to offer a waiting list are separate.

The homepage and 67 guide programs matched on both targets. Chromium checked the selector with mouse and keyboard from 320 to 1600 pixels and the five repair steps at phone and desktop widths. With scripts disabled the seat selector still worked. The one-page PDF has selectable text and three links. No live booking, account setup or change to the restaurant article is involved.

## Check what a web build exposes

With this change applied to `291f73e`, checking the menu against `/menu` passed. Adding a second public route without changing the expected list failed before output creation. The source preview checks the complete path set on request. It never filters the app or changes the code. Without the option, every declared GET remains public. An unchanged path still needs a separate test for its answer. See [current limits and tests for ten risks](PLAN.md#web-safety-checks).

The JSON headers apply to application replies, including errors, from native HTTP, CGI and the Worker adapter. A proxy, a custom wrapper or a server rejecting malformed traffic can return its own headers. The native server now keeps a caught handler panic out of standard error by default. Monitoring still reports limited events. Unresolved database, network and process calls give fixed advice without echoing arguments. Existing local helpers with the same names keep working. No host permissions, login or write routes were added.

Linux, Rust 1.88 and Node 24 passed formatting, Clippy, 402 Rust tests including the five extra WASI checks, 31 syntax programs on both targets and 65 expected failures. HTTP and Worker checks each passed 606 prices. The local trial, CGI, 24 greetings, JSON decoding and 67 guide programs passed. Local Worker tests used checked host templates with route metadata and compiled WebAssembly. A regression test keeps a moved annotation out of the comparison when checking a trial. The locks for the compiler and generated server need separate advisory checks. Recheck them before release.

## How Blasto started

[Chris’s story](GOALS.md#how-blasto-started) credits Charlie for the dinner suggestion and Serhii Antifieiev for the Slack conversations that helped expand the project. The homepage keeps the story after installation, just before the footer. The README keeps the same short note before the license. The longer version links to the model study, and the quick start shows why a ticket total needs a test. An earlier handout also included the story. The current PDF focuses on the business rule.

On base `14cafbc`, the homepage and 64 guide programs matched on native Linux and WASI. The offline AI and combined project checks passed. Chromium checked the rendered docs, the story link and layouts from 320 to 1600 pixels. The printed PDF fits one page. The language, command line and roadmap stay the same.

## Share a one-page vision outside the workspace

The homepage, goals and README link to the same [one-page PDF](https://blasto.dev/blasto-vision.pdf). The current handout uses a tour booking. It separates the checks you can run from our goal of rebuilding apps. Blasto Vibe is planned as a private workspace the owner controls. The PDF has selectable text and HTTPS links. Checked the rendered page and confirmed it has no JavaScript or file attachments.

The site build checks the links and PDF file markers. The public comparison checks the PDF content type and exact bytes in addition to the daily pages and RSS.

## Show the vision and publish daily updates

The original homepage used a pottery waiting list to connect the tools. The tour example above replaces it. The class exercise remains in the guides. Blasto Vibe is still planned. The website and CLI downloads are separate. The new shared menu uses local imports from the current compiler.

Daily updates are reviewed public notes, distinct from private progress reports. The first three dates use [the cart](https://github.com/blastoinc/blasto/pull/4), [TypeScript-style syntax](https://github.com/blastoinc/blasto/pull/129) and [the seat counter](https://github.com/blastoinc/blasto/pull/147). Blasto renders the page and RSS from one input. Each date has a stable link. No runtime requests, tracking scripts or subscription accounts are needed.

The December 21 update uses [Spec #187](https://github.com/blastoinc/blasto/pull/187) to show why a four-seat total still needs a confirmed guide count. The source preview names the missing count and leaves the decision to the tour operator. `node website/test-updates.mjs` passed. `prepareUpdates` returned December 21 in New York and preserved all three earlier entries.

Check the order, time zone boundaries, rejected input, escaping and native/WASI output in the docs suite. Compare all five headers. Local Chromium checks covered 17 widths from 320 to 1600 pixels, the update links, class exercise, repair walkthrough and browser demo. The existing release commands and workflow files are unchanged.

## Rebuild a seat counter and test it independently

The [offline exercise](ai/README.md#rebuild-and-test-a-seat-counter) starts with the checked limits for a five-seat class and a separate assumption that each guest takes one seat. It builds a fresh Blasto program without reading the old source. The builder gets no test cases. The checker receives measured reports for native Linux and WASI. No model, service, teacher decision or Spec format change is involved.

Both the rebuilt program and a deliberately broken program passed the two saved examples on both targets. A separate table for all six legal counts caught the broken program at one, three and five guests. Both programs rejected six guests with the expected message. The teacher’s question about five arrivals still needs review. The full check also rejects an unknown rule, a stale revision, changed limits and test cases passed to the builder.

On base `2b600cd` the offline assistant checks, cross-project tests, 41 native-backed Spec tests, website demos and 64 guide programs passed. Chromium checked the new homepage text at five widths from 320 to 1440 pixels. The [next milestone](PLAN.md#rebuild-and-test-from-spec) is a portable rule understood by two builders. The current experiment covers one calculation and cannot regenerate a whole app.

## Blasto Vibe roadmap

[Blasto Vibe](PLAN.md#blasto-vibe) would bring the [three tools](GOALS.md#blasto-vibe) together for people who prefer conversation, code or both. The plan separates setting up Blasto Vibe from deploying an app. Prioritize a quick, guided setup. Blasto would provide software and updates. Each owner would control their own workspace, choosing a model and permissions per project.

The default workflow pairs Blasto AI with Spec and the compiler. An existing team could keep its own tools and start with one rule. Checked the existing class example with two arrivals and three seats left. The offline assistant and cross-project checks passed, including the wrong count and its correction. The local site verified the greeting, three browser demos and 64 guide programs on native and WASI. Its Roadmap and Vision links already point to the updated files. These checks exercise existing tools. Blasto Vibe setup, provider connections, isolation and recovery tests remain future work.

### Remember the right services for each task

On base `91a404d`, the [offline Blasto Vibe exercise](ai/README.md#review-an-apps-services) suggests a build service for Alder & Ember’s mobile builds. The shop already lists it. Only the service status varies in the two build prompts (184 and 182 UTF-8 bytes). The exercise uses invented labels and handwritten replies. It never sends a prompt, creates an account or stores a key. Missing or conflicting references stop the review.

In six synthetic cases, the assistant asked the wanted question twice and correctly stayed quiet twice. It missed one question and chose the wrong topic once. This measures the local review of saved replies. It tells us nothing about which provider a model would choose. The [roadmap](PLAN.md#what-each-app-needs) covers guided signup and secret storage. Both remain planned.

### Switch mobile build services in one app

On base `dd04fc3`, [the second restaurant sample](ai/README.md#review-an-apps-services) asks about a second build service. The original still asks about the first. Both use the same 184-byte prompt. The offline checks rejected stale revisions and mismatched services. Six fresh handwritten trials produced two wanted questions, two correct silences, one missed timing question and one unwanted account question. The AI and combined checks passed. Whether to ask about timing remains open. No model ran. No service changed.

### Stop asking about an account once it is connected

On base `2100750`, [Alder & Ember’s third sample](ai/README.md#review-an-apps-services) lists the second build service as connected. Even a repeated account suggestion stays quiet. Each saved reply file must match the connection status, so renumbering a stale reply for that service fails. The 182-byte build prompt matches the shop’s. No model ran and no build was authorized.

Of six new handwritten trials, three wanted silence and three wanted a timing question. The default stayed quiet. Asking about timing only when suggested helped twice, stayed quiet correctly twice, missed once and interrupted once in a separate test. The [owner’s choice](ai/QUESTIONS.md#restaurant) stays open. The offline AI and combined checks passed.

### Drop the old build label after a disconnection

On base `5335921`, [Alder & Ember’s fourth sample](ai/README.md#review-an-apps-services) shows the second build service as disconnected. The previous label and account question stay out of the review. Both files must match the selected status. The build prompt uses 185 UTF-8 bytes. In six handwritten trials silence helped three times and missed three questions. Treating the service as recommended would have shown three unwanted questions. The offline AI and combined checks passed. No model ran. Signup and build approval remain [owner decisions](ai/QUESTIONS.md#restaurant).

### A year at Alder & Ember

[Our Website Started in a Facebook Group.](https://blasto.dev/blog/the-last-table/) follows a fictional high-end Wagyu steakhouse through a year of changes. The [walkthrough](docs/showcases/steakhouse.md) starts with a Facebook post. Jo and Maya add a hosted website, an OpenTable link, a Google Business Profile and iPhone and Android apps with private test builds. These are proposed uses of Blasto Vibe. The original article URL stays the same.

Two interactive choices use Blasto functions at build time. All eight Spec examples matched native and WASI output. They model a verified booking link and owner approval for a private build. They cannot verify an account or create a reservation. The separate last-table exercise remains available below the story.

Further blog articles use dated, reviewed exports. The build reads files and passes the original text to Blasto before collecting summaries. Blasto renders the article, escapes text and links evidence to this repository. Publication still requires human judgment about the evidence. Daily notes stay separate.

The Agent Foreman article mentioned the demo and setup guide, but readers had to copy their addresses. Its header now links to both. The template fixes the destinations for that article only. Native and WASI HTML matched. Both links took keyboard focus at 320, 360, 768 and 1440 pixels. The index and the two restaurant pages stayed byte for byte the same. Check the links again after publication.

The compiled Blasto program renders the [blog index](https://blasto.dev/blog/) and article from a reviewed JSON snapshot pulled from a local Cloudflare D1 database. Visitors read static HTML without a database call. No production or remote D1 database changed.

The dining demo reuses one menu for two screen sizes. Check that **Tomorrow** replaces charred asparagus with wild mushrooms in both previews. The separate test runs the article’s count on native and WASI. The [three examples](spec/website/steakhouse.blastospec) require both targets to show no confirmations for zero requests and one confirmation for either one or two requests. Concurrent bookings, retries and recovery still need a real booking system.

The reference, contact page and missing page now come from Blasto too. The reference works with scripts disabled. On Linux, native and WASI output matched for the full guide and both blog pages. Chromium loaded the guide at six widths with and without JavaScript. I checked code and Markdown copying with scripts on. At 21 widths from 320 to 1,600 pixels, changing nights updated both menus and selecting two requests showed one confirmation. Neither control sent a request.

[All website logic in Blasto](PLAN.md#write-the-website-in-blasto) remains a goal. JavaScript still runs browser controls, the demo host and the Worker request checks. Node.js coordinates builds and tests.

## One place to change the four goals

The [workstream priorities](docs/handoffs/PRIORITIES.md) separate language, Spec, AI and coordination. Each points to current evidence. A scheduled coordinator reads the reviewed copy on main. Pausing work, merges, the site or packages is independent. The file cannot grant permissions. The limits apply to coordinator decisions. Manual workflows retain their own checks.

Checked the four sections, three delivery settings and local links. This change has no effect on the compiler, website output, registry credentials or GitHub Actions permissions.

## Choose how to run a calculation

**Source preview after 0.5.0.** The [server](docs/language/web.md#run-requests-in-parallel) accepts `--threads` at startup. One thread handles requests by default. Two to 64 workers can run separate handlers at once. The shared connection limit stays at 64. A five-second network timeout leaves running calculations uninterrupted. Local hotfix trials stay on one thread.

For a native command-line program, [`parallelMap`](PLAN.md#concurrency-is-a-separate-choice) divides a list among workers. Ten [parallel map tests](tests/parallel_map.rs) covered result order, named helpers, records, empty inputs, checked overflow, shared limits, nested calls and unsupported targets. A separate Linux check confirmed overlapping work on 2–8 threads. The localhost server answered a second client while the first was still sending headers. Its two-worker build also ran pairs of handlers at the same time. Measure request throughput and list processing separately before claiming a speedup.

## Check a spec in the Blasto executable

The [source preview](spec/README.md) adds `blasto spec check` to the shared CLI after 0.5.0. Every package builds or launches that binary. It checks one file, prepares a plan without answers, compares revisions, reviews an open question or checks saved reports across formats 1–4. The native checker uses existing Rust dependencies. The npm launcher still starts with Node.js.

The checker reads regular files up to 64 KiB each. It rejects duplicate keys, ambiguous integer spellings and linked baselines. Windows requires a baseline without other readers. Separate trusted runners choose what to execute. A successful report check establishes agreement on the supplied examples. It cannot establish who collected the results, approve a change or prove the whole app correct.

On Linux from main `d9e09e9`, all 370 Rust tests passed with the five optional WASI cases included. The 37-test Spec suite passed with native and reference comparisons enabled. All 12 CLI integration tests passed from the Cargo package. The extracted Linux binary ran with an empty PATH and the offline npm installation passed. The build checks now exercise the MSI after repair, the SDK and the Docker image in their respective workflows. Verify each channel before announcing a release.

The browser and Worker tests require the native checker for all eight [draft website cases](spec/website/). The guide checked 64 programs on native and WASI. Chromium checked links, layout, keyboard controls and playback at six widths from 320 to 1440 pixels. The shared check ran the class, cart, shop and catalog examples offline. No release is part of this change.

## Describe an app from its specs

[`blasto spec describe`](spec/README.md#describe-an-app-in-plain-words) is a source preview. It reads `.blastospec` files, or older `.json` ones, from a folder or a list. By default it works offline and prints four sections: purpose and users, key actions and workflows, sign-in, safety and runtime, and what is missing or undecided. Only `--ai` sends the specs to one AI and prints the AI and file names before sending. `--ai` alone keeps the automatic choice, and `--ai claude`, `--ai codex` or `--ai saved` picks one. `blasto spec check` stays offline with the same messages and exit codes.

- A saved `blasto connect ai` choice goes through the existing [model adapter](src/model.cjs) in a new plain text mode. Code suggestions keep their 64 KiB limit and JSON replies.
- Otherwise it runs `claude -p` or `codex exec` from an empty private folder, without API keys from the environment. Claude gets no built-in tools. Codex runs without its shell tool in a read-only sandbox.
- [CLI tests](tests/spec_describe.rs) use fake programs on Linux and macOS. [Adapter tests](tests/model.mjs) use fake replies. They check what is sent, including which file wins when a spec has both endings and the request for formal Spanish. They cannot judge how well a real model writes. No real model was called.
- Remaining work: try real models, check the Windows launchers and add the command to the separate website.

## Ask a question from the specs

[`blasto spec ask`](spec/README.md#ask-a-question-about-the-specs) is a source preview. It reads the same `.blastospec` and `.json` files as describe, then answers from matching items without a model, network or key. `--json` prints the matches and any count. `--language es` writes Spanish with formal usted. The switchable `spec_ask_check` in [BlastoSpec enforcement](docs/blastospec-enforcement.md) reports a spec that does not describe this command.

## Check that two apps agree

The [service contract preview](spec/README.md#service--cross-repo-contract-specs-version-5) compares what one app provides with what another needs. It also lists changes that could break existing callers. The Node checker has no dependencies and is separate from the native `blasto spec check`. It reads files only. Native support, sign-in changes and removed request fields remain future work. On Linux, all 16 contract tests passed on Node 20.19.2, 22.24.0 and 24.24.0.

## Check a feature with several rules

On `ad7373a`, [one folder check](spec/README.md#check-all-six-restaurant-reports-together) now covers all 30 examples with `--restaurant both`. A stale native Reserve input and missing WASI confirmations skipped seven examples. The WASI build still failed `pending`. Restoring the confirmations file exposed the lost table again. Both checkers agreed with individual checks in either order. All 55 standalone and 76 paired tests passed with synthetic reports. Next, compare both targets when they lose the same confirmation.

On `2054a58`, [checking the two restaurant test builds](spec/README.md#check-both-restaurant-test-builds) kept the other target’s `pending` failure visible when either file was missing. Reserve still failed `unchecked` on the target with no build report. A stale final input hid the earlier build failure until the report was restored. Both checkers matched individual results in either order and kept paths, inputs and answers out of the group summary. All 54 standalone and 75 paired tests passed with synthetic reports. Next, check both sets of restaurant reports alongside the cart and greeting.

On `652e0fd`, [one stale cart and a missing Reserve report](spec/README.md#restore-a-stale-cart-and-a-missing-reserve-report) left eight examples unchecked. The other cart, the WASI tour and the restaurant’s `pending` example still failed. Restoring either report left only the other four examples skipped. Both checkers matched individual results in either order. All 53 standalone and 74 paired tests passed with synthetic restaurant reports. Next, compare the build rule on native and WASI.

On `a38c793`, [swapping Reserve and build reports](spec/README.md#swap-the-reserve-and-build-reports) skipped eight examples while both cart failures and the WASI failure stayed visible. Restoring either report left four examples skipped. Restoring both exposed all four failures. The two checkers agreed on the individual results and the group in both orders. The 52 standalone and 73 paired tests passed with synthetic restaurant reports. Next, try a stale cart alongside a missing restaurant report.

On `12684f1`, [eight reports](spec/README.md#check-all-eight-reports) covered 29 examples. A missing greeting and a bad final build ID left eight unchecked. Repairing the ID exposed the build failure alongside the offline cart and WASI tour failures. Both checkers agreed with individual checks in both orders. The 51 standalone and 72 paired tests passed. The restaurant results are synthetic.

On `e329464`, [fixing the browser cart](spec/README.md#what-changes-when-you-fix-one-cart) left `free` failing in the offline cart and `one-guide` failing on WASI. A stray ID kept all four greetings unchecked. Restoring the report brought the group to 16 passes and the same two failures. The existing checkers agreed in both orders. The test uses copies of saved reports.

On `d229261`, [two carts charged for a free item](spec/README.md#what-if-both-carts-charge-for-the-free-item) in copies of test reports. The WASI tour also miscounted a guide. Both checkers identified all three errors while skipping four greetings. A requested file was missing (exit 1). Omitting it deliberately kept the mismatches visible (exit 4). The reference passed 50 tests and the paired suite passed 71. Repeating the check with copies of fresh measurements from offline and Chromium carts, the greeting and both tours gave the same results in three orders. A comparison between two carts can miss a shared mistake. Check each against its own examples.

When running just three [website tests](spec/test.mjs) on Node 24.22.3, the last test could lose its temporary report folder. Registering the optional website tests synchronously keeps cleanup after the tests. With the compiled checker, `node --test --test-name-pattern="missing cart price|tour seats, cart totals|assigned guides" spec/test.mjs` passed all three with `BLASTO_SPEC_TEST_CLI=target/release/blasto`. The full paired suite passed 61 checks. No checker behavior changed.

On base `bf80022`, [the missing cart price](spec/README.md#find-a-missed-seat-when-the-cart-report-is-incomplete) invalidated the cart report while the greeting had no report. Both checkers skipped those eight examples and still showed the missed tour seat. They agreed on 96 groups in all six rule orders using copies of saved reports.

On base `91a404d`, [the shop example](spec/README.md#check-three-shop-rules) checks price lookup, discounts and cart totals in one command. Each check keeps its own example IDs. Repeating `--also` extends the existing summary up to eight files. A ninth file fails before the checker opens any files. A passing report cannot hide another rule’s invalid or missing measurements.

The native checker and the reference agreed on the three rules. The full example passed all eight cases. Omitting the discount report left two skipped and six passing. The two website reports still produced the same output as before. The checker cannot show whether the app passes the right value between rules. Keep a separate checkout test for that.

From `2100750`, [replaying a folder of website measurements](spec/README.md#replay-reports-across-all-five-website-rules) passed eight cart and greeting examples and listed eleven skipped. Adding the restaurant reports passed all 19 with native results and again with WASI. The helper compares both checkers’ summaries and exit codes before displaying passes. A stale cart report left a separate build failure visible. These local checks cannot verify a real account or authorize a build.

From `5335921`, [the cart comparison](spec/README.md#compare-the-browser-and-offline-carts) matched all four totals from a local Chromium form and the offline runner. Both checkers caught a shared wrong total in altered copies. A stale price skipped all four cases on its side and left the other result visible. Saved reports cannot establish that the live site works.

## Show the incorrect shopping list position

[The new diagnostic](https://github.com/blastoinc/blasto/pull/161) points to the bad argument in text and JSON. It explains that only text slices accept negative positions. It leaves the choice of items to the developer. Native, WASI, browser and local Worker builds rejected the same three invalid examples without writing an artifact. Compound expressions can still receive a general error.

## Replay measurements from the site tests

At base `dd04fc3`, the [reference checker](https://github.com/blastoinc/blasto/pull/159) and the native checker agreed on all 32 selections of matching reports for the five website rules. They also agreed on 25 groups that mixed outcomes. Supplying just the cart and greeting leaves the other eleven examples skipped. The full set of 19 used synthetic data. Grouped errors omit stale prices and invalid example names.

The new command checked four fresh cart totals and four greeting responses offline. Both checkers matched all eight measurements. Tests also rejected changed answers, swapped reports, an existing folder and a link back to public assets. The browser test uses the local WebAssembly host. No request reached Cloudflare.

## Separate staff assignments from riders

Four guests have two guides. If one guide meets them at the museum, the bus needs five seats. [The Blasto program](spec/website/tour-riders.blasto) passes only the guides riding to the same function that builds the homepage. The offline checks use the separate draft from [PR #178](https://github.com/blastoinc/blasto/pull/178). The original trip reports keep their existing inputs.

Both native and WASI returned 4, 5 and 6 for zero, one and two guides riding. A separate trip with two guests and one guide returned 3. Missing and malformed rider counts stopped before printing a total. When two guides ride but only one is assigned, the program asks the operator to check the numbers. The app enforces that relationship. The draft checks each field separately.

From `cfc156b`, [the return trip](spec/README.md#check-the-return-trip) needs six seats after a five-seat outward trip. Python and both Blasto builds matched all three cases. Reusing five seats failed only the return case. Copying the rider count too made the whole report invalid. A separate failure stayed visible in the grouped summary without revealing either count. The examples check each trip separately and leave future rider counts to the operator.

From `f502fc6`, [an unknown return count](spec/README.md#when-the-return-count-is-unknown) stopped Python without a report. Zero guides still meant four seats. For a saved report with a missing count, both checkers now name the input and example in individual checks and comparisons. The group skipped that report and still named the other target’s failed example. The operator still decides who rides.

## Save the tour counts alongside the cart

In the [two-cart exercise](spec/README.md#check-two-carts-alongside-the-greeting-and-both-tours), both reports say `blasto-browser`. Their positions show which cart charged for a free item and which charged for an empty basket. The native and reference checkers already kept both results separate. New tests check the order, a stale input and the difference between skipping one report and hiding an unreliable comparison. The reports alone cannot prove which browser ran a test.

In the [four-report exercise](spec/README.md#find-mistakes-in-all-four-reports), the cart, greeting and two tour builds all make mistakes. Checking the reports together preserves all five failures across 14 examples. A native report supplied for WASI leaves three bookings unchecked and keeps the other failures visible. On `df608a2`, the reference and native checks agreed. Replaying a saved report cannot establish when the program ran.

[A missing greeting report](spec/README.md#check-both-builds-when-the-greeting-report-is-missing) leaves four checks skipped. Both builds still flag the booking where the guide has no seat. The group shows eight passes and two failures. The separate comparison tells whether the two wrong counts match. Regression tests cover the grouped and individual results without printing the counts. The commands and their exit codes stay the same.

Three guests and a guide need four seats. If both builds report three, they agree and both are wrong. [Compare the saved tour reports](spec/README.md#did-both-builds-miss-the-same-seat) with `node spec/check-website.mjs --compare-tour spec/website`. The offline check lists that booking under `sameFailure`. If one reports two and the other three, the booking appears under `different`. Both checks still fail. An incomplete report prevents comparison and leaves the other build’s result visible. Tests cover reordered results and check that the summary omits the counts and file paths.

On `7673065`, [checking both builds](spec/README.md#which-build-missed-the-guide) with `--tour both` gives 14 passes on the saved reports. The cart and greeting each run once. A changed copy missed a guide on WASI. When the native report was also missing, the checker skipped its three examples and still showed the WASI failure. Both checkers agreed across all 24 rule orders. This replays examples without running the booking app.

On `a16b5e4`, the offline test matched 4, 6 and 2 seats on both native and WASI. The two summaries share the same eight cart and greeting results. The [folder checker in PR #174](https://github.com/blastoinc/blasto/pull/174) replayed all 11 examples for each target. A wrong count failed with exit 4 and a swapped target with exit 1. Neither left a saved folder. These checks cover three trips where all the listed guides ride.

## Tell a missing count from zero

Starting from `f502fc6`, the ride home needs four seats when neither guide rides. Both builds rejected a missing, blank, negative, fractional, oversized or nonnumeric count before printing any total. The combined test removes just the count from a copy of the native results. Spec skips that report even though its four-seat answer still matches. The complete Python and WASI results stay intact. Each trip runs separately.

## Save the restaurant results alongside the cart

The offline site test now keeps the same six restaurant reports it checks before cleanup. Starting on `2100750`, replay with [the folder checker](https://github.com/blastoinc/blasto/pull/164) matched 19 examples for each choice of restaurant target. A changed WASI confirmation and a swapped target both prevented a save. The default still produces only the cart and greeting.

In a separate offline check with local Chromium 156 and Playwright 1.62.1, the homepage ran its prebuilt cart in four fresh workers at each width. At 1280 and 390 pixels the form displayed the same four totals as the saved report, in order ($15, $0, $0 and $28). This checked the local page and its worker policy. It does not measure live Cloudflare availability or cover other browsers.

## Change a cart price during a calculation

From `5335921`, the local browser test held the first worker until the price changed. The first answer was 15 and stayed hidden. The next run showed 21. A copy that displayed the late answer failed. A second copy that timed out also failed. Neither saved a report.

With Chromium 156 and Playwright 1.62.1, the four totals at 1280 and 390 pixels matched the local runner. Both checkers in [the comparison](https://github.com/blastoinc/blasto/pull/169) agreed. Only the cart examples are saved. The edit check is a separate browser test. The site code and build dependencies are unchanged.

## Check two website rules together

The [source preview](spec/README.md#check-both-website-rules-together) first added `--also` to the native checker for two single-call specs. The cart and greeting files validated with all eight examples skipped. Both sample reports passed all eight. With only the matching cart report, four passed and four stayed skipped (exit 2). Invalid reports earned no passes and the other check still ran.

The Spec run on Linux passed 14 CLI tests, 42 tests with the native checker and 37 with the Node reference checker. The paired and separate checks agreed on failures in both orders. The website tests still measure each program separately. Replaying fresh measurements together is the next step.

## One rule is enough to start

The homepage and README now lead from the three projects to trying or installing Blasto. Removed the side-by-side comparison, its navigation links and table styles. The [technical guide](docs/language/fix.md#check-the-cart-with-rattle) retains the proof example. The site tests check homepage links, compare native and WASI output and keep checking that the guide links to the verification workflow.

The homepage, README and [32-second film](https://blasto.dev/blasto.mp4) tell one story. An assistant asks what you mean, a spec records answers as tests, and the language builds an app you can change and check again. The language is available today. The assistant and Spec are optional prototypes. The [plan](PLAN.md#three-independent-projects) keeps app-wide checks separate from the small examples we can verify now.

The film uses original instrumental music and on-screen text. The homepage offers a description and GitHub has a silent preview, a reduced-motion poster and a [text version](GOALS.md#the-film-in-words). The [class example](GOALS.md#three-projects-one-class) with Undo remains in the guide. The separate five-step repair walkthrough still shows who reviews the proposed fix.

The [website spec](spec/website/) records four browser cart totals in whole dollars and four HTTP response codes. The site tests use fixed calls. They always compare the results locally. With [Spec](https://github.com/blastoinc/blasto/pull/137) present, the build also checks two fresh reports. The offline replay saves the two reports in a fresh local folder only after both tests and the combined check pass. The eight results describe the local builds. They cannot establish live availability or prove which build produced a saved file.

The first combined Linux run paired Spec `6629f39` and Blasto `1fe67ff` with the AI branch. All 62 Spec and measurement tests passed. The joint guide ran 64 programs on native and WASI, including the language branch’s additions. On AI alone, 56 programs matched. Chromium checked six widths from 320 to 1440 pixels, the four cart results, keyboard controls, video playback and seeking. No deployment or package changes were made.

## Which question should the teacher see?

In the [separate offline evaluation](ai/README.md#when-should-the-assistant-stay-quiet) on 12 new synthetic tasks, the first valid suggestion matched one expectation. Local review matched ten, including all six cases where staying quiet was best. It missed one last-seat reminder and asked about a full discount before rounding once. The three prompts took 463 to 509 UTF-8 bytes. These results measure local selection of saved replies. They cannot establish how well a live model would perform.

The [offline review](ai/README.md) selects at most one question from saved replies. A full class takes priority over an empty one. A covered ID, covered inputs or a deferral suppresses the suggestion. The assistant validates the whole batch first. Rules, results and deferrals stay out of the prompt. A short description could still contain an answer. The preview requires the exact class, shop or catalog purpose and builds the prompt from the matching built-in description and limits. The revision still needs independent review.

On [12 synthetic tasks](ai/evaluate.mjs), taking the first valid suggestion matched 4. Reviewing the suggestions matched 10 before we added questions about fractions of a cent and 11 afterward. The assistant asked six requested questions and stayed quiet on five tasks. It missed a [last-seat reminder](ai/QUESTIONS.md). Three invalid replies were rejected separately. These examples guided development. We still need independent tasks and feedback from people.

The [combined check](docs/handoffs/README.md#local-question-review) tried a temporary calculation that counts pairs. It gave four seats left after two arrivals. Blasto Spec flagged that case on native and WASI. The original program gave three and passed. The [local explanation](ai/README.md#explain-what-the-app-did) showed which case improved. Reversing the reports showed a new mismatch and exit 4. Swapped row order made no difference. A stale input in the second report withheld both. The fifth arrival remains open even though the app already says **Class full**.

The [Spec preview](https://github.com/blastoinc/blasto/pull/137) also checked seven Python measurements against the class, shop and cart. Reusing a report after changing two guests to three failed even with the same example ID and answer. So did changing a limit, a unit or the target. The same checks passed for all 11 Blasto combinations for those three apps. The version 1 reports still need a separate input mapping check.

The [Blasto preview](https://github.com/blastoinc/blasto/pull/138) built both versions of the class page from the same source as the Worker. Its browser tests passed in the combined checkout. The class uses `export function`, available only in that preview.

The [draft command](ai/define.mjs) turned two sample decisions into the same cases as Spec. It preserved both when adding one guest. IDs, inputs and expected counts matched the independent [candidate specification](https://github.com/blastoinc/blasto/blob/ba82b37b57af0f4d3782d2a724d49bc519a295b4/spec/room-candidate.json). Wording can differ. AI skipped the new case and still asked about five. Spec required review and the Blasto runner refused the candidate. The [homepage](https://blasto.dev/blasto/) lets the teacher preview any of six possible counts without saving a decision.

The [version 3 catalog check](ai/check-catalog.mjs) matched all three lookups on Python and the four Blasto targets. Swapping a free item with a missing price failed two cases. Substituting zero for missing failed one. A failed run produced no report. AI asked about an item only after removing it from a temporary copy.

The [inspection command](ai/inspect.mjs) checks exact coverage along with the report. Reordered cases passed. Changed IDs, missing rows and swapped inputs stopped inspection. A mismatch showed the observations and held back new questions. The [shop rehearsal](ai/check-shop.mjs) added half of 100 cents in a separate candidate. Python measured 50 cents. A simulated result of 51 cents failed that example and the two pricing questions stayed open. Both the class and shop candidates still required independent review.

For [Spec’s migration exercise](https://github.com/blastoinc/blasto/blob/bb333bf8f6b07a632aebc7692d925f05a7e6dd86/spec/README.md#check-a-migration), the in-memory SQLite history matched Python and the four Blasto targets. A copy with the old 200-cent price for the free item failed all five comparisons. This checks the latest catalog price only. How to display an earlier receipt remains open.

The [step explanations](ai/steps.mjs) show the expected and reported values after each action. In offline Chromium a temporary class page ignored Undo. Only morning step 3 failed. Reset restored the correct count. A cart report lost two free samples while the total stayed at zero. The [sequence tests](ai/test-steps.mjs) caught both kinds of mismatch and rejected changes to the starting values, action order, quantities and units. Whether an accidental refresh should clear the count remains [open](ai/QUESTIONS.md).

Offline AI tests, 37 Spec tests and 22 measurement tests passed. The local Worker, three demos, 16 chapters and 56 documented programs passed their checks. We tried the class with a keyboard at widths from 320 to 1600 pixels. The combined language guide included 58 programs. These fixtures give no evidence about live model quality. No models, packages or live services changed.

## First three-project exercise

The [assistant prototype](ai/) asks what happens when a class fills up. It validates one saved suggestion and uses a fixed question template. The draft has no expected answer and no approval mechanism. The [integration check](docs/handoffs/README.md) compares program results and checks the new question separately. The language and Spec files are in independent PRs. The shop case remains a regression test. No model call, package or live service changes.

**[Blasto 0.5.0](README.md#get-blasto)** is available through [GitHub downloads](https://github.com/blastoinc/blasto/releases/tag/v0.5.0), [npm](https://www.npmjs.com/package/blasto/v/0.5.0), [crates.io](https://crates.io/crates/blasto/0.5.0), the [project Homebrew tap](Formula/blasto.rb) and [Docker Hub](https://hub.docker.com/r/blastoinc/blasto/tags). Microsoft reviews WinGet separately.

## Source preview after 0.5.0

[Pick a snack](examples/pick-snack.blasto) checks the first affordable item and the case where nothing qualifies. A missing `.find()` handler gets a [local hint](docs/ERROR_HELP.md#missing-match) in the terminal and JSON. No automatic fix can choose the right fallback for the user.

- `some`, `every` and `find` reuse typed callbacks and the shared loop budget. Searches stop as soon as the answer is known and never build a filtered list. The guard checks the last lookup in a chain. Earlier reads keep their usual checks.
- `.toString()` uses the same bounded text writer as interpolation. It accepts integers, booleans and strings. Mixed addition stays a type error. These changes address familiar coding patterns. Their effect on model scores is unmeasured.
- The [library checks](tests/functions.mjs) cover empty lists, short-circuiting, first matches, lazy fallbacks, loop limits and integer bounds. Check [syntax v2](verification/syntax/) on Linux and WASI, including invalid inputs. Keep the repair parser restricted to its existing arithmetic expressions.

[Reuse a named function](docs/language/syntax.md#reuse-a-helper-on-a-list) in `map`, `filter`, `some`, `every`, `find` and `reduce`. The compiler checks the name and parameter count, borrows record arguments and lets Rust check the item types. A local name cannot silently select an unrelated helper. [The checks](tests/named_callbacks.rs) distinguish tests that mention the helper from actual calls, including searches that stop early. Functions remain static and the allowed repair expressions stay the same.

## Blasto 0.5.0

This is a breaking change. A file still ends in `.blasto`, but programs written for 0.4.0 need to be rewritten. Check the CLI version before using examples or asking a model to write code. The compiler and package versions come from Cargo. The dependency versions stay the same.

The [release rehearsal](https://github.com/blastoinc/blasto/actions/runs/50581884926) passed on the [reviewed commit](https://github.com/blastoinc/blasto/commit/3e915890e5abcd59be2876e6ba1c28b69d8065eb). The ticket program printed 15 for 5 and 3 on Linux and WASI. Both packaged examples also ran on both targets. The syntax suite passed 14 positive cases and 26 expected rejections. We verified all four GitHub download checksums, the published Linux CLI, npm and Cargo installs, both Docker architectures and the Homebrew tap. The [WinGet check](https://github.com/blastoinc/blasto/actions/runs/50585165641) deferred 0.5.0 while Microsoft reviews the [initial submission](https://github.com/microsoft/winget-pkgs/pull/511276). Once Microsoft resolves it, check the catalog and rerun just the WinGet channel for 0.5.0.

## Read the last shopping item

An empty shopping list made `names.length - 1` overflow before a fallback could run. In the [source preview after 0.5.0](docs/language/syntax.md#read-the-last-shopping-item), `names.at(-1) ?? "Empty"` gives Tea or Empty. Each read requires a fallback or an `if` binding with `else`. Brackets and list slices keep their unsigned positions.

[Native and WASI checks](tests/functions.mjs) covered both signed limits, saved rows, zero, false and empty text. A malformed row still fails validation. [Browser and local Worker checks](tests/browser.mjs) covered all four valid preview sizes and recovery after bad input.

The [source preview](docs/language/syntax.md#read-the-last-shopping-item) now points to the minus sign if `names.length - 1` overflows. Native and WASI command-line programs show the function, line and column without printing paths or inputs. The compiler keeps Rust’s checked subtraction and maps its failure back to the operator. The [tests](tests/functions.mjs) distinguish two subtractions on one line and preserve earlier list and input errors.

## Locate a delivery that overflows the total

In the [inventory example](docs/language/syntax.md#ignore-a-negative-delivery), a delivery can fit in the input type and still make the total too large. The source preview points to the `+` in `stock + count` on native and WASI. The [checks](tests/functions.mjs) distinguish two deliveries on the same line in an imported helper, with and without a text label. Oversized strings, compound updates, other operators, web hosts and test reports keep their existing diagnostics. A WASI host may add a trap trace.

## Find the first removal from an empty basket

With [two apples](docs/language/syntax.md#take-apples-out-of-a-basket), removing two leaves zero. With one apple, the second removal fails. The source preview now records the position of `--` the same way it records `++`. Native and WASI report the failing operator in the Blasto helper. The [regression tests](tests/functions.mjs) cover both spellings, an imported helper, invalid input and a signed loop that reaches its minimum. A break skips the update. A continue still runs it.

## Find the apple that takes the count over its limit

The [basket example](docs/language/syntax.md#count-apples-one-at-a-time) adds two apples, one at a time. The source preview reports the exact `++` that would take the count past 255. The parser saves the position before consuming a prefix or after reading the name for a postfix. Both forms keep the same checked addition. [Native and WASI tests](tests/functions.mjs) cover an imported file with Windows line endings, missing input and a loop that reaches its update through `continue`. Web hosts and `--` keep their existing diagnostics.

## Find the delivery that exceeds the limit

A counter can hold 255 apples. The [two deliveries](docs/language/syntax.md#count-apples-after-two-deliveries) show which one brings it to 256. Native and WASI command-line builds now point to the failing `+=`, even when the program also joins text. A failing `+` on the right keeps its own location. The source preview keeps the same checked arithmetic. Browser and Worker calls have their own error handling.

## Find the sale that exceeds the stock

A shop can sell its last apple. The [stock example](docs/language/syntax.md#count-the-apples-still-in-stock) stops at the first sale that would leave a negative count. The source preview now points to the morning or evening `-=` in the Blasto helper. Native and WASI tests cover both sales, missing arguments and the difference between a failed update and a failed subtraction on its right. The arithmetic and web behavior stay the same.

## Find the minus sign that failed

[Undoing a sale](docs/language/syntax.md#undo-a-sale) of 128 apples would add back more than an `i8` can hold. In the source preview, native and WASI command-line programs point to the minus sign in `-change`. The compiler marks computed negations and preserves signed literals for type inference. The [tests](tests/functions.mjs) distinguish two negations and a subtraction on one line. The [cart checker](verification/rattle/check.py) pins the full updated hook. Both release rebuilds and the Linux instruction check passed. Browser and Worker Wasm for the example matched the base builds byte for byte.

## Find the stock change that is too large to measure

A [sale and a delivery](docs/language/syntax.md#measure-a-stock-change) can move the same number of apples. In the source preview, native and WASI command-line programs now point to `Math.abs` if the size of a loss exceeds the `i64` limit. The compiler records the call site and keeps the same checked calculation. [Tests](tests/functions.mjs) distinguish nested calls from failures in their arguments. The [cart checker](verification/rattle/check.py) pins the updated panic hook. Both release rebuilds and the Linux instruction check passed. Browser and Worker Wasm and the failing test reports matched the base builds.

## Find a reversed stock limit

[Six apples arrive](docs/language/syntax.md#limit-a-stock-change) and four fit on the shelf. In the source preview, a negative shelf limit now points to `Math.clamp` in the Blasto helper. The CLI forwards the call location to the existing bounds check. [Native and WASI tests](tests/functions.mjs) distinguish two nested calls from earlier errors in their arguments. The [cart checker](verification/rattle/check.py) pins the updated panic hook. Both release rebuilds and the Linux instruction check passed. Browser and Worker Wasm and failing test reports matched the base builds.

## Find a count that will not fit on a label

A [stock label](docs/language/syntax.md#print-a-stock-label) accepts 255 apples. For 256, the source preview now points to `u8(count)` in the Blasto helper. Strict command-line conversions mark the call and discard the conversion error before reporting its location. A guarded conversion can still choose `else`. [Native and WASI tests](tests/functions.mjs) cover both paths, earlier argument failures and invalid input. The [cart checker](verification/rattle/check.py) pins the updated hook. Both release rebuilds and the Linux instruction check passed. Browser and Worker Wasm and failing test reports matched PR #228.

## Find the missing box

The second [box](docs/language/syntax.md#pick-a-box) holds eight apples. There is no third box. In the source preview, native and WASI command-line programs point to the opening bracket of the failed read. The compiler marks only strict reads and keeps the existing bounds check. [Tests](tests/functions.mjs) distinguish nested reads, earlier arithmetic errors, a missing item and a present zero. The [cart checker](verification/rattle/check.py) pins the updated panic hook. Both release rebuilds and the Linux instruction check passed. Browser and Worker bundles and failing test reports matched the previous build.

## Find the missing letter

Ask for the sixth [letter in Apple](docs/language/syntax.md#read-a-letter-from-a-label) and the source preview points to `charAt` in the Blasto helper. A missing box still points to the opening bracket. The CLI marks only strict character reads and reports the location without the input. [Native and WASI tests](tests/functions.mjs) distinguish two calls on one line and cover earlier failures, Unicode, guards and `??`. The [cart checker](verification/rattle/check.py) pins the updated hook. Both release rebuilds and the Linux instruction check passed. Browser and Worker bundles and failing test reports matched the base.

## Find the label that cannot be shortened

The last two letters of [Café](docs/language/syntax.md#shorten-a-label) are `fé`. In the source preview, a negative start or count points to `substr` in the Blasto helper. The CLI forwards the call location to the existing check and keeps inputs out of the message. [Native and WASI tests](tests/functions.mjs) distinguish two calls on one line, earlier errors and valid negative positions in `slice`. The [cart checker](verification/rattle/check.py) pins the updated hook. Both release rebuilds and the Linux instruction check passed. Browser and Worker bundles and failing test reports matched the base.

## Find the split that failed

The [fruit list](docs/language/syntax.md#count-fruit-names) has two names. The source preview points to `split` in the Blasto helper when the separator is empty or the list exceeds 1,024 parts. The CLI reports only the fixed message, function and location. [Native and WASI tests](tests/functions.mjs) distinguish two calls on one line, earlier failures and a guarded fallback. The [cart checker](verification/rattle/check.py) pins the updated hook. Both targets’ release rebuilds and the Linux instruction check passed. Browser and Worker bundles and test reports matched the base.

## Find a negative box count

The [box label](docs/language/syntax.md#label-the-boxes) shows one apple per box. In the source preview, a negative count now points to `repeat` in the Blasto helper. The CLI keeps inputs private and preserves the 1 MiB limit. [Native and WASI tests](tests/functions.mjs) distinguish two calls on one line and earlier failures in the label or count. The [cart checker](verification/rattle/check.py) pins the updated hook. Both release rebuilds and the Linux instruction check passed. Browser and Worker bundles and test reports matched the base.

## Locate a stock change that cannot be reversed

Reversing [a loss of six apples](docs/language/syntax.md#reverse-a-stock-change) gives three back to each of two shops. On native and WASI, reversing a loss of 128 at one shop now points to the `/=` that would exceed the `i8` limit. The command-line hook recognizes Rust’s division overflow message at a mapped operator. The [tests](tests/functions.mjs) distinguish `/` from `/=`, a zero divisor and invalid input. The [cart check](verification/rattle/check.py) pins the updated hook. Its native and WASI rebuilds and the Linux instruction check passed. Arithmetic, web modules and test reports keep their existing behavior.

## Locate a signed remainder overflow

[Two shops](docs/language/syntax.md#count-loose-apples-at-two-shops) count changes in loose apples. The source preview now reports which shop used the smallest signed value with a divisor of −1. The CLI maps Rust’s remainder overflow message to the existing `%` or `%=` location. [Native and WASI tests](tests/functions.mjs) check both operators in an imported helper and a loop update, including a skipped update and a zero divisor. The [cart checker](verification/rattle/check.py) pins the full updated hook. Both release rebuilds and the Linux instruction check passed. The arithmetic and test reports stay the same. Browser and Worker Wasm for the example matched the base builds byte for byte.

## Locate a zero divisor

In the [packing example](docs/language/syntax.md#find-the-division-that-failed), a bag size of zero stops at the first `/` and a crate size of zero stops at the second. The source preview maps each division to a separate generated line and keeps Rust’s checked arithmetic. [Native and WASI tests](tests/functions.mjs) check both columns, evaluation order and missing or invalid arguments.

The [leftovers example](docs/language/syntax.md#find-the-pack-size-that-failed) uses the same approach for `%`. The CLI maps Rust’s remainder-by-zero panic to the operator that used the zero pack size. The tests check both positions in an imported helper and confirm that argument validation runs first. A WASI host can add a trap trace. Web hosts and test reports keep their existing diagnostics.

When a pack size is zero, [the apple counter](docs/language/syntax.md#count-the-apples-left-over) now points to the `%=` that used it. Native and WASI identified the first update on line 3 and the second on line 4. In a loop with `n %= a % b`, a zero `b` points to the inner `%`. If the inner calculation succeeds and returns zero, the error points to `%=`.

On `7673065`, [the running count](docs/language/syntax.md#count-full-bags-and-crates) points to the `/=` that divides by zero. On native and WASI, a zero bag size fails on line 3 and a zero crate size fails on line 4. A division on the right still points to its own `/` if it fails first. Tests cover an imported helper and a counted loop. Browser and Worker checks preserved the existing errors and accepted the next valid calculation.

## Locate an overflowing multiplication

On `bf80022`, [the running count](docs/language/syntax.md#follow-a-running-count) now points to the `*=` that overflowed. Statements and counted loops share the source mapping. The [native and WASI tests](tests/functions.mjs) distinguish a failure in the update from a failure in the product on its right. The browser and local Worker still handled the next valid request after an overflow.

In the [apple count](docs/language/syntax.md#find-the-multiplication-that-overflowed), the bag count can fit even when the apple count is too large. The source preview points to the first or second `*` on native and WASI. The [cart check](verification/rattle/check.py) verifies the updated Rust output and error location. The [Linux instruction check](verification/rattle/machine.py) also checks the new panic hook setup. The arithmetic model is unchanged.

## Read one JSON object in the source preview after 0.5.0

The [ticket reader](examples/read-ticket.blasto) uses the declared interface to check the input. The existing record decoder handles both a single object and an object inside an array. A guarded read exposes either a complete object or a failure branch. Errors can name a field declared in the program. They omit input values and unknown field names.

[Decoder tests](tests/decode.mjs) compare native, WASI and browser results for reordered fields, escaped duplicate names, wrong types, invalid ranges, missing fields and a second JSON value. Direct reader tests count UTF-8 bytes at and just above the 1 MiB limit. Only flat interfaces with scalar fields are supported.

## One calculation for the browser and server

**Source preview.** The [class counter](examples/check-in/) builds both versions from the same file. `export` marks each public helper and interface. The compiler checks the whole file, then links the selected public declarations and runtime for the page. The browser checks the selected route’s limit in JavaScript and WebAssembly. A plain call inside Blasto still uses the parameter type. Keep private decisions on the server.

On Linux with Rust 1.88 and Node 24, native, WASI, local Worker and browser results agreed for all six counts. The browser tests checked private text in debug and release artifacts, mismatched limits, and valid calls after errors. The syntax suite passed 15 programs and 31 rejections. The guide checks ran 57 programs. That exercise covered one file at a time. The market example below adds local imports.

The [measurement runner](tests/contract/README.md#measure-the-inputs-as-well-as-the-answer) adds per-target reports while preserving the original results. The class and shop matched on four targets, the migration cart on three. Changing a count without changing the example ID rejected the earlier report. A fresh run exposed the stale answer. This exercise used Spec `4b3df1c` and AI `2261ea3` locally. Version 1 and 2 remain integer-only.

**Source preview.** In [a price history](examples/catalog/), `findLast` reads the newest change first. The four local builds agreed on 500 cents, a free item and an unknown item. A backward search uses one iterator and reserves the same loop budget as a full scan. Native and WASI tests cover a malformed record, empty lists, a skipped division by zero, a failing predicate and a fallback that would fail if evaluated. A bare search gets a local hint. The author chooses how to handle absence.

After `find` or `findLast` the compiler now points directly at unsupported `?.` and explains the checked `if` binding. It leaves the fallback to the author. The [regression test](tests/find_last.rs) checks the file and Unicode column and confirms that the source stays unchanged. The corrected example returns a zero price for the free item and “No price” for a miss. The syntax suite matched 28 programs on native and WASI and rejected all 56 invalid examples.

The source build also points to `?.` in `prices[0]?.cents`. [Local help](docs/ERROR_HELP.md#missing-item) shows how to check the position before reading a field. The [syntax cases](verification/syntax/v2.json) distinguished a price of zero, an empty list and a malformed record on native and WASI. A plain index still checks bounds at runtime.

A route maximum by itself allowed item zero through. The [new range check](docs/language/web.md#limit-a-get-input) rejects it before running the lookup. The Worker, local server and CGI return HTTP 400 for 0 and 4. The browser throws a range error. Both WebAssembly modules also rejected invalid IDs without JavaScript. Ordinary Blasto calls use the declared types. OpenAPI, route metadata and the browser build use the same limits.

The [version 3 experiment](tests/contract/README.md#tell-a-free-item-from-an-unknown-price) matched three catalog examples on each of the four Blasto targets with Spec `a6c8c4a`. Swapping free and missing failed both examples. A failed last call left no partial report. The combined checks with AI `a2331d5` still covered the 11 earlier combinations. An unavailable service remains an open question. Follow-up checks cover method calls on locals named `html` or `JSON` and reject a trailing carriage return in a measured price on all four targets.

## Share the market calculation

**Source preview after 0.5.0.** [Three bags of apples](examples/market/) cost 375 cents. The entry file imports the order type and calculation by name. The loader reads only explicit paths below the importing folder. Each file has its own parser boundary and source positions. A shared file is read once per program. The first implementation let an unfinished line of documentation attach to another file. A regression now checks those comments stay separate.

All six valid orders agreed across native Linux, WASI, local Worker and browser builds. Zero and seven were rejected. A separate collection message stayed out of the browser artifacts. Use `map` to follow imports and callers, and `doc --affected` to see the affected tests. Keep the entry file in charge of routes and tests. Names are still unique across a program. Repair and reading prompts still require a single file.

The compiler can point to a missing import even after an emoji and a quoted copy of the same name. A private record initially influenced field suggestions. Only visible records now participate. The [module tests](tests/modules.rs) also check a typed JSON order, a missing import for its type and a named search predicate. Debug and release browser builds ran the imported predicate on decoded records, distinguished missing from zero and recovered from malformed data.

The [measurement run](benchmarks/market/) timed the four release builds separately from running orders. The native process took a median 1.11 ms from start to exit on the shared Linux machine. A loaded browser adapter in Node took 0.044 ms per call and the local Worker adapter took 0.206 ms including the request and JSON response. Neither includes a network round trip. Use each row as a local baseline with the same host and inputs.

Windows Clippy flagged three 128-byte error results after we added paths to diagnostics. Storing each optional path as a boxed path preserves file and line information without carrying spare buffer capacity through the CLI.

[Saved orders](examples/market/README.md#add-up-saved-orders) uses the same typed calculation in another command. It checks every nonblank line before printing the total. The native and WASI checks included two maximum subtotals, a bad row in the middle and the list length limit. No failed input printed a partial total. The example keeps the existing bounded input and split limits.

## Reading and writing several lines of output

The [multiline comparison](benchmarks/open-model/lines/) uses the source compiler and the current [evaluation guides](benchmarks/open-model/evaluation/). Its 24 reading and 12 writing references keep their earlier inputs and outputs. The map, reference checks, requests and 177 practice prompts have fresh fingerprints. The [recipes](benchmarks/open-model/RECIPES.md) keep model calls manual and separate from checking handwritten programs. We checked 84 fixed inputs and 60 replacement inputs with seed 42 on native Linux and WASI. All four historical reports rebuilt byte for byte. The archived results below use the earlier syntax. The new prompts and adapter still need a separate model trial.

## TypeScript-style Blasto is the only source language

Write a `.blasto` file with familiar TypeScript-style functions, objects, arrays and methods. The compiler is written in Rust. It checks the source, emits safe Rust and uses the Rust compiler to build native code or WebAssembly. No JavaScript is generated from the program for execution. Host tools still use JavaScript for browser integration, model connections and running WASI tests.

The language changed in 0.5.0. [Build from this checkout](README.md#install-from-source) and [try the ticket example](docs/language/).

### Design and review

- [PR #117](https://github.com/blastoinc/blasto/pull/117) showed the value of familiar syntax and methods. Its experiment used a TypeScript parser and a second frontend. This branch implements its useful patterns inside the existing Rust recursive descent parser. There is one checked compilation path, with no syntax flag or fallback.
- [Syntax and tests](verification/syntax/) cover typed declarations, interfaces, object literals, typed arrays, conditionals, early returns, counted loops, iteration, checked indexing, text and exact output. Integer types remain precise, including `u64` and `i64`. Overflow stops execution. Integers and strings never implicitly convert to one another.
- This is a deliberately bounded language. Use explicit function signatures, flat objects and array callbacks that return one expression. String indexing counts Unicode scalar values. Reading a missing element stops the program unless the code handles the missing value. [See examples and limits](docs/language/syntax.md).
- The [agent guides](src/agent/) and diagnostics use the same grammar as the compiler. A model can return a whole function for a supported repair. The tool checks the requested identity, revision and scope, then tests the permitted expression on a copy. Tests can miss a mistake. Keep sensitive edits and deployment under human control.
- Review caught two more cases. A call like `menu.push(3)` can reach a namespace helper before a local array named `menu` comes into scope. A guarded split can now start from trimmed text, an array item or an object field. The native and WASI tests check both cases.

### What we measured

- The exact `total(5, 3)` example printed `15` on Linux and WASI. We ran the reference examples, command tests, generated HTML, local HTTP routes, browser and Worker demos, PHP parity, replay and simulated repair checks. The npm smoke test also rejects earlier source syntax.
- [Training](benchmarks/open-model/training-v2/) stays separate from [evaluation](benchmarks/open-model/evaluation/). The initial migration tested 516 training programs with 1,322 inputs and 600 reference programs with 1,931 inputs per target. Fixing a counted loop required using the initial ticket count throughout. Rechecking against the original outputs caught the difference. We preserved the earlier study records for offline audits.
- In a [new paired study](benchmarks/open-model/typescript/) with three local model families and two sizes each, both languages got 11 of 48 reading questions right. Blasto passed 30 of 48 static writing checks initially and 37 on replay after two text changes. The same 13 programs passed behavior tests both times. TypeScript passed 47 static checks and 46 full signatures. We never executed TypeScript answers. One of 11 successful Blasto repairs failed an extra boundary check. Keep the frozen result separate from the 10 that survived the added checks.
- On the earlier PR #117 data, the Rust frontend checked three extra writing responses and matched the previous 11 working programs out of 192. The extra three had the wrong signatures. The new questions became development data once we studied the answers. Assess the next guide or compiler change on fresh questions before claiming a gain.

In a follow-up with the same six models, showing one separate failing example helped three repairs and hurt one. Verified repairs went from 8 to 10 out of 36, at a 19% increase in prompt tokens. These tasks were already known, so the follow-up warrants a fresh test before changing defaults.

### Review checks

[PR #129](https://github.com/blastoinc/blasto/pull/129) identified three cases to keep covered. An object can have its own `length` field. An expected test result can use a conditional expression. Spaces and tabs after a documentation test must never hide a failure. We verified all three on native Linux and WASI, including a deliberate failure reported on the second comment line. A separate scope check also ensures a local string’s method takes precedence over a similarly named namespace helper.

The [training input check](benchmarks/open-model/training-v2/README.md#check-the-pilot-adapter-inputs) used the cached Qwen tokenizer and all four pilot datasets. The 576 focused reading pairs now fit their 320-token limit, with answers intact. The remaining 208 pairs still fit 256 tokens. No adapter was trained.

### Can an assistant find the right file and fix it?

[Three project recipes](benchmarks/open-model/project-tasks/) use 1, 4 and 12 files. The current projects and build references use TypeScript-style Blasto, the current four-example guide and regenerated maps. A repair must keep the signature and supply one return expression. The scorer preserves the original function header, tests and surrounding source. Schema 2 keeps new collections separate from the earlier study.

Owner-only workflows collect and score separately. Use `direct` to skip lookup. The report distinguishes mentioning a filename from selecting it. Weekly checks replay trusted references without a model. The fixed suite has 50 build and 47 repair cases. Each seed adds eight cases to each of six tasks. Reuse the seed for a fair comparison. Docker execution in Actions needs confirmation after merge. The [quiet decision review](BRAINSTORM.md#quiet-checks-for-decisions-a-test-might-miss) remains an idea.

All 17 original programs, three read outputs, three build references and three intended fixes passed the isolated controls on Linux and WASI. Each original bug failed an independent case. Seed 0 covered 97 build and repair cases and seed 42 covered 145. Saved and live map listings matched. The 60 project tests include a fix for valid single-quoted messages that previously failed the repair scorer. The 35 compact tests, three workflow lint checks and 55 documented programs passed before integration. The updated guide rendered at phone and desktop widths. We made no model calls for this port. New model results are still needed.

### Practice with 880 TypeScript-style programs

The [training archive](benchmarks/open-model/training-v2/) started with 508 programs and 1,272 input cases. The [first teacher batch](https://github.com/blastoinc/blasto/pull/120) saved eight more. The [next run](https://github.com/blastoinc/blasto/actions/runs/50553823194) found no remaining lessons. It stopped before a paid call.

We added 44 programs ranging from short helpers to four apps of 93–96 nonblank lines, and 320 combinations of 20 calculations with 16 independent follow-up steps. We ported the generators, practice apps, teacher checks and reading prompts to TypeScript-style Blasto. All 6,413 cases, including the 5,091 new ones, passed on both native Linux and WASI in offline sandboxes. The 880 programs have 673 distinct patterns according to the duplicate screen. We also checked [two public exercises](benchmarks/open-model/training-v2/external/) on 22 cases outside the pool.

The [practice export action](.github/workflows/practice.yml) packages the full archive and a choice of chat examples. Local checks of all four size settings produced 834 reading examples and 526 writing examples in total across the three disjoint length groups. An expanded reading export covers all 6,413 saved cases, including 39 from long projects. It overlaps the smaller reading pool. No new adapter was trained and no benchmark score is implied.

The [owner workflow](.github/workflows/training.yml) has 320 new prompts using a different set of follow-up steps. A free preview counts available lessons. A confirmed run still allows just one request for up to eight helpers. A proposal to allow four requests is deferred for separate review. The offline checks cover rejected plans, the one-request limit, provider errors, partial verification, reconstruction of the cases, duplicate programs and the draft writer. We also passed eight handwritten responses through a simulated provider and checked all 120 resulting cases on both targets. The workflow still needs a live trial after review. We made no paid request and published no website or package during this expansion.

### Earlier development notes

The sections below record previous decisions and measurements at the time of each change. Their older syntax and compatibility assumptions are superseded by the [current language guide](docs/language/).

## Earlier multiline answers and adapter checks

[Six models](benchmarks/open-model/lines/evidence/) made 1,008 predictions and file choices on the same 24 programs. Reading rose from 13/144 with the frozen public guide to 14/144 with short instructions and named inputs. Adding one worked example gained 32 answers and lost five, reaching 41/144. The example hurt two models. Restricting the output to four listed filenames took map-assisted lookup from 56 to 76/144. Filenames alone with that same restriction reached 75. Check a real repair next.

A [Qwen 0.5B adapter](benchmarks/open-model/lines/FIT.md#earlier-run) trained on 177 separate practice programs. Exact predictions rose from 1 to 4 of 24 with the public guide and 0 to 6 with the short guide. No complete writing answers passed with either guide, with or without training. Reviewing 14 compiler suggestions doubled the total that compiled from 14 to 28 of 48. Training lost two first-try builds with the public guide and gained two with the four examples. Keep the adapter optional and repeat on fresh problems.

A [follow-up with untuned Qwen 1.5B](benchmarks/open-model/lines/evidence/#does-giving-a-larger-model-the-first-line-help) produced six automatic passes out of 12 with each guide after seven reviewed edits across 36 replies. Three edits fixed a task. Checking the required helper calls left five complete programs with the public guide and four with each short version. Seed 42 confirmed those results. Supplying the first line led to one more build and no net gain in complete solutions.

[The recipes](benchmarks/open-model/RECIPES.md) separate test creation, manual model runs and review. We rebuilt 84 fixed inputs plus 60 each for seeds 40 and 42 on native Linux and WASI. We checked all 48 writing replies and their suggested copies on the fixed cases and seed 42. Saved reports rebuild offline. The new manual and scheduled workflows still need a run on GitHub after merge. Never use a public PR to start a model.

## Six local models and a manual benchmark

The [frozen study](benchmarks/open-model/compact/) saved 304 responses, including a paired reading LoRA run. Eight new questions and eight writing requests are a small sample. Naming inputs with shorter instructions improved exact reading from 3 to 5 of 48 attempts. Four examples tied the public guide at 6 of 48 complete programs. Both compiler edits built but missed the zero-lap case. We repeated the isolated replay and matched all 152 observations byte for byte. The [16 earlier studies](benchmarks/open-model/compact/SYNTAX.md) have separate baselines.

The [manual workflows](benchmarks/open-model/compact/ACTIONS.md) separate model requests from execution. A fresh owner dispatch must select paid providers explicitly. Review answers and suggested copies by digest. Local checks covered a live Qwen request pair, the scoring path in a network-disabled Docker container and offline mock responses from GPT, Claude and Gemini. The hosted services and GitHub-hosted dispatch still need a live check. Keep provider keys in the protected environment only.

## Earlier project benchmark results

With the earlier syntax, the first local Qwen 1.5B trial found 7 of 9 files for reading but got no exact outputs, even with simpler instructions. It located 4 of 9 files for repair and returned no usable edits. Its weather program failed compilation. The [saved answers](benchmarks/open-model/project-tasks/evidence/) preserve failures and a separate accidental repeat. The [six-model trial](benchmarks/open-model/project-tasks/#six-model-results) records 126 attempts and a separate 18 with the right file supplied. No attempt passed end to end. The models selected the right file 13/54 times for reading and 15/54 for repair. One of 15 complete build submissions compiled and missed the wind rule. Three more replies were unfinished. Repeated tasks and shared CPU time limit interpretation. The offline audit uses frozen inputs to check the original requests and rebuild the report without executing model replies. Keep the projects and results out of training.

## Check the compiled cart on Linux

The [instruction inspection](verification/rattle/README.md#check-the-linux-instructions) runs on the Linux x86-64 release built with runtime inputs. It distinguishes the cart product from decimal input parsing and checks the overflow jump, panic location and unsigned print path. The PR job and the protected Rattle job request this check explicitly. Other targets retain their existing checks.

With the wider product checks from [#125](https://github.com/blastoinc/blasto/pull/125), the combined suite passed eight instruction tests and eleven mapping tests locally. Linux and WASI each matched two direct builds and passed 41 cart cases, two release boundaries and 16 runtime checks. The protected workflow also checks 19 arithmetic proofs and rejects ten deliberately wrong models. These checks add evidence about one executable. The [proof gaps](verification/rattle/COMPILER.md) still include mapping the machine instructions to the arithmetic model.

## Find a function across Blasto files

The [project map](docs/language/documentation.md#find-a-function-in-a-project) is an offline preview after 0.4.0. The shopping example finds `grocery` in `list.blasto`, its callers `item` and `main`, and tests on lines 13 and 14. Calls stay within the file. Only an explicit request for a single match returns its code or owner-maintained notes. The private cache stores declaration details. It never supplies paths to open. Each lookup reads local source bytes again and reuses unchanged entries. The map has no effect on model requests or `fix`.

For a file-only agent, `map --save` creates a portable [shopping example](examples/shopping/blasto-map.json). `map --check` compares the snapshot to a fresh parse. Five export tests cover stale bodies, unchanged lookups, isolation from user caches, incomplete scans, edited files and symbolic links. Both commands ignore the private cache. The local Linux run passed all 264 Rust tests, 12 syntax checks and 52 documented programs. The saved map guide fit both phone and desktop layouts. The cache sets Unix permissions only on Unix so the Windows build can also treat warnings as errors.

The eight lookup tests cover equal-size edits with preserved timestamps, deleted files, broken caches, duplicate names, isolation between files, symlinks, terminal escapes and notes. On Linux the [lookup benchmark](benchmarks/project-map.py) took median times of 6.09 ms with an empty map, 3.45 ms unchanged and 4.81 ms after a sibling edit. That run used 100 tiny files and nine samples per condition while another job was active. It includes command startup with warm OS caches. Repeat on larger applications before estimating savings. The site guide and offline agent index describe the same preview. Packages and the live site are unchanged.

The [offline question exercise](ai/README.md#ask-a-question-without-sharing-the-app) used a temporary three-file project. `node ai/check-focus.mjs` rejected stale or incomplete maps, duplicate matches and a changed signature. The class and shop prompts used 463 and 509 bytes with either lookup. On six new sets of saved replies, review asked two wanted questions, stayed quiet correctly twice, missed one reminder and chose the wrong order once. No model ran or owner decision changed.

## Remove one prefix or suffix

In the source preview after 0.4.0, `text.strip_prefix` and `text.strip_suffix` use Rust’s matching string methods. They remove one exact match at the requested end. An empty search or a missing match leaves the text unchanged.

All 16 [text cases](tests/text_edges.blasto) and all 24 [catalog examples](tests/functions.mjs) passed on native Linux and WASI. The cases cover accents, repeated matches, empty strings and matches at the wrong end. Run `cargo test --locked --test text_edges -- --include-ignored` with Node.js 22+ and the `wasm32-wasip1` target to check both builds. The syntax checks and 52 documented programs passed. The live site and packages are unchanged.

## Keep one way to write a text operation

The source preview accepts `let count: u32 = 3;` and infers a type when you leave it off. Existing programs and [core syntax v1](verification/syntax/) keep their meaning. The optional type checks a value without converting it. It works for integers, text and booleans. The list rules stay the same.

When an agent mixes familiar Python, Rust or TypeScript methods into a program, [check a copy](docs/language/cli.md#save-a-suggested-fix). The compiler can translate a short list of calls into Blasto text functions and suggest missing semicolons after ordinary local bindings. Declared helpers keep their meaning. Only a requested new file can receive a copy. A failed original check stays visible. The copy still needs a behavior check. The four-example guide now ships with the development compiler. Run `blasto doc --agent=examples` to print it.

All 226 Rust tests and all 12 syntax v1 checks passed locally. Calls to a declared helper leave the full eight-edit budget available. A failed save reports its path and keeps the original diagnostic. The [function test](tests/functions.mjs) checks the exact source of a five-edit copy before running it with two names on native Linux and WASI. One contains an accented letter. Both outputs matched. The test for a failing inline expectation confirms that saving a suggestion leaves the test unchanged.

## Repeat the small model test on different programs

The [second set](benchmarks/open-model/REPEAT.md) uses the same guides, reading adapter and compiler. The adapter took reading from 9 to 12 correct out of 32. All three writing guides solved 8 on the first try and 11–14 after compiler suggestions. The four examples cost fewer prompt tokens, but the public guide solved the most tasks after compiler help this time. Keep LoRA optional. Next test how to show spaces and punctuation clearly.

All 192 reference cases matched on native Linux and WASI. We reviewed 96 original programs and 15 changed copies. The compiler reproduced every edit and all six writing score files. We checked the requested helper calls and loops in 16 distinct passing replies. The [offline audit](benchmarks/open-model/test_fresh_v2.py) checks the 224 original replies, scores and review decisions without running generated code. It also checks for repeated sources in the training sets. This is one model and two small samples.

## Check a larger reading adapter and shorter writing guides

The [new experiment](benchmarks/open-model/FOCUS.md) uses one local Qwen model. Its reading LoRA trained for 144 steps on 576 input and output pairs from 192 programs. All 768 reference cases, including 32 new predictions and 160 writing inputs, matched on native Linux and WASI. The adapter gained six answers but lost three with identical instructions. The untuned model with the named reading guide answered 19 of 32 correctly, ahead of the adapter’s 15.

Four writing examples produced 22 complete answers, or 23 with one compiler pass. The public guide gave 16 and 19. The revised examples lost two decisions compared with the original four. We checked the 96 original answers and nine edited copies before running them, then repeated the checks with the reviewed compiler. Two otherwise passing copies skipped a requested helper. The [offline test](benchmarks/open-model/test_focus.py) checks the evidence without a model. It relies on saved execution outcomes and run labels. Repeat on independent tasks with loops before recommending new defaults.

## Check four writing examples and split the reading comparison

We [checked 32 new programs and 32 new writing requests](benchmarks/open-model/CARDS.md). The public guide led to seven exact predictions. The shorter reading guide alone led to six. Naming the inputs as well raised that to eleven. Qwen often got the wrong number even when it chose the right words. Run trusted code to check predictions.

The experimental writing guide from `blasto doc --agent=examples` gave 16 complete first answers and 20 after compiler suggestions. We checked all 128 original writing answers and 24 edited copies before execution. Linux and WASI agreed on all input pass or fail decisions. We also inspected [16 distinct passing helper answers](benchmarks/open-model/cards-review.json). Applying the frozen text adapter to the same prompts reduced the counts to ten predictions and twelve programs after suggestions. Keep the CLI defaults unchanged.

The new semicolon suggestion helped two out of three new replies where it fired. One copy still repeated the pier number. In the [earlier text study](benchmarks/open-model/COMPOSE.md), replaying the whole compiler pass on known examples brought the public, short, text and adapted setups to 5, 11, 12 and 10 out of 16. Those totals include the examples that motivated the suggestion. Keep them separate from the new scores.

## Grow the training set without repeating the same task

The [training archive](benchmarks/open-model/training-v2/) combines 400 programs from four separate pilots, 96 additional examples and 12 new writing problems. The export has 508 programs and 1,272 input cases. The new problems add 12 distinct patterns by a simple comparison that ignores names and literal values. Their 47 cases passed on native Linux and WASI. Future training still needs an independent evaluation split and a check on prompt lengths.

An [owner-only workflow](.github/workflows/training.yml) can ask one selected provider for up to eight helpers. A read-only job supplies fixed cases and checks them with the SDK in isolated containers. A separate writer can create new data files on a branch and open a draft. The workflow never trains a model, merges a change or publishes a release. Offline checks cover all three provider adapters, forged cases, failed isolation, duplicate programs, missing output, branch changes and the writer's scope. The live paid workflow still needs a first run on `main`. No language or website behavior changed.

## Keep new reading questions for evaluation

The [32 reading exercises](benchmarks/open-model/fresh-reading-v2/) cover words, decisions, loops and helpers equally. Native Linux and WASI matched every expected line. Use only the source and inputs for prediction. Keep the answers out of prompts and all exercises out of training. Next, compare the same model with the public guide, named inputs and a separately trained adapter.

## Check writing and reading with the same text adapter

We [tested 16 new text requests and 16 reading programs](benchmarks/open-model/COMPOSE.md). The text guide with LoRA solved seven writing tasks, up from five without it. One flower card lost a line break. Both setups got the same 11 reading answers right with the reading guide and named inputs. Keep LoRA optional. We checked all 96 reference inputs on Linux and WASI, reviewed the 64 writing answers before running them and replayed the full study from 112 saved replies.

The [development preview](docs/ERROR_HELP.md#missing-semicolon) can now suggest a semicolon between two consecutive `print` calls on separate lines in one block. It keeps comments, still requires a checked copy and leaves the original alone. Five of six known failures received a suggestion. Those five copies passed all five checks on both targets. Two pairs contained the same corrected code. Keep the first scores unchanged and test generalization separately.

## Show the opening line and check a helper’s answer

[Sixteen new writing requests](benchmarks/open-model/INPUTS.md) tested whether a typed opening line helps a model follow input order. Complete answers went from 1 to 2 for SmolLM2 and 6 to 8 for Qwen. SmolLM2 lost one working program. Both used more total tokens. Neither solved a text task. Keep the opening line optional. All 80 reference cases passed on both targets. We reviewed the 64 replies and checked eight passing answers for the required helper or loop. The offline replay needs no model.

Two Qwen programs used `return` in a helper. The [source preview](docs/ERROR_HELP.md#finish-a-helper) can suggest replacing a final `return total;` with `total` on a checked copy. The edit requires one space, a simple name, a semicolon and only whitespace before the closing brace. Skip namespaced helpers, routes, early exits and helpers that already mention `return` as a word. A helper named `return` anywhere also blocks the suggestion. Existing programs can still use that name.

One copy passed five cases and its own test. The other passed one case and failed its own test. These were known failures, so the original scores stay unchanged. The compiler tests cover the unchanged syntax and cases where it must withhold the suggestion.

## Check fresh writing tasks on both targets

Each of the [32 new requests](benchmarks/open-model/fresh-writing-v2/) has five different inputs. All 160 reference cases passed on both native Linux and WASI. The verifier checks which tasks require a loop or helper. Use the prompts for evaluation only. Next, score first answers and compiler suggestions separately, then inspect the passing programs for required calls and loop behavior.

## Check the guides with a second model

[SmolLM2 on the same 64 tasks](benchmarks/open-model/SMOL.md) improved from 3 to 9 predictions and from 0 to 4 complete first programs. With compiler help it went from 2 to 5. The shorter guides lost one prediction and one working program after corrections. Reuse the tasks for comparison across models only. Keep them out of training. No SmolLM2 adapter was used.

We reviewed all 64 generated programs and four changed copies before running them. Native and WASI agreed on which inputs passed. Both answers that needed a final source review used the right helper or loop. The offline checks reconstruct all 128 replies, reject a model mismatch and reject changes to scores on unedited copies. We kept the guides and syntax unchanged for the opening line comparison.

## Preview character counts, byte counts and repeated text

Source preview after 0.4.0. A model used `note.chars().count()` for a postcard and `stripe.repeat(3)` for a flyer. Blasto now [suggests the library calls](docs/language/cli.md#preview-a-compiler-suggestion) on a copy. It also recognizes `note.bytes().count()`. The two counts differ for accented text. A receiver must be a plain name. Repetition needs a decimal literal. No edits to tests, declared helpers, comments or string contents. The entire copy must still pass checking.

These were known mistakes in an exploratory run with a four-example guide. Keep all original scores. Both corrected programs passed five inputs apiece on Linux and WASI. Five separate checks per target covered empty text, accented letters, an emoji and spaces. A suggestion can still produce the wrong behavior. The developer chooses whether to use it.

## Test everyday programs with one guide per skill

We froze the compiler and guides for [32 reading and 32 writing tasks](benchmarks/open-model/MIXED.md). Reading went from 13 exact answers to 17 with named inputs and the reading guide. The short writing guide took complete first replies from 10 to 18 and used about 74% fewer input tokens. One compiler pass brought that to 19. LoRA got 19 reading questions and 15 writing requests right. Keep it optional. Both skills are below the goal of 26 per set.

All 192 reference inputs matched on Linux and WASI. We reviewed the 96 generated programs, then ran the originals and checked copies independently. The [15 distinct passing answers that required a helper or loop](benchmarks/open-model/mixed-review.json) used it correctly. CI reconstructs records and checks prompts, hashes, reviews and scores without executing answers or calling a model.

Afterward, we clarified the [public guide](docs/language/agent-card.md) and added a [hint for files missing main](docs/ERROR_HELP.md#missing-main). A parser error still fails the check. The hint is fixed text and never copies program values. Measure the revised guide separately.

## Keep spaces in labels

On [16 new requests](benchmarks/open-model/SPACING.md), putting spaces inside quoted labels improved the untuned model’s first answers from 3 to 8 complete programs. After one compiler pass the scores went from 4 to 13. The same comparison with text LoRA went from 4 to 8 first and 4 to 12 after compiler help. One LoRA answer ran out of tokens. Keep the adapter optional.

After seeing two failures, we added one opt-in suggestion for `name.replace('_', ' ')`. It suggests `text.replace(name, "_", " ")` on a copy. Both arguments must be single printable ASCII characters without escapes or quotes. Keep named helpers, comments and tests intact. The original file still fails to parse and the compiler must check the whole proposed copy. The preview solved two more known cases, reaching 15 of 16 on the untuned answers with spaces inside quotes. It still missed a word. Test on new problems before drawing a broader conclusion.

All 80 reference inputs passed on Linux and WASI. We reviewed all 64 first replies and the compiler edits before execution. The [offline checks](benchmarks/open-model/test_labels.py) reconstruct both compiler versions’ copies, check all prompt and reply hashes and compare the saved scores without contacting a model or executing a reply.

## Help a model follow exact instructions

Source preview after 0.4.0. An unknown `name.lower()` or `name.upper()` can now suggest a call to `text.lower(name)` or `text.upper(name)`. These change ASCII letters. They preserve the existing library, namespace and control flow rules. The compiler checks the entire proposed copy. Tests cover declared helpers, comments, extra arguments, wrong types, UTF-8 and unrelated errors.

On [40 new programs](benchmarks/open-model/LABELS.md), the plain model predicted 7 of 16 outputs with the public guide and 13 with the reading guide and named inputs. Writing went from 5 of 24 with the public guide to 7 with the text guide and 11 when quoting the output words. One compiler pass on those quoted answers reached 16. Only one extra completion came from the two new suggestion rules. After corrections, quoting lost `basket` and `dish` to missing spaces. The text LoRA lost one reading task and two writing tasks against the same focused prompts. Keep it off by default. The 80% target on at least 30 new tasks per skill remains open.

Checked the 16 reading programs and 120 writing inputs on native Linux and WASI, reviewed the generated programs, and checked the 16 named prompts against the CLI. The new offline CI check reconstructs the saved answers and compiler edits as data. It checks the scores and training separation without executing the model's code or calling a model. All 209 Rust tests, core syntax checks, 47 documented programs and the website demos passed locally.

## Put text and numbers on one line

Source preview after 0.4.0. The compiler accepts `print("Stop ", 7)` and emits a single Rust print with one fixed placeholder per value. User text cannot control the format. Pieces are evaluated before output. The CLI tests cover 1 to 64 pieces, a missing argument, a bad type, repeated text, braces and overflow. Core syntax v1 stays unchanged.

On [24 new tasks](benchmarks/open-model/PRINT.md), the original text guide yielded 1 complete program with the prior compiler and 4 with the new one. Teaching the new form brought that to 12. The latest `doc --agent=text` includes the example. Use the matching local guide for earlier compilers. On the 32 earlier tasks, the new guide gained complete programs but regressed on `parcel`, `pantry` and `receipt`. After suggestions it passed 76 individual inputs instead of 78. Keep testing exact spacing, punctuation and the requested words.

## Label inputs and check suggested text operations

The [paired study](benchmarks/open-model/PAIRED.md) compares 32 new reading programs and 32 new writing requests. With the same untuned model, correct predictions went from 4 to 7 with a shorter guide and to 15 with a new question format. The local command `doc --read-prompt` reproduced all 32 pairs of messages. It requires an explicit file and JSON output, checks the arguments and rejects standard input. Its output includes the entire source, so review it before sharing.

On the writing requests, 2 complete solutions became 6 with the text guide. One pass of compiler suggestions took that to 9. The compiler now offers checked calls for text searches, replacements and joins on a copy. An incorrect test for a prefix still compiled. Keep behavioral tests and human review. All 160 inputs for the writing references and 32 reading outputs matched on Linux and WASI.

## Keep text training optional

On [16 new requests](benchmarks/open-model/EXPERIMENTS.md#text-adapter) the text LoRA raised complete answers from 3 to 6. On the earlier 16, the count rose from 5 to 7, with one regression. Two answers repeated code until they ran out of space. Reading fell from 8 to 4 exact answers on the same 32 programs. Use the plain model and reading guide to predict output.

We checked all 344 distinct training and reference programs on Linux and WASI. The text trial uses 64 training programs with 170 inputs. Training and evaluation share patterns. Keep model calls out of CI, the website and the compiler. No weights ship with Blasto.

## Choose a guide for the job

The source preview has separate offline guides for [working with text and predicting output](docs/language/cli.md#pick-a-guide-for-a-specific-task). The general `doc --agent` command keeps its existing behavior. The compiler includes all three guides. The website checks their examples on native and WASI.

On [16 new text tasks](benchmarks/open-model/text-writing.json) the untuned 1.5B model solved one with the general guide and five with the text guide. The text guide used 28% fewer prompt tokens. Eleven programs still failed. The reading guide makes the earlier named-input prompt available offline. No new reading score is implied.

## Include the last number

Write `1..=3` to visit all three seats. In the source preview this works for loops and generated tests. Existing `1..3` still gives 1 and 2. Both bounds are read once. Wider counting keeps the final value safe even at the largest integer. Loops reserve the full budget before starting and test ranges still share 256 cases. Core syntax v1 stays unchanged.

We replayed the original [small-model answers](benchmarks/open-model/EXPERIMENTS.md#inclusive-range-replay) after seeing this mistake in several programs. The short guide’s saved answers went from 8 to 11 complete solutions out of 32 without edits. This measures a compiler improvement on known programs. Use new tasks to evaluate the updated guide.

## Small models come first

Try `blasto doc --agent` in the latest source. It prints a short writing guide offline. On 16 new tasks the first version improved fully checked answers from two to five and used 71% fewer prompt tokens. Six answers got all outputs right. One failed its own test. Neither model retry rescued any of the eight rejected programs.

On 32 blind reading tasks, Qwen predicted four outputs with the previous guide. Naming the inputs and giving two examples raised this to eight. A separate reading adapter scored seven. [The LoRA trials](benchmarks/open-model/EXPERIMENTS.md) stay experimental. Use the untuned model with named arguments for reading and the short guide for writing. Run trusted code before relying on any answer.

The new `check --json --suggest` offers edits on request. It leaves your file and tests alone. We use the parser to tell calls apart from strings, comments and declared helpers. We reject a proposal unless a separate, ordinary check accepts the entire copy. This catches bad types but cannot guarantee the right answer. Run the tests on trusted code.

On the same 16 writing tasks we used to design these rules, four more programs passed all input cases. One skipped a required loop. We count three additional complete solutions. On 32 independent tasks with the short guide, a ferry calculator started compiling but still failed when a trip was partly full. The short guide stayed at eight complete solutions. The previous guide gained one to reach nine. Appending 22 library examples to the short guide gave nine, but still missed all eight text problems. See the [separate measurements](benchmarks/open-model/EXPERIMENTS.md#compiler-suggestions).

In the first round we verified 248 distinct training, reading and reference programs on native Linux and WASI. Use new independent programs for the next comparison. Keep the [Rattle objective](verification/rattle/COMPILER.md) and target-specific proof gaps separate from the model scores.

## Read a file of expenses

[The expense example](examples/expenses.blasto) checks each amount before printing a total. A typed `main` parameter still accepts `+2`. Explicit text conversions use a smaller rule with decimal digits and an optional minus on signed types. A 64-bit total holds even 1,024 maximum 32-bit amounts. Files with more than 1,024 parts, counting blank lines and the final newline’s empty part, need a future streaming reader.

We kept the [AI edit checks](tests/repair.mjs) numeric when compiling a suggested expression, including during generation and single-body review. The compiler gives local hints for compound assignments, immutable values and a common text call. It never asks a model automatically.

## Priorities and language compatibility

The immediate target is a useful language for everyday programs. Spend about 70% of development effort on syntax, functions and Rust-backed libraries. Keep the [fully verified compiler in Rattle](verification/rattle/COMPILER.md) as a long-term goal. The existing Rust compiler is still the development path.

- [Core syntax v1](verification/syntax/) protects specific working forms. All six programs produced the expected output on native and WASI. All six invalid programs failed on the expected line. The [grammar](docs/language/syntax.md#compact-grammar) includes additional preview syntax.
- [Count three guests](examples/guests.blasto). Split a line at each comma, ignore blank names and pass the list to a helper. Lists are borrowed at the call. Iterating can still copy individual items. List results, nesting and direct list inputs to browsers or routes remain unsupported. Name both lists before choosing between them with `if`.
- [Tested all 22 library examples](tests/functions.mjs) with native and WASI builds. Browser WebAssembly also ran a helper that splits text, passes a list to another helper and updates the original afterward. Both targets rejected bad bounds and oversized results. PHP matched 37 library cases on both targets including the new string operations. The importer rejected 36 unsupported cases.
- [Qwen 1.5B](benchmarks/open-model/) passed 0 of 8 fresh tasks with the original `llms.txt`. With a runnable example and short syntax notes it passed 4 of 8 on output, or 3 of 8 requiring the requested argument type. Rust passed 4 of 8. Blasto still missed all four harder tasks. Prioritize checked input conversion and actionable errors, then measure one correction before training. A separate local repair initially returned extra fields. We added one worked example to the local prompt and kept the strict reply checks. Qwen then suggested verified fixes for both [cart](examples/cart.blasto) and [seats](examples/repair/seats.blasto). Neither was applied. Try more unseen tasks before drawing conclusions.

## A short demo and Windows installation

The [earlier video](https://github.com/blastoinc/blasto/blob/ad53138f5ffd7c9cd23da57736f7ec270f4b1cb4/website/public/blasto.mp4) illustrates the owner's decision to request a fix and review a one-line draft. It plays on demand with a text description and no external player. The homepage uses the video in place of a separate graphic and keeps the written steps behind one link. Check the poster, playback and WinGet copy button at desktop and phone widths. The first WinGet submission was closed without a merge on December 22. Keep the signed MSI as the Windows download until the package appears in the catalog.

## Try these first

Build once from a checkout with Rust 1.88+, Cargo and a native linker.

```sh
cargo build --release --locked
target/release/blasto run examples/gate.blasto -- Alex 4 3
```

Three guests fit into four seats. The answer is `Alex`. Change `3` to `5` to see `Waitlist`. You can also change the inputs [in the browser](https://blasto.dev/#examples).

To see an AI correction without installing a model, use Node.js 22+ and the WebAssembly target.

```sh
rustup target add wasm32-wasip1
target/release/blasto fix examples/cart.blasto --reply examples/repair/cart-reply.json
```

Three $5 items cost $15. A test catches the $8 mistake. An AI assistant suggested multiplying the price and quantity. Blasto checks its saved answer on both targets. The original stays unchanged.

## Where Blasto runs and how it checks a fix

The [goals](GOALS.md#one-codebase-optimized-for-each-target) separate working command-line, Docker and web examples from the longer-term goal of supporting all kinds of software. The [first embedded test](PLAN.md#processor-coverage) needs a real board. There is no tested firmware build yet.

Table templates remain available in the [language guide](docs/language/syntax.md#put-a-price-in-a-table). The [parser](src/template_tag.rs) accepts fixed table tags and restricts `scope` to header cells. [CLI checks](tests/cli.rs) cover escaped closing tags, invalid attributes and unbalanced rows. All 179 local tests passed. All 40 guide programs matched on native and WASI. The template checker does not validate the full HTML table structure.

## From a cart helper to nineteen checked claims

The [GitHub Action](.github/workflows/rattle.yml) builds AnTT from a pinned [Rattle revision](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt) after relevant changes to protected `main` or an owner dispatch. It can read public code and has no signing, publishing or model access. The [Linux PR check](verification/rattle/check.py) runs without the proof tools.

The script reads one pure two-argument multiplication at the location Blasto reports and checks the whole emitted Rust file. It builds two math models and compares the generated [proof file](verification/rattle/Cart.antt) with the reviewed copy. Eleven [mapping tests](verification/rattle/test_mapping.py) cover operand names, types, new statements, wrong operators, missing claims, changes around the helper, mismatched release bytes, silent overflow and distinct changes that must fail the proofs.

Locally, AnTT and its second checker accepted nineteen proofs with no axioms or native answers. The calculations agree over whole numbers. Zero items cost zero, one costs its price and both totals fit whenever the price fits. Changing just the Rust operator to addition broke agreement. Changing both broke both rules. The new model checks any price, quantity and limit. It returns the exact product when it fits and no value on overflow. A version that returned zero on overflow failed the proof. Linux and WASI each printed the expected zero, passed 41 calls and handled the last safe and first overflowing prices for two items in release mode.

Four proofs cover the high and low parts of the product for any positive base. Together the parts recover the product. Both fit if the inputs do. The model returns the low part exactly when the high part is zero and agrees with checking the full product against the limit. Using the wrong high part, the wrong low part or a reversed decision failed the expected claims in three fresh caches. The model has no instruction decoder or runtime.

Six more claims cover the highest safe price. Divide the maximum unsigned value by the quantity, using one for an empty cart. The price fits, all prices up to it work and every higher price within the input range overflows. For 32-bit inputs, this agrees with checking the full product and its high and low parts. A wrong limit, one extra dollar and removing the empty cart safeguard each failed the expected proofs. A separate Python test compares the boundary formula with direct multiplication for every input pair at widths one through eight and checks five 32-bit examples. Python and the executable remain outside the proof.

Two more proofs cover the size of the intermediate result. For any input width, twice that width holds every unsigned product. For two 32-bit inputs, checking the high and low parts of the 64-bit calculation agrees with the price rule. The proof failed as expected when we kept only the low half. Both targets rejected the largest price multiplied by the largest quantity. Dropping the high half here would give a total of 1.

The release demo can become a constant at compile time. A second entry point reads the price and quantity at runtime. We checked that its generated Rust changed only as expected. Both release files on each target matched direct builds of the inspected Rust with the same toolchain and flags. Each target passed seven products, six overflows and three invalid calls. Matching builds on one machine can share a toolchain bug.

We still trust the extraction and the mapping to whole numbers. Proving runtime overflow behavior for all inputs and verifying the [compiler on each target](verification/rattle/COMPILER.md) remain open.

## A rule that stays in place during a repair

In the source preview after 0.4.0, run `target/release/blasto test examples/empty-cart.blasto`. Two $2 mugs cost $4. Adding the numbers also gives $4. The [empty-cart rule](docs/language/syntax.md#test-a-rule-across-several-prices) catches that mistake. It checks every whole-dollar price from $0 through $15.

- [The compiler](src/frontend/test_ranges.rs) turns each value into a concrete test before building the program. This keeps the same test and repair paths. It adds no loop to the app. Each failure shows its inputs and the line where the rule starts. The expected value can use the range number, never a calculation being repaired.
- The source preview accepts quoted text in a range test. Reports keep the original spelling and escapes. The [range tests](tests/range_text.rs) cover text inputs and answers, coverage counts and both size limits. With the WASI target and Node.js 22 or later, run `cargo test --test range_text -- --include-ignored` to check both targets.
- [Native and WASI](tests/repair.mjs) agreed on the 17 calls and all 15 failures in a broken copy. A shortcut failed only at $15. A correct saved answer passed all 17 checks. [The draft test](tests/draft.py) also rejected a suggestion that passed three ordinary tests and two extra tests. The correct simulated draft preserved the rule. No model or real GitHub draft was needed for this test.
- Reject empty ranges, out-of-range argument types and more than 256 generated cases in the combined source. [Private rules](tests/hidden.mjs) use the same limit and stay out of model requests. Do not put secrets in inline tests.
- [Rattle](https://github.com/anthropics/rattle#overview) inspired the comparison with formal contracts. Blasto supplies evidence for the selected inputs. It makes no proof or speed comparison. [Save the example](docs/EXPLORE.md#keep-the-example-as-a-test) after choosing the right answer.

## Keep a bug from coming back

In the [seating example](docs/EXPLORE.md#compare-two-answers), both versions count children correctly. One forgets an adult who comes alone. The developer decides that one adult needs one seat. The source preview can [save exactly that test](tests/explore.mjs) without editing either program.

- `explore --expect` repeats the search and checks the call, the first finding and the answer’s type. The answer may differ from both programs. `--save-as` creates a new file only after the existing checks pass. The finding still exits with status 1. Agents can look for `example.saved`.
- `test --extra-tests` shows the filename, line and answer on failure. Both targets caught the missing seat, including in a file with no existing tests. The extra file also worked with coverage. `fix --hidden-tests` keeps the test out of AI requests. Neither command treats a private case as permission to start a repair.
- Keep this as one example. A rule about every possible number of guests needs a separate decision. [Try a rule](docs/EXPLORE.md#try-a-few-more-guests) in a separate file for zero through three adults. It shares the same limit of 256 generated cases. Measure larger samples before raising it.

## One template syntax for Blasto pages

The [ticket desk](examples/browser/page.blasto) builds both sets of headings with one template. The `cgi` flag selects the price path at build time. Both builds ship the same JavaScript and keep Blasto source out of the public directory. The [hosting check](examples/browser/test-hosting.py) compares native and WebAssembly pages, including the escaped text and the exact price path.

The homepage uses templates for visible labels, versions and copy commands. Its rendered HTML matches the previous page byte for byte. The Cloudflare guide shows a short template beside the greeting. Keep fixed links, controls, scripts and style rules outside variable text. HTTP handlers continue to return JSON.

## Shared hosting and standalone servers after 0.4.0

The [ticket desk](examples/browser/) uses one price function for a Worker, a standalone program or CGI. Use `.blasto` for source and `.cgi` for the generated executable. The browser files and CGI folder are built separately. Only the executable belongs in the host's CGI folder.

- [CGI](examples/browser/cgi/) handles one GET request per process. The server and CGI use the same query rules, status codes and JSON. The CLI tests cover invalid fields and paths, Unicode, panics, body rejection, missing routes and failed builds. CI also checks the six-file upload folder and calls its executable.
- [Local hosting tests](examples/browser/test-hosting.py) exercised Apache 2.4 with CGI and the standalone server behind Apache and Nginx. Each returned $20 for five tickets. Chromium verified all three at phone and desktop widths, including offline seating and an explicit price request. The tests reject extra prices, repeated fields and invalid methods. The Apache CGI test runs with the standalone server stopped.
- No real cPanel account was used. Confirm native CGI, `PATH_INFO`, permissions and binary compatibility with the host. Check customer traffic and process start costs before considering FastCGI. An Apache-specific module would need separate maintenance and share the web server's process.

## Call a Blasto function from JavaScript after 0.4.0

- In the [ticket desk](examples/browser/), `shop.seating(5)` returns **Two rows**. The compiler generates `blasto.mjs` and `program.wasm` from one selected `!pure` helper. It checks the original `main` but the page never calls it. Files with server routes are rejected.
- JavaScript checks inputs and matches the function name and types against a WebAssembly custom section. This catches a mismatched interface. Use trusted builds only. Each synchronous call starts a fresh WASI instance and reads one result. Heavy work can block the page. Measure repeated calls before adding direct WebAssembly exports or background execution.
- [Node checks](tests/browser.mjs) cover native agreement, types, limits, wrong files, overflow and recovery. In Chromium at desktop and phone widths the page downloaded one seating module. Changing the count worked offline. The price button alone requested a quote and five tickets cost $20. The server source and compiled Worker stayed outside the public folder. The three existing blasto.dev demos retain their own isolated runner.

## Live Cloudflare example

The Cloudflare guide uses the same navigation and GitHub button as the homepage, documentation and contact page. The site check compares the four headers. Shared styles keep the same links visible at each screen width.

[The guide](https://blasto.dev/cloudflare/) demonstrates all three paths. Blasto builds the page. Clicking **Run on Cloudflare** requests a greeting from a single server function. The cart stays in a separate browser worker. The server adapter passes only the UTC hour to the compiled function. It returns the text with a timestamp and an optional Cloudflare data center code. Public inputs cannot set the hour or supply code. The response requests no caching.

Offline checks cover all 24 hours, invalid input, missing data center codes and the fallback to static assets. Live checks compare the server time and greeting, the pages, scripts, security headers and missing page. The site now uses Workers requests for this endpoint. Monitor usage before adding more server examples. No new credential or package release is needed.

## HTML templates after 0.4.0

Try `target/release/blasto examples/shops.blasto`. Two shops appear in a list. The compiler checks a [small set of tags](src/template_tag.rs), names and block structure at build time. [Templates](src/template.rs) use the existing HTML escaping rules. A name can only fill a text slot. A template produces an ordinary string, so the caller must still place it in an HTML text context. Keep attributes fixed. Dynamic URLs, scripts, styles, external files and raw substitutions are outside this version.

- The [homepage](https://blasto.dev/blasto/) uses templates for package titles, step labels, provider summaries and command labels. Compare the complete page before and after changes on native and WASI. A template should need no interpreter or browser library.
- Check the [tests](tests/cli.rs) for wrong names and types, literal values that resemble template instructions, both branches, scope and output limits. Template loops use the range loop allowance and trigger the same restrictions on AI repairs. Keep browser demos prebuilt.

## PHP imports and the homepage after 0.4.0

[The PHP adapter](src/import_php.rs) uses the maintained Tree-sitter PHP grammar. The [shared import driver](src/import.rs) handles the input limit, syntax errors, function selection, dependencies, cycles and final compiler check. `--list` gives an estimate. Only a successful conversion produces checked source. We do not execute PHP during either operation.

- [PHP comparison tests](tests/import-php.py) use a pinned 64-bit PHP 8.4 image without network access. They compare results with generated native and WASI programs. These cover tickets, branches, local values, helper calls and JSON escaping including emoji, slashes and control characters. They also check that unknown calls, flags, mixed arrays, coercions and unsupported dependencies cannot produce a partial file.
- The checked-in [library names](src/builtins.rs) map to [small Rust implementations](src/builtins.rs.template). No arbitrary crate may be selected by name. Ordinary programs can still borrow text. A program using the new text functions uses owned strings. This makes returning generated text safe, but copying large strings can cost time and memory. Join, JSON and HTML output have a 1 MiB limit per operation. This does not prevent all memory exhaustion. Measure it before recommending these functions for large inputs.
- [The homepage](https://blasto.dev/blasto/) renders to static HTML at build time. The [Cloudflare guide](docs/CLOUDFLARE.md) traces that page, a browser demo and a separate API request. CI compares it byte for byte with a WASI render. The demo worker, scripts and styles stay separate. Keep the contact and documentation pages static for now. New HTML requires reviewed markup, escaped text and fixed link destinations.
- The first compiler build needs a C compiler and downloads locked dependencies. Future Cargo releases verify the package without credentials, compare the rebuilt archive checksum and avoid executing dependency build scripts in the upload step. The [notices check](packaging/notices.py) covers the compiler lockfile. Use `blasto --licenses` to read the notices. SDK, Homebrew, Docker and CI fetch dependencies before their offline compilation step. The shipped 0.4.0 formula stays pinned.
- Check the release binary’s help for `--list`. The installed 0.4.0 CLI still accepts only one integer function. There is no package release for this development work.

## Language work after 0.4.0

Run [the lunch example](examples/order.blasto) from a current checkout. The prices add up to 9. The example in the comment runs only when explicitly selected with `test --doc`. Static analysis also finds the ordinary test and the call from `main`. The development binary still reports 0.4.0. Check for `explore` in the help before using these features.

- The [menu example](examples/affordable.blasto) counts two prices of $5 or less. The development compiler accepts `for price in prices`, `if` statement blocks, `else if`, optional `else`, `while`, `break;` and `continue;`. When `if` produces a value, it still needs a value on both sides. The [syntax guide](docs/language/syntax.md#check-each-price) shows both forms.
- For a missing `in` or opening brace, the parser shows a complete `for` loop for `main`. The [loop checks](tests/loop_guidance.rs) verify the JSON line and column, check both suggested loops and confirm the file stays unchanged.
- The CLI and WebAssembly tests check scoped names, skipped items, nested loops, coverage and the exact limit. A `while` loop spends one iteration each time the body runs. Lists and ranges reserve their full length, even when you exit early. Keep that rule predictable for existing programs.
- Lists have fixed lengths and can hold scalar values or flat records. All loops share a per-execution budget of a million iterations. This limits loop work, without limiting every kind of computation. Repair, generation and `diff --only-body` decline programs with loops or mutable bindings.
- The [comparison](docs/CHANGE_REVIEW.md) covers one file. It reports edits to ordinary tests and attached examples separately, without running them. Check permissions outside the file separately. [Exploration](docs/EXPLORE.md) tries up to 256 pairs and compares native and WASI answers. It gives evidence within the search range. Only use trusted programs.
- [Recovery hints](docs/ERROR_HELP.md) use a small set of recognized errors. Some depend on the underlying Rust compiler's wording. The [Worker check](docs/language/worker.md#check-before-building) cannot verify a remote deployment, account limits or traffic.
- Local checks included Rust tests, CLI fixtures, generated OpenAPI versus HTTP responses, a Worker, native and WASI runs and the [simulated incident workflow](examples/alerts/README.md#follow-a-crash-to-a-draft). The original endpoint remained unchanged after the sample draft. No live model or provider account was needed.

## Give a useful reply when an item is missing

Run `target/release/blasto examples/menu.blasto` from the source preview after 0.4.0. There are two items. Asking for the second prints `Soup`. Asking for the third prints `No item here.`

- Use `if let item = items[position]` for one lookup or `if let count = u8(value)` for one conversion. Each evaluates its input once. The result exists only on success. Keep a final `else` for the other case. Ordinary indexing and conversions still stop on failure.
- The compiler uses the same checked operations for both forms. A missing item cannot silently become the first item. An oversized number cannot wrap to a smaller one. Grouping a large decimal literal in parentheses now preserves its range.
- [Six requests](tests/menu-cases.mjs) check the standalone server, CGI and the prebuilt Worker module locally. A missing item gets the app's reply. A negative or oversized position gets HTTP 400 before the app runs. The next valid request works. [List tests](tests/growable.mjs) compare native, WASI and browser behavior. [CLI tests](tests/cli.rs) cover scope, types and release builds.
- Each check covers one operation. A failing argument still stops before that check. Use the separate statement below to check an edit.

## Keep the list after a failed edit

In the source preview after 0.4.0, run `target/release/blasto examples/remove-item.blasto`. Trying to remove the second item leaves the milk in the cart. Change the position to zero to remove it.

- `if try` handles one `push`, `set` or `remove`. A final `else` is required. Edits stay visible as statements. Calls and variables named `try` still work. A plain update still stops on a bad position or a full list.
- An update with too few or too many arguments shows the expected call using your list name. The [list checks](tests/list_guidance.rs) verify error positions for plain updates and `if try`. They also cover mistakes inside an argument and helpers with the same names.
- Every form checks the position and applicable limits before changing the list. [Tests](tests/growable.mjs) compare native, WASI and browser results at 1,024 items and 1 MiB of text. A replacement one byte too long fails. Removing another item then frees room to add one. [Compiler checks](tests/cli.rs) reject writes through a view or during iteration.
- The [Linux SDK check](packaging/sdk/test.py) runs the example and builds the pantry with an empty tool search path. The [save test](tests/cli.rs) fills a cart with 1,024 records. A rejected addition prints a friendly error, leaves the input alone and creates no new file.
- This handles the update itself. A bad argument can still stop before the edit. Earlier edits stay in place. The failure branch gets no error details. Files with updates remain outside automatic expression repair.

## Tell an empty list from a damaged one

Run `target/release/blasto examples/first-item.blasto` in the source preview after 0.4.0. A full list gives `Milk`. An empty one gives `Your list is empty.` A missing bracket gives `Check your list.`

- `if (const items: string[] = JSON.parse(saved))` reads the complete list once. Use its name only on success. A required `else` handles damaged input, a type mismatch or a list over the decoder limits. An ordinary declaration keeps its strict behavior. Both forms share the same reader.
- [Stop a bad save](examples/check-list.blasto) with `fail` in `main`. A fixed message avoids echoing the input. `--save-as` keeps the output private until the process succeeds. These new forms stay outside automatic expression repair.
- [Native, WASI and browser checks](tests/decode.mjs) distinguish a valid empty list from malformed data, reject a 1,025th item and read good data on the next call. [CLI tests](tests/cli.rs) check scope, type errors and a failed save after partial output.
- A check on the decoder covers decoding only. The example uses a second check for the first item. The program cannot recover from a failed expression that prepared the text or an input rejected before `main` runs.

## Find the bad item in a saved list

In the source preview after 0.4.0, [give the pantry a number instead of a name](docs/language/cli.md#find-the-bad-item). Native and WASI commands point to the second item. They stop before printing a new list.

- Strict and guarded reads use the same decoder. It tracks the item number and the declared field while reading each value. Only a strict failure formats a message. Field names come from the source declaration. A bad key in the input gets the fixed message `unknown field`.
- [Saved list checks](tests/decode.mjs) cover repeated, missing and unknown fields, wrong types, bad separators, integer bounds and item 1,025. Synthetic private text must stay out of errors. [File checks](tests/streams.mjs) include the documented pantry mistake and a broken escape.
- Browser calls can still throw a generic exception. The [example with a fallback](examples/first-item.blasto) takes the same quiet branch on all three targets.

## Ask for a smaller list

In the source preview after 0.4.0, the [save example](examples/check-list.blasto) asks you to check a bad name or shorten a list that exceeds the limit. Both failures cancel the save.

- [Check the list size](docs/language/syntax.md#check-the-list-size) with `else (const tooBig)`. A guarded `JSON.parse` can give its failure block one read-only boolean. A plain `else` still handles either problem. An existing `else if (full)` still checks your variable.
- The [reader](src/decode.rs.template) separates size limits from invalid data before formatting any message. It checks the input bytes, decodes each item and then tries to add it. A bad item at position 1,025 fails the type check first. A valid extra item hits the size limit. Neither branch gets a partial list.
- [Compiler checks](src/frontend/guards.rs) and [CLI tests](tests/cli.rs) cover single evaluation, scope, name collisions, source lines and mixed conditions. [Decoder tests](tests/decode.mjs) compare native, WASI and browser results. A direct [reader test](src/frontend/growable.rs) checks the 1 MiB boundary because the browser and standard input can reject larger values before the decoder runs.
- Website checks exercise both messages and confirm the output name is still available for a good save. Browser storage still belongs to the host.

## Use a real file with the pantry program

Build the [pantry example](docs/language/cli.md#read-a-grocery-list-from-a-file) from the latest source after 0.4.0. Run `./pantry Bread < yesterday.json` with `["Milk"]` in the file. The result is `["Milk","Bread"]`.

- `@stdin` marks one string parameter on `main`. The shell opens the file. No helper can open a path. Check argument errors before reading. Reject a terminal, invalid UTF-8 and streams over 1 MiB. Keep tests, web handlers and automatic expression repair separate from this input.
- [Native and WASI tests](tests/streams.mjs) use real input and output files, reopen the list, add the same name twice and compare exact bytes. The CLI tests check documentation, parameter placement and errors.
- Use `blasto run --save-as` to save a new copy. Stage the output after a successful run, sync it and link it under a fresh name. Refuse existing files, links and results over 1 MiB. The destination folder must support hard links. An abrupt interruption may leave a private temporary directory. This protects the old copy. It gives no power-loss guarantee for the new name. On Linux, two writers tried the same name. Exactly one succeeded. Interrupting a run that was waiting for input left the destination absent. Replacing an existing file and coordinating shared edits remain future work.

## Reopen yesterday’s groceries

Run `target/release/blasto examples/reload.blasto` from the source preview after 0.4.0. The program reads `["Milk"]`, adds bread and prints `["Milk","Bread"]`.

- Keep the item type in the declaration. `json.decode` reads one list directly and checks every value against that type. It accepts flat records in any field order. It rejects missing, repeated and extra fields. This keeps an app from silently dropping information when it saves a list again.
- Programs that only encode JSON leave out the reader. The decoder uses safe Rust and needs no extra library. It limits the input to 1 MiB and the result to 1,024 items. The browser bridge still limits string inputs to 4,096 bytes.
- [Compare reloads](tests/decode.mjs) on native, WASI and browser builds. Check duplicate names, non-English text, damaged input, wrong types and a fresh call after failure. CLI tests also check the largest integer values.
- The program takes text from its caller. A strict read ends the call on bad data. Use `if let` when the caller can handle an error.

## Two cartons of milk

Run `target/release/blasto examples/groceries.blasto` in the source checkout after 0.4.0. Checking off the second carton and removing the first leaves a checked carton. The program prints `true`.

- Start empty with `let mut cart: [Item] = [];`. The brackets say which kind of item the list accepts. Only the original list can use `push`, `set` and `remove`. A second name borrows a read-only view until its last use. Reading an item by position gives you a value you can keep.
- Each list allows 1,024 items and 1 MiB of UTF-8 text across all fields. Replacing or removing an item releases its share. These limits count contents, excluding spare storage and allocation overhead. They do not cap the whole program.
- [Cross-platform checks](tests/growable.mjs) cover identical names, escaping, invalid positions, both limits and recovery on the next browser call. Local changes stay outside automatic expression repair. The [browser app](examples/shopping/) still uses JavaScript for its live list and storage.
- The [pantry command](examples/pantry.blasto) now separates reading a saved list from updating it. Use `--save-as` for a separate copy.

## A name and a price in one record

Run `target/release/blasto examples/products.blasto` from the latest checkout after 0.4.0. Tea and soup cost $9. Use `doc examples/products.blasto --json` to read the field names and types without seeing the values inside the function.

- A record has 1 to 16 scalar fields. A file can declare 32 types. The compiler checks all fields, including when the type appears below the code that uses it. Reading a field leaves the record available for another use. A record can live in a fixed or growable list.
- Blasto checks the whole set of field names before suggesting a spelling. It lists missing fields in declaration order with example values. The [record checks](tests/record_guidance.rs) compare terminal and JSON messages, cover ambiguous spellings and repeated fields, and check that values and comments stay out of those errors.
- `json.encode` writes fields in declaration order. Tests cover strings, booleans, numbers, escaping and the shared 1 MiB output cap. The compiler uses owned text in files with records. Passing a named record to a helper borrows it for that call. Reading a text field, returning a record and copying items out of a list may still copy data.
- Ordinary `diff` shows which record definitions changed. Expression-only edits, including live trials, reject files declaring records. Keep extra tests limited to tests. Future work includes saving changes to a chosen file.

In the [tea example](examples/tea.blasto), `tea()` gives the entire product to `price`. Both helpers are marked `!pure`. Passing a record leaves the caller’s copy intact. Tests check that two different record types cannot be swapped even if all fields match. The compiler keeps the existing inputs and results for `main`, web routes and JavaScript. Test suggestions still need individual values.

The [record benchmark](benchmarks/records.py) checks whether a product is affordable at 100,000 different budgets. On one shared Linux x64 machine with Rust 1.88, the median for a four-byte name went from 2.134 ms to 0.885 ms. For a 4,096-byte name it went from 7.414 ms to 0.885 ms. Each build ran 101 samples per name length, including startup. The earlier compiler was `be33ae6`. These are local observations on one short program. The compiler can simplify the loop. Tests check the generated borrow and the result without imposing a timing threshold.

The [shopping list](examples/shopping/) uses a Blasto template at build time, then creates each item as a Blasto record in WebAssembly. JavaScript updates the page and stores the list locally. A single build joins the page sections with the trusted assets. The offline file and server index are identical. In Chromium, adding, checking, removing and undoing worked offline. Reopening the page in the same browser profile kept the changes. A separate check covered unavailable storage and a damaged saved list. Browser storage can be cleared. No server receives the list.

## Namespaces in one file

In the source checkout after 0.4.0, run `target/release/blasto examples/totals.blasto`. The cart prints 10 and the invoice prints 12. Run `target/release/blasto doc examples/totals.blasto --affected cart.total` to see who uses that total. No imports or package downloads occur when resolving these names.

- Use one dot and spell the name in full. The compiler keeps `a_b.c`, `a.b_c` and `a_b_c` distinct and reserves library prefixes. The tests check forward calls, typos, duplicate definitions, comments, coverage on both targets and plain web entry points.
- Keep browser exports and route names simple. They can call grouped helpers. Model commands, saved repairs, strict change checks and live fixes still require a plain target. Tests check that a qualified target cannot trigger a model request or overwrite the source.
- Next, design visibility and imports across files. Keep one-file programs useful without any project setup.

## Decisions to review

| Decision | Why | What we checked |
| --- | --- | --- |
| Ask for a repair only when a test fails. | A passing program needs no repair call. | [Fix](docs/language/fix.md) makes one request with the signature, calculation and first failure. [Generation](docs/language/generation.md) fills one missing calculation. Both local server formats passed with synthetic replies. Real model quality remains unmeasured. |
| Make saving a separate choice. | Keep an assistant from silently rewriting a file. | [Tests](tests/fix.mjs) cover preview, failing suggestions, a concurrent edit, an existing backup and a successful `--apply`. Verified fixes get an independent backup, even if an editor can still write to the old file. No deployment is triggered. |
| Generate safe Rust and build HTTP support into the server. | A standalone server can run without a separate language runtime. | [Local HTTP](docs/language/web.md) passed the greeting, 606 prices, invalid queries, concurrent requests and overflow recovery. The [Worker prototype](docs/language/worker.md) passed locally in Node and Wrangler. It has no public endpoint. |
| Import a small PHP function first. | Preserve behavior before tackling a whole application. | [PHP, imported and handwritten code](examples/migration/) agreed on 606 prices across five runs covering PHP and both Blasto targets. The importer rejects unsupported syntax. It cannot convert a PHP application. |
| Offer the small CLI and an optional [Linux x64 SDK](packaging/sdk/). | Agents can start in a clean workspace. | The initial offline kit was about 166 MiB and ran without development tools on PATH. The expanded checks cover guest inputs and PHP import. The SDK requires compatible Linux system libraries. Model and replay commands still use Node.js. |
| Keep examples easy for a new programmer to follow. | Start with a familiar task, show the result and put the reference details last. | [Eleven documented programs](docs/language/) produced the expected native and WASI output. The [agent index](https://blasto.dev/llms.txt) points to short chapters. Tests check the JSON against the compiler. |

## Release lookup

The [0.4.0 rehearsal](https://github.com/blastoinc/blasto/actions/runs/50457386064) reached the WinGet availability check after building the native archives. GitHub returned HTTP 403 on an anonymous release lookup. Both availability checks now use the workflow's built-in read-only access. The [offline test](packaging/windows/test-submit-winget.py) checks that the reader cannot create a branch. The separate submission job still requires `WINGET_TOKEN`.

## Registry guides

Use a [short Cargo guide](packaging/crates/README.md) for the package and keep the GitHub homepage separate. The packaged npm and Cargo instructions point Windows users to the latest signed release. They can outlive the current installer, tags and pending WinGet review. Check both archives before publication. Only the repository and website track the current rollout table.

## Packaging 0.4.0

The [release run](https://github.com/blastoinc/blasto/actions/runs/50458480990) tested the Homebrew formula and pushed its branch. Repository permissions prevented the workflow from opening a PR. We opened [the formula PR](https://github.com/blastoinc/blasto/pull/23) separately and kept the existing permissions. Check individual destinations before retrying any job. Verified the public npm and Cargo versions, both Linux architectures on Docker Hub, and the checksums of all four GitHub downloads. The [WinGet rehearsal](https://github.com/blastoinc/blasto/actions/runs/50458408274) passed. The first catalog review is still pending.

We also ran the [PHP cart](examples/migration/cart.php) through the existing Rust importer. Three items at $5 each produced $15 in the Blasto example. The proposed [parser comparison](PLAN.md#8-convert-existing-projects-and-reuse-their-packages) adds no dependency to this release.

Check each destination independently. The Windows submission now defers a second new-package PR while Microsoft reviews the first. The [guard tests](packaging/windows/test-submit-winget.py) use simulated responses. Check the original submission before rerunning the WinGet channel. The npm package still includes a separate Windows build. Use GitHub downloads for the signed installer.

## From a crash to a draft

Choose a saved provider with `--configured`. Hosted calls can send code and cost money before a GitHub confirmation appears. The [owner guide](docs/language/connect.md) shows the two modes. The local CLI asks for confirmation by default when opening a draft. Crash automation requires an explicit repository, one arithmetic crash and independent tests. Personal repositories on `main` only. The separate owner-run GitHub workflow still defaults to Auto PR when the owner requests a real repair.

[Draft tests](tests/draft.py) simulate GitHub and providers. They check that the wrong owner, revision, prior draft, duplicate attempt, CI or an ordinary wrong answer blocks crash automation. The separate [queue example](examples/alerts/QUEUE.md) previews by default and claims at most one recent incident. A failed attempt consumes the budget. Because alerts contain no user inputs, a human must first check that a test captures the right problem. No production incident, paid model or live draft was used in these checks.

The [cloud input examples](examples/alerts/CLOUD.md) read small filtered batches through provider tools. Direct vendor OAuth and a managed receiver remain future work. Verify account permissions, volume and costs before connecting any production source.

## What uses the cart total?

In the latest source after 0.4.0, run `target/release/blasto doc examples/migration/cart.blasto --affected total`. It finds the direct call from `checkout`, the indirect call from `main`, `GET /cart` and two tests. This is a list of possible uses in one file. Run the tests separately to measure calls.

The [CLI checks](tests/cli.rs) cover cycles, duplicate calls, unrelated routes and a route on the selected function itself. The JSON keeps earlier caller and test entries and adds `direct_callers` and `routes`. A missing field in an older compiler means unknown.

## Compare receipts with a pretend menu

The [local test kit](tools/test-kit/README.md) checks named helpers with compiler coverage and supplies ordered price lookups to a browser build. Two Blasto tests covered both helpers and three receipts matched. Four regression tests passed, including blocked snapshot changes after a failure. Mocks currently accept one unsigned 32-bit input and return the same type. Coverage measures helper calls in ordinary tests.

## Finding missing tests

Use Blasto 0.4.0 or later. [Coverage checks](tests/repair.mjs) counted direct and indirect calls on native and WASI builds, including a call on the expected side of a failed test. The skipped branch and `main` added no calls. The [CLI tests](tests/cli.rs) also check that plain tests keep their existing JSON format.

The [suggestion tests](tests/suggest.mjs) used saved replies and two local mock servers. They rejected stale replies, extra fields, incorrect argument types and attempts to inject code. A program that would fail if run still produced suggestions. [Mocked hosted requests](tests/model.mjs) sent only the helper signature as program context. No live model was evaluated. The programmer still needs to choose useful cases and independent expected answers.

## Keep working while a local cart rebuilds

Use the [cart walkthrough](docs/language/migration.md#keep-the-cart-open-while-you-edit) from a checkout after 0.4.0. A bad edit returns $8 in the test. Refreshing the page still gives $15.

- Start with a trusted copy. Type `reload` to check a snapshot. The [preview](examples/migration/cart_dev.py) runs native and WASI tests, builds CGI, compares five totals with PHP, checks four invalid requests and checks the source again before replacing the executable. It never rewrites the file.
- Python holds the local address. Each request calls the compiled Blasto program with just the CGI input it needs. A private folder holds the working executable. There is no model call, HTTP reload route or production deployment.
- The [Linux test](examples/migration/test-cart-dev.py) checks replies during a paused build, after a missing file, pipe, syntax error, failing test, wrong total, invalid input accepted by mistake and a newer save. It verifies that a valid change accepts a wider price range, then loads the repaired cart and sees the original range again.
- The preview requires a working first build. It checks the sample's behavior before switching. It cannot catch every bug or roll back a later failure. Next, let other projects supply independent checks without adding Python to the Blasto server.

## Check one cart in the browser and on the server

The [cart](examples/migration/cart.blasto) reuses the exact helper printed by the PHP importer. The [comparison](examples/migration/cart.py) checks five inputs against the original PHP, a native executable, WASI, the browser build, a standalone HTTP server and local Wrangler. Three $5 items returned $15 everywhere. The empty cart returned zero. The [browser demo](https://blasto.dev/#examples) uses the same source.

The Worker compiler reads the parsed `@GET` declarations and emits one WebAssembly module, a JavaScript adapter, route metadata and a local Wrangler configuration. The adapter validates each request and starts a fresh instance. The compiler generates the route list from the same declarations used by the native server. Tests with the greeting and pricing routes also passed 606 independent prices and malformed request checks. This verifies local behavior only. The experimental service has no public endpoint.

The [repair comparison](examples/migration/#repair-an-imported-cart) deliberately added the price and quantity after import. Three $5 items cost $8. A saved answer that assumed every item cost $5 passed the visible tests but failed for four $4 items. The correct multiplication changed only the helper and preserved a backup. Five totals then matched PHP in the native program, WASI, the browser module in Node.js, Chromium, native HTTP and a newly built local Worker. Both HTTP targets rejected four invalid requests. The check makes no model call.

- Build the browser module from the repaired file. Compare its first function with the PHP import before compiling it. [The shared test](examples/migration/cart-browser.mjs) checks that only `total` is exposed, rejects an unsafe JavaScript number and preserves a large `BigInt` exactly.
- CI runs the generated module in Node.js. Use [`--chromium`](docs/language/migration.md#check-the-repaired-cart-in-a-browser) to run the same checks in a real browser. Playwright supplies only a test page, two scripts and the prebuilt WebAssembly module in memory. It blocks all other page requests. The checkout route and saved replies stay private.
- The pinned PHP container reads this repository’s cart sample through standard input. A private checkout had blocked the container user from reading the file. This avoids a directory mount or a permission change. Keep this check limited to the trusted example.

## First speed measurement

One run of the [pricing benchmark](benchmarks/) compared 6,060,000 calculations per sample over 101 samples on a shared AMD EPYC 9V74 Linux x64 host with Rust 1.88.0. The median was **7.36 ms for generated Blasto code** and **7.05 ms for handwritten Rust**. Both used the same Rust compiler, driver and optimization settings. The numbers include the loop and checksum work. They exclude compilation, startup and model calls.

Repeat with `python3 benchmarks/pricing.py --samples 101 --json`. Timing varies with host load. This small arithmetic workload says little about application speed, memory use or model efficiency.

## Hosted suggestions with local checks

The preview can contact [OpenAI, Anthropic or Google Gemini](docs/language/fix.md#use-a-hosted-model) without a local model server. This requires `--remote`, a model ID and a provider key. The selected calculation, signature and public examples can include sensitive values. Inspect them before authorizing an API request. Generation sends the direct examples for the selected helper. Repair sends one failing direct example. Each command allows at most one request. The API may charge for it.

[Adapter tests](tests/model.mjs) and [CLI checks](tests/remote.mjs) use synthetic responses. They check provider selection, key handling, output validation, refusals, error handling and clean programs that skip the request. These automated tests use no provider accounts. The separate owner-run trials below tested one real hosted provider and a model running locally on GitHub.

[Extra tests](tests/hidden.mjs) stay outside the model request. A proposed calculation passed the three public shopping cart examples but failed for a cart with four items. Blasto refused to save it. Tests also cover a changed test file, invalid examples, and preservation of the original and its backup. The sample tests in GitHub are public. Real evaluation cases should be stored separately.

## Owner-only example checks

[GitHub Actions setup](docs/GITHUB_ACTIONS.md) describes the manual `Test Blasto examples` workflow. Only the repository owner can run the jobs on `main`. The workflow checks the original and rerun actors. Tests alone never request a key or model. A separate choice allows one proposal after a failure. Hosted credentials belong in `blasto-models`. The [Windows signing environment](packaging/windows/SIGNING.md#connect-an-existing-public-trust-profile) is separate.

The [CI step](.github/workflows/build.yml) checked 15 assertions in five examples on native and WASI. [Workflow tests](.github/scripts/test-repair.py) covered a passing suite, a failing calculation on `main`, unrelated failures, forks, public PRs and target disagreements. Only eligible failures on `main` expose the repair link. The manual picker labels the real examples `WORKS` and the deliberately broken demo `BROKEN`. Synthetic replies verified a cart fix in a temporary copy, rejected a proposal that failed the extra example and produced a patch for a deliberately broken copy of the tickets example. The working example failure stayed red. The tests never edited the checkout. The owner’s [test-only result](https://github.com/blastoinc/blasto/actions/runs/50449103694) passed 15 checks per target and skipped model jobs. In separate owner trials, [Qwen on the runner](https://github.com/blastoinc/blasto/actions/runs/50449173345) and [Claude](https://github.com/blastoinc/blasto/actions/runs/50449292832) each corrected the $8 cart to $15. Both suggestions passed three visible tests and one extra test on both targets. This is evidence for one calculation. It does not establish a general success rate or compare model cost.

### Drafts for real failures

The [manual workflow](docs/GITHUB_ACTIONS.md#open-a-draft-pr-for-a-real-regression) runs tests by default. After the owner selects **Try a fix**, Auto PR is on by default for the first eligible real failure. Public PRs can report failures but cannot request a repair. It rechecks a revision-bound reply without model keys on a fresh runner. Only the last job can write to GitHub. It accepts one calculation in the expected helper, requires the tested main commit and creates a new branch. The original failure stays red. The demo cannot create a draft. The workflow never merges or deploys a change.

[Local checks](.github/scripts/test-repair.py) verified the handoff without a second model request and blocked stale, misdirected, malformed and failing suggestions. [Simulated GitHub tests](.github/scripts/test-repair-pr.py) covered a draft, a moved branch, conflicting refs, unauthorized actors, unrelated edits and a link for manual submission. Live draft creation awaits a real regression. The integration cannot inspect the repository-wide Actions PR creation setting. Review every draft and wait for CI and Codex.

[Model setup](docs/GITHUB_ACTIONS.md#use-the-setup-script) offers editable suggestions for small hosted models. A [simulated GitHub CLI](.github/test-blasto-setup.py) verified creation of a restricted environment, separate variables and secrets, preservation of existing values, and refusal of a wildcard policy. No real API keys or GitHub settings were used for that test.

## Windows signing rehearsal

The [standalone signing workflow](packaging/windows/SIGNING.md#test-one-signature-without-making-a-release) can check one executable from the reviewed main commit without a matching release tag. This test uses the protected environment, verifies the expected individual publisher, signature and timestamp, then discards the executable. The release route keeps the separate MSI checks. A successful unsigned build alone does not establish access to Azure.

The [signing trial](https://github.com/blastoinc/blasto/actions/runs/50448166112) built the executable. The first two attempts stopped during Azure login. After the [app access checks](packaging/windows/SIGNING.md#azure-reports-no-subscriptions-found), [attempt 3](https://github.com/blastoinc/blasto/actions/runs/50448166112/attempts/3) signed and timestamped one EXE, verified Windows trust and the expected publisher, and discarded the signed file. The trial published nothing. The [migration script](.github/Blasto-Move-Azure.py) can narrow six repository variables to the protected signing environment. It grants no Azure access. [Simulated tests](.github/test-move-azure.py) covered preview, conflicting values, incomplete copies, changes before deletion and reruns. Live settings require the owner’s GitHub CLI access.

The [first combined run](https://github.com/blastoinc/blasto/actions/runs/50450911099) received all six variables, but the publisher value was empty on both attempts. It stopped before signing. The [caller](.github/workflows/release.yml) now passes the repository publisher as a distinct fallback to signing and WinGet. Each protected job prefers its own environment secret and checks the exact name. Workflow lint and a simulated selection check cover this change. The [successful run](https://github.com/blastoinc/blasto/actions/runs/50451595545) signed and tested version 0.3.0. Both public downloads matched the published SHA-256 checksums.

### Windows signing and WinGet controls

Manual Windows signing and WinGet validation and submission require the owner on the main branch for both the original run and any rerun. Preserve the branch policy and the Azure environment identity. Old workflow reruns retain the original code for 30 days. The repository collaborator check found only the owner with push access. [Keep access restricted](packaging/windows/SIGNING.md#protect-github-access) during that window or retain an owner reviewer. PR and model approvals stay separate.

[WinGet validation](https://github.com/blastoinc/blasto/actions/runs/50451882520) passed the public file and publisher checks but rejected the lowercase type in the schema URL. The generator now uses `defaultLocale` in both places. The [next run](https://github.com/blastoinc/blasto/actions/runs/50454072199) passed that step without a reviewer prompt. WinGet 1.11.510 warned about all three 1.28.0 URLs. Use a common schema version of 1.10.0 from that client, and keep warnings blocking. The signed bytes stay unchanged. Microsoft’s catalog review is a separate step.

### Windows-only downloads

Use [Release Blasto](packaging/release/README.md) with the `windows` channel to ship just the signed Windows compiler, installer and checksums. Approval exposes certificate details publicly. The job preserves existing releases, verifies the asset names and SHA-256 digests, and leaves other registries alone. A separate WinGet check must install these exact public bytes before submission. The standalone EXE trial alone cannot establish installer or registry support.

## Local hotfix experiment

The [terminal trial](docs/language/web.md#try-a-fix-on-your-computer) is a local experiment in 0.4.0. It starts a new loopback server with the original and proposed routes. It checks the saved reply against the exact source, requires a reproducible direct failure, checks extra tests on both targets and leaves the source untouched. Only an interactive operator can approve a trial or promote the change. A separate thread reads terminal commands. No approval endpoint exists.

The [Linux terminal tests](tests/hotfix.py) use a real pseudo-terminal, local HTTP requests and saved replies. They cover an extra test catching a shortcut, invalid requests, unrelated routes, the twentieth request, early promotion, manual rollback and an overflow after promotion. The original can still be wrong, and a successful response can be wrong too. Keep this out of production. This trial neither deploys a patch nor makes a model request.

## From a failure to a test

**Latest development checkout only.** Native servers can report a panic, three consecutive HTTP 500 replies or a slow calculation on stderr with `--watch-ms`. This is opt-in. The server needs no model, Node.js or network exporter. Dispatch timing excludes network time. Each handler emits at most ten reports of each kind per one-minute window. [Alert intake](examples/alerts/) runs separately on Linux or macOS with Node.js 22+. It accepts one operator-selected service, handler and exact revision. It stores up to three incident files per mapping. Production webhooks need an external HTTPS proxy and a private bearer token.

The [browser example](examples/browser-repair/) works on a disposable copy. It needs the same numeric error on both targets. A separate candidate must pass the original browser check before anyone accepts it. The default checks use a saved reply. The optional local model receives only a repair request. Neither example changes the deployed application.

Verified with synthetic local OTLP, New Relic and Datadog requests, replay and rejection checks, a watched standalone server and a local hotfix trial. In headless Chromium the original button returned three seats and the candidate returned four. CI runs the offline bridge checks without a browser. Real vendor accounts and a production proxy remain untested.

## Before merging

Use the [PR checklist](AGENTS.md#use-a-pull-request-for-every-change) for every change, including website and formula updates. A green build alone does not settle review feedback. Check the latest commit, every conversation and the final review status. Keep release approval separate.

The [GitHub ruleset](https://github.com/blastoinc/blasto/settings/rules/29965230) requires a PR, resolved conversations and the Linux, macOS, Windows and packaging checks on `main`. The API reported an empty bypass list. [CodeQL](https://github.com/blastoinc/blasto/actions/runs/50445521635) completed its initial analyses. An administrator can inspect the remaining security settings with `python3 .github/Blasto-GitHub.py` from a checkout using their own GitHub CLI login. This integration cannot confirm the private Dependabot or secret protection settings. Review the output before using `--apply` to configure missing protections. The script checks each change separately. Review any partial failures in GitHub settings. This is a manual administration tool. CI never receives an admin credential.

## Introducing Blasto

The GitHub README and [blasto.dev](https://blasto.dev/#walkthrough) follow one missing seat from a failed check through a suggested change, tests, a draft PR and a release decision. It is an illustration of the owner workflow. The live cart demo stays separate. The banner and social preview use the site’s original processor illustration. The installation guide lists Windows downloads separately so readers can choose a version that supports the example.

## Website demo safeguards

The browser runner starts one worker with a fixed program embedded at build time. The worker checks the module hash and rejects messages containing executable bytes. Tests checked all three native results, input limits, output exactly at and above 4 KiB, cancellation of a stalled worker and recovery. Local Chromium checks on phone and desktop layouts confirmed a responsive page during a stalled run, refusal of mismatched bytes and literal display of HTML-like names. The worker policy blocks network requests. WebAssembly gets a fixed 4 MiB of linear memory. Developer tools can still download the public code. These restrictions apply only to reviewed demos on the site.

## Isolated verification

The [cart walkthrough](docs/language/sdk.md#reproduce-the-bug-before-asking-for-a-fix) adds two offline steps to SDK builds after 0.4.0. First, `replay --isolate` returns the failed example, current formula and revision. Then `--reply` checks one saved answer in a new container. A request describes a failure. Only a verified reply has `ok: true`. Both leave the project alone.

- Keep the existing bounded input format. Send only the selected source on the first run. After the worker confirms its limits, a second run can also receive a reply. Neither run accepts hidden tests, model credentials or permission to edit files. Review the returned example and expression before sharing them.
- [Worker tests](tests/isolated.mjs) cover missing function names, extra flags and unexpected input bytes. The [SDK acceptance check](packaging/sdk/test.py) compares the exact JSON and rejects an old revision, an incorrect constant, an extra test and a print call. It also checks that the source and saved answer stay unchanged.
- [The Linux SDK run](https://github.com/blastoinc/blasto/actions/runs/50478200890) passed the isolated request, reply and rejection cases.

### Read the report before asking a model

[Use `propose`](docs/language/repair.md#ask-for-a-suggestion-between-two-checks) between the two checks. Only this command uses a model. It asks one local Ollama or OpenAI-compatible endpoint. It parses the selected file and compares the report with its revision, signature, formula and direct integer test. It checks the source and report again before returning a suggestion.

- Keep the response in the saved reply format. A valid formula can still be wrong. The [loopback test](tests/propose.mjs) accepts `15` as a proposal, then rejects it during replay. Only Node.js is on the proposal command's search path. Neither the compiler toolchain nor Docker is needed for that step.
- Test both providers with simulated responses. Check the exact fields sent, reject a changed source or report, and refuse a stale revision or an unrelated example before contacting the model. A report can misstate the observed result. Review it and require independent verification. Only use a trusted local endpoint.
- Serde and serde_json were already locked for build tools. The compiler now uses them directly to read the report and reject duplicate or extra fields. The dependency versions and registry releases are unchanged.
- Keep hosted requests, automatic file edits and PR creation outside this command. Live model quality and support for more kinds of examples remain open.

The optional Linux x64 SDK can run tests and verify a saved fix or generated expression with `--isolate`, including extra cases from `--hidden-tests`. A local Docker container gets a read-only toolchain, a temporary workspace and no external network. Its first job is to verify the kernel limits. A successful handshake permits the CLI to send the selected inputs. The worker has no route to apply changes or call a model. [Setup and limits](docs/language/sdk.md#check-a-fix-in-docker) explain the requirements.

The development machine's Docker engine cannot enforce CPU limits. The command correctly stopped before sending the source. The [Linux runner](https://github.com/blastoinc/blasto/actions/runs/50445445463) passed native and WASI tests, checked the saved cart fix and rejected a regression. The [SDK workflow](.github/workflows/sdk.yml) also checks generated code and additional cases. These checks do not establish safety for arbitrary hostile programs. Docker, the SDK and the host kernel remain trusted.

## Run the cart from assembly

[The Linux check](tests/assembly.py) uses two programs. The cart reads the price and quantity at runtime. The discount example has fixed inputs. On x86-64 Linux with Rust 1.88.0, the optimized cart uses `imull` for the total. The discount program already contains the two answers. Timing the latter would mostly measure startup and printing.

- Use `cc` to assemble the emitted text and `ar` to package each object. A small Rust file with no entry point lets `rustc` link the existing program with the matching standard library. The ordinary native and WASI builds are separate checks.
- The three builds agreed on 100 orders, including 65,535 × 65,535, and both discount results. They rejected the same 9 invalid commands with matching output, error text and exit status. This is evidence of correct execution on this host. It does not measure speed.
- The optional `--cross` check looks for ARM64 instructions and a RISC-V architecture attribute in fresh listings. The Linux workflow runs it with the matching Rust targets installed. Next, test object files, linking and execution for each additional system. The offline SDK has a smaller target set.

## Check 50 repairs offline

In the latest checkout after 0.4.0, [the repair benchmark](benchmarks/README.md#check-50-repairs-offline) runs ten small tasks with five mistakes each. One example asks how much three $7 items cost. The first test accepts both `21` and `price * count`. A different order separates them.

- On Linux x64 with Rust 1.88.0 and Node 24, `replay` reproduced all 50 failures. With three extra tests per task, `fix` rejected all 50 constant answers with `hidden_regression` and verified all 50 correct formulas on native and WASI builds. The checker left the sources alone.
- Export only the program and public replay report. Use an opaque folder name so the bug label stays out of the prompt. In a separate five-case run, the scorer distinguished a valid answer, a missing file, malformed JSON, a stale revision and a shortcut. All five stayed in the count.
- These checks use known answers. Ten tasks with small variations cannot measure model quality. Anyone can read the extra cases in this repository. Keep agents away from the benchmark code during a trial. Next, supply complete requirements and record model usage and costs for each attempt. No paid calls were made.

## Blasto Bug Rush

The [Roblox Studio prompt](examples/roblox/) turns the test and review loop into a theme park game. Its [seat calculation](examples/roblox/seats.blasto) prints 6 and passed both tests on native Linux and WASI. The prompt calls for approved choices and server-side checks in Luau. No Roblox place was built or tested.

## Design questions to review

The [brainstorm](BRAINSTORM.md) separates 0.4.0 source behavior from experiments and future designs. It records the Restless product pages consulted, the error sources under consideration and decisions about permissions, retention and human review. The source review used public documentation. No Restless service, private logs or external account was connected.

## Next work in the plan

- [Keep syntax small](PLAN.md#keep-the-language-small). Prioritize collections, loops and simple conditions. Namespaces and records should remove ambiguity in larger projects. Introduce traits only for a concrete need. Test any change on both targets and keep the first program short.

- Review how to separate a live model server from the worker before using third-party programs.
- Measure how often local models solve new problems against tests they never see. Compare one-expression repairs with longer rewrites, including all retries and model costs.
- Generalize the local cart preview beyond one example. Add PHP fixtures for unsupported cases and document mismatches.
- Keep the [phase acceptance tests](PLAN.md#6-build-sequence-and-acceptance-criteria) for ownership, collections, safe concurrency, package imports and multi-architecture deployment open.

[Engineering plan](PLAN.md) · [Language goals](GOALS.md) · Site build and checks

## Concurrent test folders

[Windows CI](https://github.com/blastoinc/blasto/actions/runs/50729459983/job/156539748678) reported that a temporary directory already existed during a project notes test. Two threads can share the same process ID and clock reading. The compiler now tries up to 64 names and only uses a directory it created. Other errors return immediately.

On Linux, eight threads sharing one reading of the system clock got separate folders and left the first folder intact. This passed 100 consecutive runs. All 173 compiler unit tests passed with eight test threads. The project notes and limits are unchanged.

## Coordinate parallel work

[Project instructions](AGENTS.md#run-independent-work-in-parallel) now assign independent tasks to separate branches. When Cloud tasks cannot start, the owner gets a prompt for each open task. The coordinating session checks shared documentation and the combined result before handoff. These instructions leave the CLI, website and release process unchanged.

## Check application behavior with Blasto Spec

Two guests arrive at a five-seat pottery class. The teacher expects three seats left. The [Spec source preview](spec/README.md) keeps that decision separate from what each program returned. The checker runs offline. Only the independently selected runner executes the example. A match covers the recorded cases and cannot establish who ran a program or when.

- Legacy version 1 reports check only IDs and answers. Version 2 plans omit answers and measured reports record the exact arguments, ranges and target. Version 3 adds a missing price, distinct from zero. The migration check compares two programs against the same decisions. A separate trusted baseline exposes changes to the decisions themselves.
- The version 4 experiment records each action, state and output. Python and JavaScript agreed on the class and cart. A broken Undo failed before reset and a lost free sample failed even though the price stayed zero. The [optional offline page check](spec/README.md#check-the-offline-pottery-page) also matched the two class scenarios on the Blasto preview. Rebuilding with a broken button exposed the same Undo failure. A hidden status now stops measurement. The original class baseline is unchanged.
- Run `node --test spec/test.mjs` with Node 24 and Python 3.11+ with SQLite. The tests caught stale arguments, incomplete reports, contradictory examples and shared mistakes. A read-only lookup of synthetic SQLite history agreed with Python on three items. No customer database, model or hosted service was used.
- In [the last table exercise](spec/README.md#did-both-versions-miss-the-last-table), native and WASI both missed the confirmation. Both checkers flagged each target independently. A missing, stale or out-of-range report skipped only that target’s three confirmation examples. The separate build failure stayed visible. These synthetic reports cannot establish that a booking took place.
- [Swapping confirmation files](spec/README.md#what-if-the-confirmation-files-get-swapped) skipped all six examples. Restoring one file brought back only that target’s results. Both checkers kept the separate Reserve and test build failures visible in either command order. The tests use synthetic reports and leave the rules unchanged.
- [One stale Reserve report](spec/README.md#what-if-one-reserve-report-is-stale) skipped four examples. The other target still failed `unchecked` and the separate build failed `pending`. Correcting the input exposed the hidden link in `ready`. Both checkers matched the individual results in either order with synthetic reports.
- [POST and HEAD](spec/README.md#what-if-post-and-head-trade-places) both returned 405 in the sample. Swapping their request numbers skipped all four greetings. Restoring the numbers exposed the failed `override` while the cart still failed `free`. Both checkers matched the individual checks in either order. Group summaries omitted paths, inputs and answers.
- [Two greeting reports](spec/README.md#which-greeting-report-failed) used the same Worker target. The first still failed `override` when stale request numbers skipped all four examples in the second. Fixing the numbers revealed a separate `visit` failure. Both checkers kept the synthetic reports in command order without showing file paths.
- Keep the fifth arrival, rounding, full discount and catalog outage questions open. Review the action format with the other workstreams before adoption. Current checks rely on a trusted runner and baseline. They cannot approve rules or prove how every input behaves.
