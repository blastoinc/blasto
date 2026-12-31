# What to test before shipping an app

A React page can request a lunch price from a Blasto server. The [quote example](../examples/react-quote/README.md) checks the request and reply, cancels a pending request and recovers from a bad answer. Start there for a web app. For a phone, start with the [device tests](../examples/mobile/validation/README.md). Building the library is only the first step.

**Source preview after 0.8.0.** These results describe local checks during development. Use the compiler, dependencies and test instructions in each linked guide. Record the commit and tool versions when repeating a result. Public routes and sample users are for local experiments.

## Web apps

Keep JSX, hooks and event handlers in the framework. Export a typed calculation from a `.blasto` file for the browser, or expose a public HTTP route for the server. Anyone who downloads the module can inspect its contents.

| What worked | Where to check next |
| --- | --- |
| [React and Vite](../tools/react/README.md) checked JSX and TSX, rendered a loading state on the server and hydrated it in Chromium. A rejected promise in a calculation showed an error. [Live rule edits](../examples/frameworks/README.md#keep-the-guest-count-while-editing) in React, Vue, Svelte and [SolidJS](../examples/web-more/README.md#keep-the-guest-count-while-editing-in-solidjs) kept the guest count through a compile error and recovery in Chromium, Firefox and WebKit. | Keep render calculations synchronous. Use a handler or effect for requests. Check [live edits](../tools/vite-plugin/README.md) after changing an imported file or a parameter type. |
| The [Next.js server example](../examples/frameworks/README.md#calculate-the-rows-on-the-server) handled simultaneous requests, a form without JavaScript and Server Component responses. | Check the production server bundle and browser files independently. Keep private calculations and data on the server. |
| [React, Vue, Svelte and Next.js](../examples/frameworks/compat/README.md) and [Angular, Astro, SolidJS and Nuxt](../examples/web-more/README.md) passed 48 keyboard and simulated touch scenarios across Chromium, Firefox and Playwright WebKit. | Use the [Mac runner](../examples/frameworks/safari/README.md) or the [device checklist](../examples/frameworks/compat/README.md#check-safari-and-physical-devices). Verify a failed Wasm load disables the control and a reload restores it. Safari and physical touch screens still need a run. |
| [Typed DOM controls](../tools/browser-dom/README.md), [JavaScript promises and streams](../tools/async-js/README.md) and [Fetch cancellation](../tools/async-io/README.md) work through host adapters. After a form reset, the tour returned to one row in Chromium, Firefox and Playwright WebKit. The server saw the cancelled connection close. | Keep npm imports and network operations in the host. Closing a connection cannot undo a completed server action. |
| [React quotes](../examples/react-quote/README.md) used the generated integer limits on the form and rejected an extra cent over the limit without posting. The [generated Fetch client](../tools/http-client/README.md#repeat-the-request-in-three-browsers) passed a bag of snacks from Wasm to a native server and back in Chromium, Firefox and WebKit. Both targets used the same Blasto interfaces. | Regenerate after a route change. [Nested HTTP records](language/web.md#send-a-json-object) allow four levels, 128 expanded fields and integers through 32 bits. |
| The [Wasm size example](../tools/browser-size/README.md) reduced one module from 126,698 to 62,000 bytes. Both builds gave the same answers for all 256 inputs. | Set a budget for your own entry points. Measure startup and call time separately. |

## Language and tools

| What worked | Current scope |
| --- | --- |
| [Generic helpers with field requirements](language/types.md#require-fields-on-a-type-parameter), [Option and Result](../examples/outcomes.blasto), [guarded matches](../examples/match-guards.blasto) and [queue operations](../examples/waiting-list.blasto) ran on native and WASI. | Helpers can require scalar fields or [a method on the input](language/types.md#require-a-method-on-a-type-parameter). Traits stay in the entry file. Use typed lists for queue operations and loops for lists, maps and sets. Check empty collections and unmatched cases. |
| The [pickup ticket](../examples/calendar-money/README.md) combined date, time, decimal and currency calculations across midnight. | Local libraries use explicit rounding and calendar rules. Check currencies, time zones and date ranges for your application. |
| [Cooperative waits](language/syntax.md#wait-for-two-calculations) and [native workers](language/syntax.md#start-a-background-calculation) can coordinate local work. | Cancel a deferred promise before it starts. A blocking call can hold up the other promise. Native workers have to finish. |
| The [allocation driver](../benchmarks/allocations/README.md) compared instrumented native programs with ordinary release builds. | It measures the Rust allocator on a Linux host. It excludes stack space and browser memory. |
| [Editor tests](../tests/lsp.rs) cover completion, navigation, references, rename and formatting. Try completing [a market order](../examples/market/prices.blasto) and jumping to the price field. [The debugger](../tools/debugger/README.md) pauses a local program at a breakpoint. | References include the files that open documents import. Rename applies to a private helper. The debugger works with small trusted native programs. |
| [Create a project](language/cli.md#choose-a-starter), [start a React app](language/cli.md#start-a-react-project), [watch local edits](language/cli.md#rebuild-after-a-save) for native or [WASI commands](language/cli.md#watch-a-wasi-command) or [require a package pin](language/cli.md#keep-package-imports-pinned). | A pin can be restored into an empty cache with network access. Prepare the cache before going offline. |
| [The playground and REPL](../playground/README.md) run trusted code locally. [Mocks and snapshots](../tools/test-kit/README.md) check calls and saved output. | Review changes to expected output. Coverage counts helper calls. [Formatting and linting](language/cli.md#format-a-file-and-check-its-layout) check layout. Run the type checker and tests separately. |

## Services and complete examples

| Example | What the test establishes | What still needs a separate check |
| --- | --- | --- |
| [Store](../examples/local-shop/README.md) | A retry returns the saved receipt without a second stock change. | Real payments and access control |
| [Usage dashboard](../examples/saas-dashboard/README.md) | Two local processes share eight reads per workspace in ten seconds. The limit survives a restart with `--shared`. | Identity and limits across multiple machines |
| [Chat](../examples/chat/README.md) | Two local processes shared a room. A WebSocket sent the draft and each tab caught up through server-sent events after a restart in Chromium, Firefox and Playwright WebKit. | Separate machines, user permissions and retention beyond 20 notes |
| [Reservations](../examples/booking/README.md) | SQLite migrations and a worker pool support competing bookings. Only one wins. | Repeat with the production database and its transaction rules. The [query builder](../tools/sql-builder/README.md) targets SQLite. |
| [Bakery jobs](../examples/jobs/README.md) | A private Redis process retained work after a restart. Competing workers and bounded retries were exercised. | Check every external side effect under redelivery. |
| [Identity handoff](../examples/oidc-local/README.md) | A Python host checked fictional OIDC inputs offline and passed only a first name to Blasto. | Real provider sign-in, [OAuth](language/oauth.md), sessions and authorization |
| [Streaming answer](../examples/streaming/README.md) | A local fixture streamed drafts through the Ollama client. Blasto checked each draft and the final card. Cancellation closed the connection. | Test with an installed offline model. Quality and latency remain unmeasured. |
| [Market API](../examples/observed-api/README.md) | Local logs and OpenTelemetry traces followed a request. All 8,000 timed replies matched. One and four threads each led in two of four pairs. | Repeat on an idle host before choosing a thread count. The [target comparison](../benchmarks/market/README.md) measures a separate workload. |

## Desktop, mobile and hardware

- [Python, Java and C#](../examples/managed/README.md), [Swift and Kotlin](../examples/mobile/README.md) and [Dart and Flutter](../examples/flutter/README.md) exercised the price rule on Linux. Check library loading on every target you ship.
- [Expo](../examples/expo/README.md) exported Android and iOS bundles. React Native reads the menu prepared by Blasto at build time. The web export kept its offline dinner and link choices in sync with the button states in Chromium, Firefox and Playwright WebKit. Cross-compiling the separate native library produced two Android archives, one iOS device archive and two simulator archives. Verify linking and run the price tests on actual devices.
- [The desktop worksheet](../examples/desktop-sheet/README.md) ran in Electron and [Tauri debug and unsigned release builds](../examples/desktop-sheet/tauri/README.md#run-the-linux-window-check) on Linux x86-64. All restored a saved edit after restart. Repeat the native checks on Windows and macOS. [Time the calculation separately](../examples/desktop-sheet/README.md#compare-javascript-and-blasto-in-three-browsers) in the three browser engines.
- The [per-user installer](../packaging/user-install/README.md) installed, verified, upgraded and removed real builds in a temporary Linux x86-64 home. Repeat the [two-build test](../packaging/user-install/README.md#run-two-real-builds) on Windows and macOS. Each installed compiler should return 375 cents for three bags of apples.
- [The temperature reader](../examples/iot-monitor/README.md) checked all 1,999 supported values and used a Linux pseudo-terminal. Connect a real serial sensor to verify hardware behavior.
