# React components backed by Blasto

A group of four needs one row. Move the slider to five guests and the label changes to “Lunch: Two rows”. [The planner](./example.tsx) uses the same [seating calculation](../../examples/browser/client/rows.blasto) as the browser example.

This private source preview requires React 19 and a current Blasto source build. Your app compiles TSX as usual. Blasto compiles the calculation to WebAssembly and generates TypeScript declarations. React is the only peer dependency.

## Use it in an app

In a React project with TypeScript 5.4 or later, add this directory as a local package. Set `REPO` to the absolute path of your Blasto checkout and `BLASTO` to the built compiler. Run these commands from the app root with an existing `src` directory and a new `src/kit` path.

```sh
npm install --install-links "$REPO/tools/react"
"$BLASTO" build "$REPO/examples/browser/client/rows.blasto" --emit=browser --function seating --release -o src/kit
cp "$REPO/tools/react/example.tsx" src/Planner.tsx
```

Render `<Planner />` or reuse the label directly with `<Seating label="Dinner" guests={6} />`. The second example displays “Dinner: Two rows”. Keep the generated `blasto.d.mts` next to `blasto.mjs`. Use a bundler that copies the sibling `program.wasm` asset referenced by `new URL`, or serve that file from your own origin and provide `createBlasto({ load: () => Blasto.load('/program.wasm') })`. Use only trusted builds.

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

- The hook returns `loading` on the server and during initial hydration. The first client subscription starts a single shared load. A load failure includes an `error` and a `retry()` action. Unmounting removes the subscription. An in-flight fetch can still finish and its result stays cached for the bridge.
- In the `ready` state the hook exposes `api`. A component calls `calculate` with the current props on every render. Keep it pure, short and synchronous. React may render more than once. Slow calculations block the UI thread.
- A thrown calculation gives the fallback `calculation-error` and `error`. Updating the props tries the calculation again. Render and fallback exceptions reach the nearest React error boundary. Return React nodes, interpolate text with braces and keep hooks in components, outside these callbacks.

## Run the checks

From this directory, use Node 22 or later with the compiler on `PATH` or set `BLASTO` to its absolute path. Install Chromium with `npx playwright install chromium` or set `CHROMIUM_PATH` to a local executable.

```sh
npm ci --ignore-scripts
npm test
```

The tests compile the real helper, check TSX types and expected mistakes, render the planner on the server, then hydrate it in Chromium. They cover a missing Wasm file, retry, unmounting during loading, new props, range errors and text escaping.
