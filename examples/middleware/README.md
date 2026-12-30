# Remember a temperature unit

A weather page shows **20 °C**. Choose Fahrenheit and the next visit shows **68 °F**. A small Worker wrapper remembers that choice for seven days. It keeps no user ID or server-side state.

**Source preview after 0.8.0.** Use a compiler built from this checkout. Everything in the check runs locally. It needs no account, network service or AI.

## Try it

Use Node.js 22.19 or later and Rust with the `wasm32-wasip1` target installed. From the repository root, run the following commands.

```sh
cargo build --release --locked
node examples/middleware/check.mjs target/release/blasto
```

After two build messages, expect this line.

```text
20 °C → 68 °F. Preference, cookie, CORS and error checks passed.
```

[The check](check.mjs) builds [the two routes](temperature.blasto) in a temporary folder with CORS off and again with one allowed origin. It sends requests to the generated Worker in memory and carries the cookie from one reply to the next.

## How the page uses the choice

1. A same-origin HTTPS page sends `POST /units?fahrenheit=1`. The route returns `{"unit":"fahrenheit"}`. The wrapper adds a cookie. Use `0` to switch back.
2. On `GET /temperature?celsius=20` the route returns `{"reading":{"celsius":20,"fahrenheit":68}}`. The wrapper adds `Temperature-Unit: fahrenheit`. With no preference it selects `celsius`. The example accepts whole degrees from 0 through 100 °C.
3. The page selects the matching field in the reply. It never needs to read the cookie.

```js
const response = await fetch('/temperature?celsius=20')
if (!response.ok) throw new Error('Temperature unavailable')
const { reading } = await response.json()
const fahrenheit = response.headers.get('Temperature-Unit') === 'fahrenheit'
console.log(fahrenheit ? reading.fahrenheit + ' °F' : reading.celsius + ' °C')
```

## Opt in at the host

Build the Worker into a fresh folder. The CLI checks the exact public routes before writing the output.

```sh
target/release/blasto build examples/middleware/temperature.blasto --emit=worker \
  --expect-get /temperature --expect-route POST /units -o target/temperature-worker
```

A Worker entry file at the repository root can wrap the generated handler like this.

```js
import routes from './target/temperature-worker/worker.mjs'
import { withUnits } from './examples/middleware/units.mjs'

export default withUnits(routes)
```

Only the entry that calls [`withUnits`](units.mjs) adds this behavior. Keep the generated files unchanged.

## Boundaries

- Only a successful POST with a matching HTTPS `Origin` can set the `__Host-temperature-unit` cookie. It has `Secure`, `HttpOnly`, `SameSite=Strict` and `Path=/`, with no domain attribute.
- The example accepts a simple ASCII cookie header of at most 1,024 characters and 16 pairs. A malformed pair, repeated preference or unknown unit falls back to Celsius. The preference only selects a display label. Never use it to establish identity or grant access.
- Personalized replies use `Cache-Control: private, no-store`. The temperature reply adds `Cookie` to `Vary`. The wrapper preserves the generated CORS headers and passes through requests that specify another origin, preflights, other methods and errors unchanged.
