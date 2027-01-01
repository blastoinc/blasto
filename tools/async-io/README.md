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

## Cancel a native price request on Linux

A cashier starts a 500-cent order with 20% off. That order pauses after a subtotal of **400 cents**. A second order arrives for 250 cents with 10% off. The cashier can finish the second order for **225 cents** while the first is waiting. Cancelling the first read closes its socket and discards the partial order.

The [Python reader](native/quotes.py) uses asyncio for the socket and calls [the native Blasto calculation](../../examples/native/price.blasto) for each discount. The [nine checks](native/check.py) use private Linux socket pairs, with no listening port or external service. Use Python 3.11 or newer, Node 22 or newer and a Rust toolchain on Linux. Run from the repository root with a source build after 0.8.0.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
target/release/blasto test examples/native/price.blasto
target/release/blasto test examples/native/price.blasto --target wasm32-wasip1
python3 -I tools/async-io/native/check.py --blasto target/release/blasto
```

### Wait for a slow display

The [cashier demo](native/demo.py) sends the whole first order at once. Its display pauses after the first price. The cashier can finish another order while the display waits. Use a new output folder for the native library.

```sh
target/release/blasto build examples/native/price.blasto --emit=native --function price --release -o target/cashier
python3 -I tools/async-io/native/demo.py --kit target/cashier
```

```text
First order is at 400 cents
Second order totals 225 cents
First order is at 625 cents
First order totals 625 cents
```

Now cancel the first order while the display is waiting.

```sh
python3 -I tools/async-io/native/demo.py --kit target/cashier --cancel
```

```text
First order is at 400 cents
Second order totals 225 cents
First order cancelled.
```

Pass a regular or async function as `progress`. If it returns an awaitable, the reader waits for it before processing the next row, even when both rows arrived together. A failed update closes the socket and raises the error. A cancelled order returns no total. Let cancellation reach the reader by re-raising `CancelledError` if you catch it in the callback. See the [order rules](native/quotes.blastospec).

### Read a complete order

Send one to 64 ASCII lines of `cents,discount` with LF endings. Finish with `END` and LF, then close the sending half of the socket. For example, this order totals **625 cents**.

```text
500,20
250,10
END
```

Use 0 through 4,294,967,295 cents and a discount from 0 through 100. Leave out spaces, signs and extra leading zeros. The [binding](../../examples/desktop/blasto_price.py) checks each range before the native call. Python adds the rounded prices and only returns the total after a clean end of stream. A missing end marker, trailing bytes or a bad price fails the batch. Treat progress updates as provisional.

Give `quote_batch` a dedicated connected stream socket and a trusted `Price` instance. Use an outer `with` for the socket in case the task never starts. Once running, the reader closes it on success, failure or cancellation. Set an overall deadline with `asyncio.timeout` and await a cancelled task before leaving the caller. Cancellation takes effect at a wait, including during an async update or between rows. Keep synchronous callback work and the native calculation short. Neither can be interrupted in progress.
