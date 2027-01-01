# Share a Blasto HTTP API with TypeScript

Two lunches cost 1,000 cents. Version 1 of the [menu](menu.blasto) returns that total. Version 2 adds an extra charge and returns a named quote. Adding 50 cents gives **1,050 cents**. Both [API versions](../../spec/examples/menu-api.blastospec) can run on one server while clients upgrade.

**Source preview after 0.8.0.** Use Node.js 22.12 or newer and TypeScript 5.4 or newer with the ES2022 and DOM libraries. Start in the repository root. Build the local CLI and set its path in Bash.

```sh
cargo build --release --locked
export BLASTO="$PWD/target/release/blasto"
"$BLASTO" test tools/http-client/menu.blasto
node tools/http-client/generate.mjs tools/http-client/menu.blasto v2 > menu.mts
"$BLASTO" serve tools/http-client/menu.blasto
```

The generator writes one TypeScript module to standard output. Choose a new file or an existing generated file you intend to replace. It asks the compiler for its OpenAPI description. Route names, integer ranges, query byte limits, body fields and reply types come from that description. The generated module works with the built-in Fetch API in a browser or Node.js.

To try a changed menu in React, [start a temporary preview](../../examples/react-quote/README.md#preview-a-menu-change). It generates a fresh client on startup and checks the form without writing to the checked-in client.

Use [watch mode](../../examples/react-quote/README.md#reload-after-a-save) to rebuild after saving the menu, an imported price or the form. A successful reload keeps edited lunch counts and extra cents that still fit the new limits. Ask for a new quote to see the price. If the form no longer matches the generated response type, the last working preview stays open while you correct the edit.

With the server running, save this as `lunch.mts` beside `menu.mts`.

```ts
import { createClient, type RequestFor } from './menu.mjs'

const call = createClient('http://127.0.0.1:3000')
const order: RequestFor<'quote'> = {
  query: { extra: 50 },
  body: { guests: 2, note: 'Ann' },
}
const reply = await call('quote', order)
console.log(reply.quote.cents)
```

In another terminal in the same directory, run these commands. They print `1050`.

```sh
tsc --strict --target ES2022 --module NodeNext lunch.mts
node lunch.mjs
```

## Find a drink

The [React example](../../examples/react-quote/README.md#find-a-drink) shows a byte count beside the search field. The same v2 client can read the declared maximum before it sends the request. Save this as `drink.mts` beside `menu.mts`.

```ts
import { checkQueryText, createClient } from './menu.mjs'

const call = createClient('http://127.0.0.1:3000')
const term = 'café'
const check = checkQueryText('drink', 'term', term)
if (check.problem === null) {
  const reply = await call('drink', { query: { term } })
  console.log(reply.drink)
}
```

With the menu server running, use `tsc --strict --target ES2022 --module NodeNext drink.mts` and `node drink.mjs`. This prints `Café latte`. In the source preview after 0.8.0, `checkQueryText` returns `bytes`, `maxBytes` and `problem` without making a request. The problem is `too-long` for text over the UTF-8 byte limit, `characters` for a control character or an unpaired surrogate, and `null` for valid text. The byte limit takes precedence. The API accepts an empty term. The example form also asks for at least one non-whitespace character.

Use `queryByteLimit('drink', 'term')` if you only need the maximum. Pass the operation and a text query field. An integer input, a body field or an unknown name fails the TypeScript check. JavaScript callers get a `TypeError`. The client still validates the complete request.

## Keep an older app working

Use a separate URL prefix such as `/v1/` and `/v2/` for each major version. Keep helper names unique. Generate a client for `v1`, `v2` or `all`. The version selects complete path segments, so `v2` excludes `/v20/menu`. Only `all` includes unversioned routes. An empty selection fails.

Keep a copy of the client in the app. In CI, run the generator with the same version and `--check` to detect any difference without writing the file. Inspect the diff before updating. A route can still change its business rules while keeping the same types. Keep the server tests too.

```sh
node tools/http-client/generate.mjs tools/http-client/menu.blasto v2 --check menu.mts
```

## Send a checkbox choice

**Source preview after 0.8.0.** Check **Vegetarian** for bean soup. Leave it unchecked for chicken soup. Build a client for the [soup example](../../examples/soup.blasto) from the repository root with the same source compiler as above.

```sh
node tools/http-client/generate.mjs examples/soup.blasto v2 > soup.mts
"$BLASTO" serve examples/soup.blasto
```

In another terminal save this as `choose.mts` beside `soup.mts`.

```ts
import { createClient } from './soup.mjs'

const call = createClient('http://127.0.0.1:3000')
const reply = await call('soup', { query: { vegetarian: false } })
console.log(reply.item)
```

Run `tsc --strict --target ES2022 --module NodeNext choose.mts` and `node choose.mjs`. This prints `Chicken soup`. In a browser, pass `box.checked` in place of `false`. The [browser check](../../examples/frameworks/compat/http.mjs) tries both choices and compares the reply with local Wasm. The client rejects strings such as `"false"` before sending a request.

For two boxes, the [React lunch special](../../examples/react-quote/README.md#choose-a-lunch-special) uses the v2 client generated from [the menu](menu.blasto). Try `await call('special', { query: { vegetarian: true, spicy: false } })` with the menu server. The reply is `{"dish":"Garden pasta"}`. Both fields are required.

## Use the API limits in a form

A menu can accept up to 200 extra cents. Read both ends of that range from the generated module. After regenerating it, the same form picks up a new limit.

```ts
import { integerLimits } from './menu.mjs'

const extra = integerLimits('quote', 'query', 'extra')
console.log(extra.min, extra.max) // 0 200
const guests = integerLimits('quote', 'body', 'guests')
console.log(guests.min, guests.max) // 0 255
```

Pass the operation name, `query` or `body`, and the field names in order. TypeScript checks each step. JavaScript gets a `TypeError` for an unknown operation, a missing field or a path that does not end at an integer.

Each call returns a fresh pair. In [the React form](../../examples/react-quote/app.tsx), the guest count starts at one even though a `u8` allows zero. Changing the form limits leaves the client’s request checks in place. Always enforce the API rules on the server too.

### Read the count for each snack

Each snack in the [bag example](test.mjs) allows a count from 0 to 255. With the client generated for that test, use `'*'` for one list step. All items share the same limits.

```ts
const count = integerLimits('store', 'body', 'snacks', '*', 'count')
console.log(count.min, count.max) // 0 255
```

For a single nested object, use the field names directly. For example, `integerLimits('store', 'body', 'sample', 'discount')` gives 0 through 65535. No sample order or list index is needed. Optional or nullable fields still allow omission or null according to the API. The limits describe the value when it is an integer.

### Check how many snacks fit

A bag can have 1,024 snacks. If you have already added 1,020, the form
can show **4 places left**. The generated client reads the maximum from
the API description without sending a request.

With the v2 client from the [bag example](test.mjs), import `listLimit`
alongside `integerLimits`. The first call below checks the whole bag.
The second checks the labels on one snack.

```ts
const capacity = listLimit('store', 'body', 'snacks')
const perSnack = listLimit('store', 'body', 'snacks', '*', 'labels')
console.log(capacity - 1020, perSnack) // 4 1024
```

Stop at the list whose size you want. Use `'*'` only to go inside a list.
For example, `listLimit('store', 'body', 'names')` gives the maximum number
of names. An index like `0` or a field like `count` fails the type check.
JavaScript callers get a `TypeError` for an invalid path.

The maximum applies when the list is present. The whole JSON request must
still fit in 1 MiB, even when every list is within its limit.

## Handle limits and failures

- Use the helper name as the operation name. Supply `{}` for a route without inputs. Use `query` for numeric fields and `body` for a JSON record. In the source preview, GET also accepts [Boolean flags](#send-a-checkbox-choice) and [one text query](../../docs/language/web.md#search-by-name). The v2 menu client accepts `call('drink', { query: { term: 'café' } })`. Pass plain text. The client checks the UTF-8 limit in `x-maxBytes` and encodes the value once. Use `ResponseFor<'quote'>` to name the full reply type. HEAD returns no value.
- A TypeScript number still needs runtime checks. The client checks integer ranges, required, optional and nullable fields, lists and the 1 MiB request body limit before sending. It checks the parsed JSON shape on success. Use a trusted server. The client reads the JSON text before checking its shape. You can [limit the reply size](#limit-the-reply-size).
- A non-200 status throws `HttpError` with a numeric `status`. The client cancels the unread body and reports the status without waiting for cleanup. Invalid shapes raise `TypeError`. The optional third argument to a call is an `AbortSignal`. Aborting a request cannot undo server work.
- Pass an HTTP or HTTPS origin with no path. Requests omit credentials and refuse redirects. Use the same origin in a browser or configure [CORS](../../docs/language/web.md#allow-a-browser-origin) for public routes. Version selection does not enforce access control. This generator covers public Blasto HTTP operations and leaves out WebSockets.

### Limit the reply size

The [React menu](../../examples/react-quote/README.md#when-a-quote-is-too-large) needs only a short name and a price. It accepts a reply of exactly 1,024 bytes. One more byte stops the read with a `RangeError`. To use the same limit in `lunch.mts`, replace the line that creates the client.

```ts
const call = createClient('http://127.0.0.1:3000', { maxResponseBytes: 1024 })
```

Choose a positive safe integer. Omit the option for no client size limit. Each successful JSON reply gets its own count. Include the whole JSON body, even spaces. Fetch delivers bytes after decompression, so the client counts those instead of relying on the `Content-Length` header. A limit still allows Fetch to deliver a large chunk. The decoded text and parsed object also need memory. Use an abort signal to limit how long you wait.

A name such as `Zoë 🍵` can arrive in several pieces. The client joins split characters and rejects damaged UTF-8 with a `TypeError`. It also rejects unpaired surrogates in JSON fields, including in a request before sending it. On a size or decoding error it cancels the reader without waiting for cleanup. A HEAD reply has no JSON to read. HTTP errors still report the status and any available retry delay.

### Tell someone when to try again

If a busy service replies with HTTP 429 or 503 and `Retry-After: 9`, the [React menu](../../examples/react-quote/README.md#when-the-menu-is-busy) suggests trying again in nine seconds. The client sends each request once. Only repeat a request when it is safe to do so.

Import `HttpError` alongside `createClient` in the lunch example. To handle a delay, replace the call and its output with this code.

```ts
try {
  const reply = await call('quote', order)
  console.log(reply.quote.cents)
} catch (error) {
  if (!(error instanceof HttpError) || error.retryAfterSeconds === undefined) throw error
  console.log('Wait in seconds', error.retryAfterSeconds)
}
```

The service can also give a time to try again. These headers give the same nine-second wait, even if the clock on your phone is wrong.

```http
Date: Tue, 29 Feb 2028 23:59:56 GMT
Retry-After: Wed, 01 Mar 2028 00:00:05 GMT
```

The read-only field accepts a decimal count from 0 through 9007199254740991. For a date, the client subtracts the reply's `Date` from `Retry-After`. Both dates must use the standard GMT form shown above (IMF-fixdate), including the correct weekday. A time at or before `Date` gives zero. The wait is measured when the server sent the reply. It does not count down.

Across origins, expose `Retry-After` for a count. For dates use `Access-Control-Expose-Headers: Retry-After, Date`. Other statuses, oversized counts and missing, hidden or invalid required values leave the field `undefined`. The client keeps the HTTP status code in each case.

## Test the generator

After the compiler setup above, use the repository's pinned TypeScript package and a loopback server. The browser test needs the WASI target.

```sh
rustup target add wasm32-wasip1
npm ci --prefix benchmarks/open-model/typescript --ignore-scripts
node tools/http-client/test.mjs benchmarks/open-model/typescript/node_modules/typescript/bin/tsc
```

The Node.js test passes a bag of snacks from a browser Wasm module to a server and back. Both use the same exported Blasto interfaces for the bag and its contents. It builds both clients, checks valid and invalid TypeScript calls, changes one version, checks the older client and calls the compiled menu server. It also checks oversized and malformed inputs, cancellation, HEAD replies and unexpected server responses.

### Repeat the request in three browsers

Use the [framework browser setup](../../examples/frameworks/compat/README.md#run-the-browser-checks) to install the framework dependencies and Playwright browsers. You can skip the framework build. Back in the repository root, run the client check with one extra flag.

```sh
node tools/http-client/test.mjs benchmarks/open-model/typescript/node_modules/typescript/bin/tsc --browsers
```

The [browser check](../../examples/frameworks/compat/http.mjs) supplies the local page, generated scripts and Wasm file. Each browser rejects a count of 256 and a list of 1,025 labels locally. It sends two PUT requests to the running Blasto server. The first carries 1,024 numbered labels and the second carries counts of 0 and 255. Chromium, Firefox and WebKit must get both bags back with the original values in order after another Wasm call. Chromium needs its sandbox available.

The [page example](../../tests/http-query.mjs) gives the search term eight UTF-8 bytes, allows pages 1 through 3 and accepts 1 through 20 results per page. Read the limits with `queryByteLimit('pageLabel', 'term')` and `integerLimits('pageLabel', 'query', 'size')`. With 20 results per page, page 3 starts at result 41. Each browser compares that answer with the local Wasm call. A fourth page, a ninth byte or a size of 21 must fail before the client sends a request.
