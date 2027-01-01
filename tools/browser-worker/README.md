# Run a Blasto calculation off the page

A teacher moves a slider to five guests. The page can keep responding while a
dedicated Web Worker calculates **Two rows**. This source preview works with a
[Blasto browser bundle](../../docs/language/cli.md#call-blasto-from-javascript).
For a small calculation like this one, calling the bundle directly is faster.

Worker messages carry data. If a calculation needs a JavaScript callback, supply it inside the worker or call the browser module directly. JavaScript functions cannot cross the worker boundary.

## Try the seating rule

Use Rust 1.88 or later and the compiler from this checkout. Run these commands from the repository root.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
mkdir -p public
target/release/blasto build examples/browser/client/rows.blasto --emit=browser --function seating --release -o public/kit
cp tools/browser-worker/index.mjs tools/browser-worker/index.d.mts public/
```

Save this as `public/worker.mjs`. The worker chooses a fixed, reviewed module.
No message to the worker can select a script or Wasm URL.

```js
import { serve } from './index.mjs'
import { Blasto } from './kit/blasto.mjs'

serve(() => Blasto.load())
```

Save this as `public/index.html`.

```html
<!doctype html>
<title>Seating</title>
<output>Loading…</output>
<script type="module">
  import { connect } from './index.mjs'

  const answer = document.querySelector('output')
  const client = connect(new Worker('./worker.mjs', { type: 'module' }))
  try {
    const rules = await client.ready
    answer.textContent = await rules.seating(5)
  } catch {
    answer.textContent = 'Could not calculate seating.'
  } finally {
    client.dispose()
  }
</script>
```

Run `python3 -m http.server 8000 --bind 127.0.0.1 --directory public` and open
[the page](http://127.0.0.1:8000/). For repeated calls, keep the client while
the component is mounted and call `dispose()` when it unmounts. Keep all the
files on the same origin. If bundling the worker, explicitly include the
Wasm file in the output and pass its URL to `Blasto.load`.

## TypeScript

Import the generated interface as a type. The page never needs to import the
runtime bundle. Keep the type and worker pointed at the same build.

```ts
import type { BlastoExports } from './kit/blasto.mjs'
import { connect } from './index.mjs'

const client = connect<BlastoExports>(
  new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' }),
  { timeoutMs: 10000 },
)
try {
  const rules = await client.ready
  const rows: string = await rules.seating(5)
  console.log(rows)
} finally {
  client.dispose()
}
```

## Cancel a seating calculation

A guest leaves the seating page while the worker is still loading. Pass
the page’s `AbortSignal` to `connect` to stop that worker. For example,
use the same `public/worker.mjs` and replace the script in the page above
with this module.

```html
<script type="module">
  import { connect } from './index.mjs'

  const answer = document.querySelector('output')
  const controller = new AbortController()
  const { signal } = controller
  window.addEventListener('pagehide', () => controller.abort(), { once: true })
  const client = connect(new Worker('./worker.mjs', { type: 'module' }), { signal })
  try {
    const rules = await client.ready
    answer.textContent = await rules.seating(5)
  } catch (error) {
    if (!signal.aborted) answer.textContent = 'Could not calculate seating.'
  } finally {
    client.dispose()
  }
</script>
```

The answer is **Two rows** if the page stays open. For a component, create
one worker and controller per mount and call `controller.abort()` in the
cleanup function. Use a fresh worker and controller when starting again.

Cancellation stops the entire worker. A signal that is already aborted
prevents the startup message. During loading, `ready` rejects with
`signal.reason`. After loading, pending and future calls reject with that
reason. Completed answers stay unchanged. The first stop wins, so a later
`dispose()` keeps the same reason. Use separate workers for calculations
that must stop independently.

## Limits and failures

- Give `connect` a new dedicated module worker. It owns that worker. Use the
  client to stop it. Calling `terminate()` yourself leaves no error event.
- Each call copies its inputs and output. The worker loads the Wasm module
  once and runs one call at a time. By default each call gets a fresh instance.
  With a `--persistent` browser build the worker reuses its instance until a trap.
  The usual browser limits apply. Up to 128 calls can wait for replies.
- Invalid arguments, a failed calculation or an input that cannot be copied
  reject just that call. The page can try another.
- A failed load rejects `ready`. Disposal, a worker error, a malformed reply
  or a timeout stops the worker and rejects all pending and future calls.
  The default timeout is 30 seconds for loading and for each request,
  including time waiting behind earlier calls. Create a fresh client to retry.

## Check in Chromium

With the source compiler on your path and Node.js 22 or later, run these
commands from `tools/browser-worker`.

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm test
```

Set `BLASTO` to the compiler path if needed. To use installed Chromium, skip
the browser download and set `CHROMIUM_PATH` to the executable. The test builds
three real functions, checks their TypeScript signatures and exercises calls,
errors and cleanup with fresh and persistent Wasm instances. The [tests](test.mjs)
also cancel a full queue of 128 calls and check that a second worker keeps
answering. Chromium runs with its sandbox enabled.

To repeat the checks in other engines, install the matching Playwright
browsers and run these commands in Bash.

```sh
npx playwright install firefox webkit
BLASTO_WORKER_BROWSER=firefox npm test
BLASTO_WORKER_BROWSER=webkit npm test
```

Linux WebKit does not establish Safari behavior on an Apple device.
