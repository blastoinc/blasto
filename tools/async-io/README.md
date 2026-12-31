# Stop reading prices while they arrive

A shop sends two prices over a local HTTP connection. Blasto checks the prices and adds them to get **375 cents**. In the second run, stop after the first **125 cents**. The shop sees its open connection close before it finishes sending the list.

**Source preview after 0.8.0.** This example uses Node.js 22.12 or newer, Rust and a compiler built from this checkout. Each run starts its own server on an available IPv4 loopback port. The prices are fixed examples. No external service, credentials or npm packages are needed.

## Try both runs

Start in the repository root.

```sh
cargo build --release --locked
rustup target add wasm32-wasip1
export BLASTO="$PWD/target/release/blasto"
cd tools/async-io
node demo.mjs
node demo.mjs --cancel
```

The first run typically prints the following lines. A single network read can contain several prices, so the progress messages may be combined.

```text
125 cents so far
375 cents so far
2 items cost 375 cents
```

In the second run the server leaves the reply open after sending the first price. The client calls `controller.abort()` from the first progress update. The demo waits for the server to observe that request's socket closing before it shuts down the server.

```text
125 cents so far
Stopped. The server saw the connection close.
```

## How it works

1. The [local runner](local.mjs) builds [prices.blasto](prices.blasto) as a [browser WebAssembly module](../../docs/language/cli.md#call-blasto-from-javascript) and loads it into Node. Compilation finishes before the request starts.
2. The [Fetch adapter](index.mjs) sends a GET request to `http://127.0.0.1:<port>/prices`. It combines the caller's signal with a deadline and passes that signal directly to Fetch. This cancels an active request even when no response headers have arrived.
3. The [stream reader](../async-js/README.md) decodes UTF-8 from the response's `ReadableStream`. After each piece, Blasto synchronously reviews the accumulated text and totals complete lines. A price split between reads counts only after its newline. The final review requires a complete list.
4. The [demo](demo.mjs) displays progress. Only use the final resolved result as a complete total. Later rows can invalidate earlier progress.

JavaScript owns asynchronous I/O, deadlines and cancellation. The Blasto calculation is synchronous. Stopping the request cannot interrupt a running Wasm calculation or undo work the server already completed. This example uses the browser build in Node and leaves the language's [local promises](../../docs/language/syntax.md#wait-for-a-calculation) unchanged.

## Use the adapter

Pass `fetchPrices` an object containing a trusted local `port`, the loaded Blasto `review` function and an optional `signal`, `timeoutMs` and `onProgress`. Use `onProgress(draft, signal)` to read `draft.items` and `draft.cents`. Return a promise to delay the next read. Check the signal before applying a delayed update. The default timeout is five seconds and accepts whole milliseconds from 1 through 60,000.

The server must reply with HTTP 200 and `text/plain`, optionally with `charset=utf-8`. Use 1 to 32 lines of unsigned decimal digits, each ending in LF. Each price may be 0 through 100,000 cents. The adapter omits credentials and refuses redirects.

| Outcome | What the caller receives |
| --- | --- |
| Complete list | A record with `items`, `cents` and an empty `error` |
| Caller cancellation | The signal's reason, usually an `AbortError` |
| Deadline | `TimeoutError` |
| Non-200 reply | `HttpError` with a numeric `status` |
| Network failure, redirect, wrong content type or malformed UTF-8 | `TypeError` |
| Invalid or incomplete price list | `SyntaxError` |
| Over 4,096 bytes or 256 chunks | `RangeError` |

The byte limit matches the generated Wasm string argument. The host checks both the declared length and the actual response bytes before passing text to Blasto. Fetch and the operating system may buffer additional data. Use the [HTTP client generator](../http-client/README.md) for ordinary versioned JSON operations.

## Verify locally

```sh
"$BLASTO" check prices.blasto
"$BLASTO" test prices.blasto
"$BLASTO" test prices.blasto --target wasm32-wasip1
node --test test.mjs
```

The 13 Blasto assertions run on each target. The [16 network tests](test.mjs) use real loopback sockets. They check interrupted responses while waiting for headers, reading the body or awaiting a progress callback, plus timeout, broken connections, bad data, both read limits and a successful split price.
