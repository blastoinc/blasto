# Build an application with Blasto

A group of four needs one row of seats. Change the guest count to five and each [web starter](../examples/frameworks/README.md) shows **Two rows**. For a desktop or mobile project, the [price example](../examples/native/README.md) gives the same discount calculation to several hosts.

**Source preview after 0.8.0.** Use a compiler built from this checkout. The examples below include local packages and host adapters. Check the linked guide for tool versions and platform requirements before building each one.

```sh
cargo build --release --locked
rustup target add wasm32-wasip1
target/release/blasto test examples/browser/client/rows.blasto
```

## Run calculations in a web app

For a plain HTML page, [start with the guest slider](language/cli.md#choose-a-starter). If the calculation fails to download, try again on the same page.

| Task | What to try | Scope |
| --- | --- | --- |
| 1. Check TypeScript calls | [Generated declarations](language/cli.md#check-browser-calls-with-typescript) and [typed form controls](../tools/browser-dom/README.md) | Keep declarations beside the loader. The form waits for [confirmed text](../tools/browser-dom/README.md#wait-for-a-character-to-be-confirmed). Integer ranges still need runtime checks. |
| 2. Import a Blasto file | [Vite plugin](../tools/vite-plugin/README.md) | With Vite 7 or 8, list the files and functions the browser can use. Optionally [remove debugging names](../tools/vite-plugin/README.md#reduce-the-wasm-download) from the built Wasm file. During development, [edit the calculation](../tools/vite-plugin/README.md#edit-a-calculation-without-losing-form-input) without losing form input. |
| 3. Pass records and arrays | [Shopping list](language/cli.md#pass-a-shopping-list-from-javascript) | Use plain records and lists. Pass 64-bit integers separately as BigInt. |
| 4. Share multiple calculations | [One module](language/cli.md#call-several-functions-from-one-module) | Select up to 64 functions. For a plain JavaScript page, [drop unused functions](../tools/browser-size/README.md) and set a Wasm size limit. Use finite JavaScript numbers for floats. |
| 5. Run repeated or slow calls | [Persistent instance](language/cli.md#reuse-a-browser-instance) and [Web Worker](../tools/browser-worker/README.md) | Reuse is optional. Worker messages carry data. A worker can be terminated. |
| 6. Choose a web framework | [React, Vue, Svelte and Next.js](../examples/frameworks/README.md) or [Angular, Astro, SolidJS and Nuxt](../examples/web-more/README.md) | [Edit a Next.js slider](../examples/frameworks/README.md#edit-the-slider-with-turbopack) or use a [static Next.js export](../examples/frameworks/README.md#export-the-nextjs-client-with-turbopack) for a browser calculation. Try [`blasto create picnic --template solid`](language/cli.md#start-a-solidjs-project) for a SolidJS slider or [`blasto create hall --template astro`](language/cli.md#start-an-astro-project) for a static Astro page. For Angular signals, try [`blasto create banquet --template angular`](language/cli.md#start-an-angular-project). For a static page with Vue, try [`blasto create meetup --template nuxt`](language/cli.md#start-a-nuxt-project). Run [`blasto create planner --template next`](language/cli.md#start-a-nextjs-project) for a page and a JSON API. Try the [Next.js Server Component](../examples/frameworks/README.md#calculate-the-rows-on-the-server) for request-time rendering with webpack or Turbopack. [Edit a rule](../examples/frameworks/README.md#edit-with-turbopack) and [build the server](../examples/frameworks/README.md#build-the-server-with-turbopack) with Turbopack. [Retry a seating check](../examples/frameworks/README.md#retry-a-seating-check) without losing the guest count. Keep private data and booking decisions on the server. |
| 7. Check compatibility | [Starter checks](../examples/frameworks/README.md#check-all-four-apps) | Check input changes, missing Wasm and recovery with a [keyboard or touch](../examples/frameworks/compat/README.md). |

[Get a lunch quote in React](../examples/react-quote/README.md). Send a group size to a native Blasto server, cancel a request and [try again after a timeout](../examples/react-quote/README.md#when-the-menu-stops-replying). Try [choosing a character](../examples/react-quote/README.md#find-a-drink) before sending a search. See how the form [handles an oversized quote](../examples/react-quote/README.md#when-a-quote-is-too-large). Check that the TypeScript client still matches the API.

[Try a stationery shop](../examples/local-shop/README.md). Add an item, check stock and save a sample receipt. If the [receipt does not add up](../examples/local-shop/README.md#check-a-receipt-before-clearing-the-cart), retry the same order to retrieve the saved result. No payment is taken.

## Express application rules

| Task | What to try | Scope |
| --- | --- | --- |
| 8. Reuse a calculation | [Local](language/syntax.md#reuse-a-local-arrow), [passed](language/syntax.md#pass-a-function-to-a-helper) or [returned](language/syntax.md#return-a-function-from-a-helper) functions | Returned arrows own their captures. Borrowed inputs cannot escape. |
| 9. Wait for work | [Async helpers](language/syntax.md#wait-for-a-calculation) | A saved promise starts on await. Await it once. Host I/O still blocks. |
| 10. Represent missing values | [Optional](language/syntax.md#leave-a-field-out) and [nullable](language/syntax.md#keep-a-key-with-a-null-value) fields | Omission and explicit null have different meanings. |
| 11. Narrow a union | [Choose between records](language/types.md#choose-between-records-with-a-union) | Construct a tagged member and handle every variant in a match. |
| 12. Return collections | [Return a list](language/syntax.md#return-a-list-from-a-function) | The caller owns the result. |
| 13. Explain a failed read | [Structured JSON errors](language/syntax.md#find-a-bad-value-in-saved-json) | Report a code, path and reason without repeating the input. |
| 14. Store recursive data | [Nested folders](language/types.md#put-folders-inside-folders) | A plain interface can hold child lists, up to 16 levels per tree type. |
| 15. Limit work | [Lower the loop limit](language/cli.md#lower-the-loop-limit) | Choose 1 through 1,000,000 iterations. The default is 1,000,000. |

## Serve requests and manage work

[Book a pottery table](../examples/booking/README.md) from two tabs. The Node.js host applies SQLite migrations, runs [typed queries](../tools/sql-builder/README.md) and lets one guest claim the table. Blasto checks the group size and calculates the supplies. The studio [checks saved bookings](../examples/booking/README.md#check-saved-bookings-at-startup) again at startup. The worker [checks the booking](../examples/booking/README.md#check-the-booking-before-replying) before confirming it. [Recover a lost confirmation](../examples/booking/README.md#recover-a-lost-confirmation) with the original request ID.

Compare two workspaces in the [build minutes dashboard](../examples/saas-dashboard/README.md). Check the weekly totals and [share a request limit across two local servers](../examples/saas-dashboard/README.md#share-a-limit-across-two-servers).

| Task | What to try | Scope |
| --- | --- | --- |
| 16. Route requests | [HTTP methods](language/web.md#choose-an-http-method) | Check the complete set of public method and path pairs. |
| 17. Validate input and output | [JSON requests](language/web.md#send-a-json-object) | POST, PUT and PATCH can accept a record. Request bodies are limited to 1 MiB. |
| 18. Add middleware | [Worker wrapper](../examples/middleware/README.md) | Add a display preference to successful replies. Leave errors and preflights intact. |
| 19. Handle browser state | [Preference cookie](../examples/middleware/README.md), [host sessions](../examples/sessions/README.md) and [CORS](language/web.md#allow-a-browser-origin) | CORS is off by default. A preference cookie is never proof of identity. |
| 20. Check access | [Class attendance](../examples/sessions/README.md) | The host authenticates each session. A Blasto rule checks the class before the read. The example uses synthetic sessions. |
| 21. Limit query results | [SQL limits](language/sql.md#limits) | Native drivers stream into a bounded JSON reply. A single row can be large. D1 still buffers. The [tea menu](../examples/tea-price/README.md) shows how to handle a failed read. |
| 22. Coordinate work | [Wait for two promises](language/syntax.md#wait-for-two-calculations) or [start a native worker](language/syntax.md#start-a-background-calculation) | Cancel a deferred call before it starts. Scoped native tasks join on exit and cannot be interrupted. |

[Greet a visitor](../examples/oidc-local/README.md) using one field from a checked sample OIDC identity. The Python host checks the fictional reply in memory. Blasto receives only the first name. This exercise creates no accounts or sessions.

[Retry a bakery order](../examples/jobs/README.md) after a worker disappears or [cancel it while it waits](../examples/jobs/README.md#cancel-a-waiting-order). A private Redis process keeps packing plans and cancellations across restarts. [Count ready orders and expired leases](../examples/jobs/README.md#count-orders) without claiming an order. After three failed attempts, [look up the reason](../examples/jobs/README.md#review-failed-orders) by order number.

To [share notes in two tabs](../examples/chat/README.md), send a draft over a WebSocket and listen for server-sent events. The example runs on one computer with pretend guests. [Read an older note](../examples/chat/README.md#read-older-notes) while a new one arrives. Use the restart test to check saved history and a draft. [Try again after a lost reply](../examples/chat/README.md#try-again-after-a-lost-reply) from the same tab.

[Check a streamed tea answer](../examples/streaming/README.md#check-a-short-answer-from-a-local-model) with a local fixture or an optional offline model. Blasto checks the length of each draft and the punctuation of the finished card.

[Cancel a price stream](../tools/async-io/README.md) while a local server is sending it. JavaScript closes the HTTP connection and Blasto checks each price. A running Wasm call finishes before cancellation can take effect. On Linux, [cancel a native price request](../tools/async-io/README.md#cancel-a-native-price-request-on-linux) while a second order finishes.

## Connect a host application

| Task | What to try | Scope |
| --- | --- | --- |
| 23. Reuse npm code | [Private package](language/cli.md#share-a-private-npm-package) and [JavaScript callback](language/cli.md#supply-a-javascript-callback), or [wait for a promise or text stream](../tools/async-js/README.md) | The host resolves npm dependencies. Synchronous callbacks take and return one u32. |
| 24. Compile JSX and TSX | [React Vite preset](../tools/react/README.md#build-jsx-and-tsx-with-vite) | Vite compiles components. Blasto builds Wasm and declarations. Direct Blasto imports require a client build. |
| 25. Author React components | [Hook and component factory](../tools/react/README.md#connect-one-module) | Use the prebuilt bridge for server rendering and hydration. Keep render calculations synchronous. Use the [booking hook](../tools/react/README.md#check-a-booking-after-a-request) to load a count and ignore a late reply after switching days. |
| 26. Share a price rule | [Swift and Kotlin](../examples/mobile/README.md), [Python, Java and C#](../examples/managed/README.md) or [Flutter and Dart](../examples/flutter/README.md) | Host tests use the versioned C interface and JNI on Linux. The [Python](../examples/managed/README.md#check-the-python-caller-on-one-computer), [Java](../examples/managed/README.md#check-the-java-caller-on-one-computer) and [C# checks](../examples/managed/README.md#check-the-c-app-on-one-computer) include preview steps for Windows and macOS. Flutter can prepare an [Android app](../examples/flutter/README.md#prepare-the-android-app) or an [iOS app](../examples/flutter/README.md#prepare-the-ios-app). Both need device checks. Kotlin/Native has a separate unverified sketch. |
| 27. Open a desktop window | [Python calculator](../examples/desktop/README.md) | The Tk host validates entries and formats the price. |
| 28. Package for a device | [Local desktop folder](../examples/desktop/README.md#build-a-local-linux-app) and [mobile libraries](../examples/mobile/README.md) | The calculator requires Python and Tk. [Windows and macOS builds](../examples/desktop/README.md#build-on-macos-or-windows) still need native checks. Android AAR assembly requires the NDK. An iOS XCFramework requires Xcode. |

[Preview a restaurant in Expo](../examples/expo/README.md). Blasto prepares the menu and booking button states when you build. React Native reads the saved results offline on each platform.

[Read a temperature sensor](../examples/iot-monitor/README.md) on Linux. A C reader accepts serial samples and calls the Blasto warning rule at 30°C. Use [a quiet sensor notice](../examples/iot-monitor/README.md#notice-a-quiet-sensor) to report a wait for bytes without losing half a reading. Try the pseudo-terminal checks before connecting a sensor.

## Watch and measure an API

[Follow a market order](../examples/observed-api/README.md) through structured JSON logs and a local OpenTelemetry recorder. Run the benchmark separately to compare one and four native threads. Add [`--mixed`](../examples/observed-api/README.md#time-prices-and-rejected-orders-together) to see how long a rejected order takes. It checks each answer. Report the host, client count and variation between runs.

[Edit a flower order](../examples/desktop-sheet/README.md) in Electron or [Tauri](../examples/desktop-sheet/tauri/README.md). Blasto calculates line totals and the final price in cents. [Paste two rows](../examples/desktop-sheet/README.md#paste-several-cells) for a $193.00 order. Save the sheet locally and reopen it from the same profile.

## Check the target you plan to ship

[Compare the checks for each application](application-checks.md). See which examples ran locally, which used simulated inputs and which need a device.

The [syntax tests](../verification/syntax/README.md) check both native and WASI behavior. The [development review](../REVIEW.md) records the checks for individual hosts. All eight starters passed keyboard and simulated touch tests in Chromium, Firefox and Playwright WebKit. See the [first four starters](../examples/frameworks/compat/README.md) and [four more](../examples/web-more/README.md#check-production-builds). Check Safari and physical devices separately. SQL integration checks cover SQLite and a local D1 substitute. Check PostgreSQL and MySQL with running services.

Swift and Kotlin/JVM ran on Linux. The [JVM build](../examples/mobile/README.md#build-on-macos-or-windows) still needs a run on Windows x64 and macOS. Cross-compilation produced static archives for two Android targets, one iOS device target and two simulator targets. Packaging tests used synthetic fixtures. Verify final linking, package loading and the same pricing cases on the devices you support before release.
