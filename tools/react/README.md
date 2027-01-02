# React components backed by Blasto

A group of four needs one row. Move the slider to five guests and the label changes to “Lunch: Two rows”. [The planner](./example.tsx) uses the same [seating calculation](../../examples/browser/client/rows.blasto) as the browser example.

This private source preview works with React 18 or 19 and a current Blasto source build. Keep React and React DOM on the same version. Your app compiles TSX as usual. Blasto compiles the calculation to WebAssembly and generates TypeScript declarations. React is the only runtime peer dependency. The optional Vite preset adds build tools.

## Build JSX and TSX with Vite

Three tickets cost $12. Change the quantity to five and the page shows $20. [Planner.jsx](./planner/src/Planner.jsx) owns the form and passes its values to [Price.tsx](./planner/src/Price.tsx). The component loads [tickets.blasto](./planner/src/tickets.blasto) on first use. React escapes the group name as text. A value outside the `u8` range shows a message until you enter a valid count.

To try this example from `tools/react`, use Node 22.12 or later, the Rust `wasm32-wasip1` target and a [local Blasto source build](../vite-plugin/README.md). Set `BLASTO` to the compiler's absolute path or put it on `PATH`.

```sh
npm ci --ignore-scripts
npm run build:example
npx tsc --noEmit -p planner
npm run dev:example
```

Open the local address Vite prints. The production files are in `planner/dist`. Serve the HTML, JavaScript and Wasm together on the same origin in a modern browser with WebAssembly, dynamic imports and top-level `await`.

### Refresh a price on save

With the development server running, name the group Tea and enter five tickets. In [tickets.blasto](./planner/src/tickets.blasto), change `* 4` to `* 5` and the test result from `12` to `15`. Save the file. The page now shows $5 for one ticket and **Tea: $25** without another keystroke. Undo both edits to restore the example.

[Price.tsx](./planner/src/Price.tsx) reads both prices from the same calculation. Register this listener once beside the bridge, outside the component.

```ts
if (import.meta.hot) import.meta.hot.on('vite:afterUpdate', tickets.refresh)
```

Vite sends this event after each hot update, even for unrelated files. When the bridge is ready, `refresh()` tells its mounted components and hook users to render again with the same API. It never loads or retries a module. Include the `vite/client` types in TypeScript apps.

Keep the exported signature stable. If a helper fails to compile, Vite shows the error over the last good result. Fix it and save to update the price. A change that requires a full reload can reset the form. Production builds and prebuilt kits do not use this listener.

### Add the preset to a React app

In a React 18 or 19 client app, set `REPO` to the absolute path of your Blasto checkout. Both Blasto packages are local source previews. These commands use React 18, Vite 8 and TypeScript 6.

- For React 19, use `@types/react@19`.
- For Vite 7, use `vite@7`.
- For TypeScript 5, use `typescript@5`. The adapter needs 5.4 or newer in that series.

```sh
npm install --install-links "$REPO/tools/react"
npm install --save-dev --install-links "$REPO/tools/vite-plugin" vite@8 typescript@6 @types/react@18
```

Copy the [example sources](./planner/src) into the app's `src` directory and render `<Planner />`. Use the preset once in `vite.config.mjs`. It includes the [Blasto Vite plugin](../vite-plugin/README.md).

```js
import blastoReact from '@blasto/react/vite'

export default {
  plugins: [blastoReact({
    compiler: process.env.BLASTO,
    stripSymbols: true,
    modules: { 'src/tickets.blasto': ['total'] },
  })],
}
```

For a [download timeout](../vite-plugin/README.md#stop-waiting-for-a-stalled-download), add `loadTimeoutMs: 8000,` beside `modules` in `blastoReact`. The [React starter](../../templates/react/vite.config.mjs) uses this setting. If the initial Wasm download stalls, the page asks you to reload after eight seconds.

To show a warning beside the last working answer, add `hotErrors: 'event',` beside `modules`. The default is `'overlay'`. The [starter component](../../templates/react/App.tsx) uses a [helper](../../templates/vite/live.ts) to listen for `blasto:error` and `blasto:recovered` on `window`. For the ticket planner, check that `event.detail` is `src/tickets.blasto`. Remove both listeners when the component unmounts.

These [events](../vite-plugin/README.md#edit-a-calculation-without-losing-form-input) apply after the first successful load in development. If a rule fails to compile or the new Wasm file fails to load, you can keep editing the form. Restore the rule or download and save again. A compatible update clears the warning.

The planner sets [`stripSymbols: true`](../vite-plugin/README.md#reduce-the-wasm-download) to drop optional names and producer information in the production Wasm file. Omit it to keep names when debugging a build. Development keeps them either way.

Use the [example TypeScript settings](./planner/tsconfig.json) or set `project: 'tsconfig.app.json'` in the preset to select a client config relative to the Vite root. Run `vite build` before a standalone `tsc` check on a fresh checkout.

- Vite compiles JSX and TSX with React's automatic runtime. Blasto compiles the selected public calculations to Wasm. Write components in `.jsx` or `.tsx` files and calculations in `.blasto` files.
- Each imported Blasto entry gets a generated declaration beside it, such as `tickets.d.blasto.ts`. Ignore these files in Git. The plugin refuses to replace a handwritten or edited declaration. Development mode generates declarations as the browser requests modules.
- Production builds check TypeScript and JavaScript with `strict` and `checkJs` enabled after generating declarations and before writing assets. This catches errors in props and calls against the latest imported signatures. TypeScript sees integer types as `number`. Blasto checks their range at runtime.
- Direct `.blasto` imports target the browser. Vite 8 may warn that it drops the adapter’s `'use client'` directive. The bundled app runs entirely in the browser. The example uses `createBlasto({ load: () => import('./tickets.blasto') })` to show loading and error states. A failed dynamic import can stay cached, so the button reloads the page. Use the separate kit approach below for server-rendered apps.

## Use a prebuilt kit in an app

In a React project with TypeScript 5 (at least 5.4) or 6, add this directory as a local package. Set `REPO` to the absolute path of your Blasto checkout and `BLASTO` to the built compiler. Run these commands from the app root with an existing `src` directory and a new `src/kit` path.

```sh
npm install --install-links "$REPO/tools/react"
"$BLASTO" build "$REPO/examples/browser/client/rows.blasto" --emit=browser --function seating --release -o src/kit
cp "$REPO/tools/react/example.tsx" src/Planner.tsx
```

Render `<Planner />` or reuse the label directly with `<Seating label="Dinner" guests={6} />`. The second example displays “Dinner: Two rows”. Keep the generated `blasto.d.mts` next to `blasto.mjs`. Use a bundler that copies the sibling `program.wasm` asset referenced by `new URL`, or serve that file from your own origin and provide `createBlasto({ load: () => Blasto.load('/program.wasm') })`. Use only trusted builds.

## Load seating before opening the planner

With the [prebuilt example](./example.tsx) above, render `<PlannerToggle />`. Press Tab to focus **Plan seating** or move the pointer over it. The browser starts loading the seating calculation while the planner is still closed. Open it to see **Lunch: One row** for four guests.

Take `preload`, `component` and `useBlasto` from the same `createBlasto` call. The button and all planners then share one request. With a current source build after 0.8.0, the [example](./example.tsx) gives that request eight seconds.

```ts
const { component, useBlasto, preload } = createBlasto({
  load: () => Blasto.load(undefined, { signal: AbortSignal.timeout(8000) }),
})
```

If the download stalls, open the planner and choose **Try again**. Closing and reopening the planner keeps the retry button. Creating the [signal](../../docs/language/cli.md#cancel-a-wasm-load) inside `load` gives each attempt its own time limit. Rebuild the kit to get this loader. Other apps choose their own limits. Browser scheduling and compilation can delay the message.

```tsx
export function PlannerToggle() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-expanded={open} onFocus={preload} onPointerEnter={preload}
        onClick={() => setOpen(value => !value)}>Plan seating</button>
      {open && <Planner />}
    </>
  )
}
```

Call `preload()` from a client event handler. It returns immediately. Repeated events and opening the planner share the same request. If it fails, open the planner and choose **Try again**. Only the retry starts a new attempt. Closing the example resets the guest count but keeps the loaded calculation.

Use this option when the visitor is likely to open the planner. The download can finish even if they never open it. To wait until the planner appears, leave off the two preload handlers.

## Check a booking after a request

**Source preview after 0.8.0.** Choose **Today** for four guests and see **One row**. Choose **Tomorrow** for five guests and see **Two rows**. If today's count arrives late, the planner keeps tomorrow's answer.

Follow [Use a prebuilt kit in an app](#use-a-prebuilt-kit-in-an-app). In your local app, serve two small JSON files at the paths below. Each contains just one number. Render `<BookedRows />` from the copied [example](./example.tsx).

| Public path | File contents |
| --- | --- |
| `/today.json` | `4` |
| `/tomorrow.json` | `5` |

The browser reads the count. Blasto calculates the number of rows. Try changing tomorrow's file to `9` and switching back to **Tomorrow**. The page shows **Seating unavailable**. Restore `5` and choose **Try again**. The file is fetched again and the Wasm module stays loaded. The example also stops waiting for the count after eight seconds.

### Make a hook for an asynchronous calculation

Define the hook once outside your components. Here `readGuests(day, signal)` is your JavaScript or npm function. It returns a promise for a checked count from 1 to 8. Pass the signal to the underlying request. The [complete example](./example.tsx) includes the fetch, time limit and validation.

```tsx
const { createAsyncHook } = createBlasto(Blasto)
const useBookedRows = createAsyncHook(async (api, day: string, signal) => {
  const guests = await readGuests(day, signal)
  return api.seating(guests)
})

export function RowsForDay({ day }: { day: string }) {
  const rows = useBookedRows(day)
  if (rows.status === 'ready') return <output>{rows.value}</output>
  if (rows.status === 'load-error' || rows.status === 'calculation-error') {
    return <button onClick={rows.retry}>Try again</button>
  }
  return <p>{rows.status === 'loading' ? 'Loading seating…' : 'Checking guests…'}</p>
}
```

- Pass one string, number, boolean, bigint or `null`. React compares it with `Object.is`. Use an ID for a record. Calling the hook twice shares the module and gives each call its own calculation.
- The server and the first client render show `loading`. After the module loads, a client effect starts the calculation. While waiting, the hook returns `calculating`. On success, `ready` includes the resolved `value`.
- A new input, a [bridge refresh](#refresh-a-price-on-save) or a calculation retry replaces the previous attempt. Each attempt gets a fresh signal. Cleanup aborts it, including on unmount. A late reply or failure is ignored even if the original day is selected again.
- A `load-error` retries the shared module. A `calculation-error` retries just that hook. Both include `error` and `retry`. Retrying an old calculation after switching days has no effect.
- Use this for repeatable reads. An abort cannot undo a server change. React can repeat effects, and a Vite refresh can follow an unrelated edit. Keep submissions in event handlers. A synchronous Wasm call still runs on the page thread. For long calculations consider a [Web Worker](../browser-worker/README.md).

## Connect one module

Define the bridge and components once, outside render functions. Each bridge shares the loaded module across its components.

```tsx
'use client'

import { createBlasto } from '@blasto/react'
import { Blasto } from './kit/blasto.mjs'

const { component, useBlasto } = createBlasto(Blasto)

export const Rows = component({
  calculate: (api, props: { guests: number }) => api.seating(props.guests),
  render: (rows, props) => <output>{props.guests} guests need {rows}</output>,
  fallback: state => {
    if (state.status === 'loading') return <p>Loading…</p>
    if (state.status === 'load-error') return <button onClick={state.retry}>Try again</button>
    return <p role="alert">Check the guest count.</p>
  },
})

export function Availability() {
  const state = useBlasto()
  return <span>{state.status === 'ready' ? 'Seating ready' : 'Seating unavailable'}</span>
}
```

- The hook returns `loading` on the server and during initial hydration. The first client subscription starts a single shared load unless `preload()` already started it. A load failure includes an `error` and a `retry()` action. Unmounting removes the subscription. An in-flight fetch can still finish and its result stays cached for the bridge.
- In the `ready` state the hook exposes `api`. A component calls `calculate` with the current props on every render. Keep it pure, short and synchronous. React may render more than once. Slow calculations block the UI thread. TypeScript rejects an async calculation. If JavaScript returns a promise or an object with a callable `then`, the fallback receives a `calculation-error` immediately. A later promise rejection does not change the display. For a request, use [an asynchronous hook](#make-a-hook-for-an-asynchronous-calculation) or pass the finished value as a prop.
- A thrown calculation gives the fallback `calculation-error` and `error`. Updating the props tries the calculation again. Render and fallback exceptions reach the nearest React error boundary. Return React nodes, interpolate text with braces and keep hooks in components, outside these callbacks.

## Run the checks

From this directory, use Node 22.12 or later with the compiler on `PATH` or set `BLASTO` to its absolute path. Install Chromium with `npx playwright install chromium` or set `CHROMIUM_PATH` to a local executable.

```sh
npm ci --ignore-scripts
npm test
```

The default suite uses React 19 and Vite 7. To run the same checks on React 18.0.0, keep the dependencies above and run `npm run test:react18`. This installs the local adapter and matching React and React DOM packages in a [separate app](compat18/package.json). The [check](compat18/check.mjs) verifies that the app, the adapter and React DOM share one copy of React. The app reuses the parent project's build tools.

By default, the checks use Chromium with its sandbox enabled. On Linux, run the checks as a regular user on a host that supports the browser sandbox. To try all three engines, run these commands in Bash after installing the packages.

```sh
npx playwright install chromium firefox webkit
BLASTO_TEST_BROWSERS=chromium,firefox,webkit npm test
BLASTO_TEST_BROWSERS=chromium,firefox,webkit npm run test:react18
```

For one engine, try `BLASTO_TEST_BROWSERS=firefox npm test`. Use the names above, separated by commas without spaces. The optional `FIREFOX_PATH` and `WEBKIT_PATH` overrides need builds that match Playwright. Linux WebKit covers the rendering engine. Check Safari on Apple devices separately.

The tests compile the real helper, check TSX types and expected mistakes, and render two copies of the planner on the server. The [preload check](./test.mjs) stalls the download, closes and reopens the planner, then retries with Enter. The first server-rendered planner retries a missing Wasm file. When the second planner starts, it keeps its original slider and uses the loaded module. Moving the second slider to six leaves the first at five. The checks also cover unmounting during loading, new props, range errors, text escaping and recovery after an accidental async calculation.

The [booking checks](./test.mjs) switch days with a request in flight, time out a stalled count and retry missing or invalid data. Two hooks also receive deliberately late answers, a rejection, a bridge refresh and an unmount.

The [development test](./vite.test.mjs) edits the ticket rule and a helper in a temporary copy. It checks the prices, input focus and recovery after a compile error. The production test builds the ticket planner from a clean source tree. Each selected engine opens the same build under `/tickets/` and retries a missing Wasm file. The test then checks that invalid JSX props and a changed Blasto signature fail the next build.

### Check Vite 8

After setting up Chromium as above, choose a TypeScript version. Run either command from this directory.

- Run `npm run test:vite8` for TypeScript 5.9.3.
- Run `npm run test:ts6` for TypeScript 6.0.3.

The [check](check-vite8.mjs) installs both local packages with Vite 8.4.6 in a temporary app. It needs npm registry access or a populated cache. Your Vite 7 installation stays in place. Both commands check the seating planner before and after hydration and the ticket planner against fresh declarations.

Expect three tickets to cost $12 and five to cost $20. The check also runs the [plugin tests](../vite-plugin/README.md#run-the-tests), including live edits in Chromium. To try the ticket planner in all three browsers, set `BLASTO_TEST_BROWSERS=chromium,firefox,webkit` as above.
