# Stop a simulated reply halfway through

Play the answer to **How long does tea take?** The first words appear, then the card fills in. Press **Stop** to keep the words so far. Play again to see **Tea takes about three minutes.** Include a second sentence and Blasto rejects the oversized card.

**Source preview after 0.8.0.** The [page](example/main.mts) simulates an AI token stream with fixed text and a timer on this device. No model, credentials or external service are involved. JavaScript handles promises and cancellation. [Blasto](example/answer.blasto) checks the growing answer and the finished card in WebAssembly.

For a local model server, try the [optional Ollama client](../../examples/streaming/README.md#check-a-short-answer-from-a-local-model). Its offline test uses the same Blasto rule and runs without a model.

## Play the example

Use Node.js 22.12 or newer, npm, Rust and Python 3. From the repository root, start with a new `public` folder.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
export PATH="$PWD/target/release:$PATH"
cd tools/async-js
npm ci --ignore-scripts
mkdir public
cp index.mjs index.d.mts example/main.mts example/index.html public/
blasto build example/answer.blasto --emit=browser --release --function review --npm-package @tea/answer -o public/kit
npx tsc --strict --target es2022 --module nodenext public/main.mts
python3 -m http.server 4173 --bind 127.0.0.1 --directory public
```

Open [the tea card](http://127.0.0.1:4173/). Each piece arrives after 600 milliseconds. The card holds up to 40 Unicode scalar values. A finished answer must end in a period. The page displays accepted drafts as plain text and clears the card on a rule violation.

## Connect a JavaScript host

Use a [private npm package](../../docs/language/cli.md#share-a-private-npm-package) in a Node.js ES module or a browser project with a bundler. From a separate project, install the two local folders with `npm install --ignore-scripts --install-links /path/to/tools/async-js /path/to/tools/async-js/public/kit`. The [TypeScript consumer](consumer.mts) uses both packages. For a single asynchronous result, pass a callback to `callHost`.

```ts
import { callHost } from '@blasto/async-js'
import { Blasto } from '@tea/answer'

const tea = await Blasto.load()
const controller = new AbortController()
const card = await callHost({
  signal: controller.signal,
  request: async () => 'Tea takes about three minutes.',
  apply: text => tea.review(text, true),
})
console.log(card.text)
```

This prints **Tea takes about three minutes.** Replace `request` with a trusted JavaScript or npm function that accepts an `AbortSignal` and returns a promise. TypeScript checks the result against the argument to `apply`. The host calls synchronous Blasto exports. Direct npm imports and host callbacks inside a `.blasto` file remain unsupported.

For a stream, call `streamText` with the following options.

| Option | What to supply |
| --- | --- |
| `signal` | A fresh controller's signal for this reply. |
| `open(signal)` | An unlocked `ReadableStream<Uint8Array>`, an `AsyncIterable<Uint8Array>` or a promise for either. |
| `review(text, finished)` | A synchronous calculation returning a record with an `error` string. An empty string accepts the draft. |
| `update(draft, signal)` | Display an accepted draft. Return a promise to delay the next read until this update completes. |

The adapter handles split UTF-8 characters and reviews accumulated text after each decoded piece. It calls `review` with `finished` set to true at the end, even for empty input. The promise resolves to the final review or the first review with an error. Rejected drafts never reach `update`. Handle the returned result separately.

The adapter rejects malformed UTF-8, streams over 8,192 bytes or 256 chunks, and callback failures. The limits bound repeated calculations for short replies. The host must separately limit any upstream buffering. Use [streamJsonLines](#read-json-lines) for one JSON value per line or [streamEvents](#read-server-sent-events) for server-sent events. The [native streaming example](../../examples/streaming/README.md) reads events directly.

Call `controller.abort()` to reject a pending operation with the signal's reason and cancel the stream reader. The adapter ignores late replies. Pass the signal through to the host and check it before applying delayed UI changes. Cancellation cannot undo side effects or interrupt a synchronous Wasm call.

## Read JSON Lines

Two lines of JSON make one card that says **Hot 🍵.** The first draft shows **Hot** followed by a space. The second adds the cup and period. Try this after loading `tea` above.

```ts
const { streamJsonLines } = await import('@blasto/async-js')
const signal = new AbortController().signal
const lines = await streamJsonLines({
  signal,
  async *open() {
    yield new TextEncoder().encode('{"text":"Hot "}\n{"text":"🍵."}\n')
  },
  decode(value) {
    if (!value || typeof value !== 'object' || !('text' in value) || typeof value.text !== 'string') {
      throw new Error('Expected a text field')
    }
    return value.text
  },
  review: tea.review,
  update(draft) { console.log(draft.text) },
})
if (lines.error) throw new Error(lines.error)
```

Give `open` a byte stream or async iterator as for [streamText](#read-bytes-from-an-npm-package). The adapter parses one JSON value per line. TypeScript treats each value as `unknown`. Check its shape in `decode` and return a complete string immediately. Return an empty string to skip a draft or throw to stop. The adapter waits for each update before decoding another record.

Use UTF-8 with LF or CRLF. The last value can end without a newline. Blank lines, a leading byte order mark and broken JSON fail the read. The adapter uses JavaScript’s `JSON.parse`. Send large identifiers as strings to keep every digit.

A reply can contain up to 256 records in up to 256 chunks. The input including line endings and the combined text from `decode` each have an 8,192-byte limit. If the service requires a particular final record, check it separately before using the result. See the [local model example](../../examples/streaming/README.md#check-a-short-answer-from-a-local-model).

## Read server-sent events

**Source preview after 0.8.0.** The [practice service](../../examples/streaming/service.mjs) sends three messages. The first draft says **Tea takes**. The finished card says **Tea takes about three minutes.** The [Blasto rule](example/answer.blasto) counts only the answer.

Start the service with `node examples/streaming/service.mjs` from the repository root. In the Node.js project above, try this after loading `tea`.

```ts
const { streamEvents } = await import('@blasto/async-js')
const answer = await streamEvents({
  signal: AbortSignal.timeout(10000),
  async open(signal) {
    const reply = await fetch('http://127.0.0.1:8901/chat', {
      method: 'POST', signal,
      body: JSON.stringify({ stream: true, question: 'How long does tea take?' }),
    })
    if (!reply.ok || !reply.body) throw new Error('No reply')
    return reply.body
  },
  decode(data) { return JSON.parse(data).text },
  review: tea.review,
  update(draft) { console.log(draft.text) },
})
console.log(answer.error || answer.text)
```

The last draft and the finished answer print the same sentence. Stop the practice service with Ctrl+C. On a web page, use a server on the same origin or one that permits requests from your page.

Give `open` the same byte sources as `streamText`. For each blank line ending an event with data, `decode(data, event)` receives the data lines joined with a newline and the event name (default `message`). Return a complete string immediately. Return an empty string to skip an update. Throw to reject a message. The adapter waits for each update before decoding the next event, even when both arrive together.

The adapter accepts LF, CRLF and CR line endings. It ignores comments, IDs and retry hints. It rejects a final data field without a closing blank line. It allows up to 8,192 input bytes including framing, 256 chunks, 256 events and 8,192 UTF-8 bytes of decoded text. Use this for a finite reply. It never reconnects. Services that require a special stop message need their own completion check, as in the [timer example](../../examples/streaming/llama.mjs).

## Read bytes from an npm package

A package can deliver a single character in two pieces. Pass the bytes
straight to `streamText`. Try this after loading `tea` above.

```ts
const { streamText } = await import('@blasto/async-js')
const cup = new TextEncoder().encode('🍵 Tea.')
const answer = await streamText({
  signal: new AbortController().signal,
  async *open() {
    yield cup.subarray(0, 2)
    yield cup.subarray(2)
  },
  review: tea.review,
  update(draft) { console.log(draft.text) },
})
console.log(answer.error || answer.text)
```

The first piece contains half the cup character. The card waits for the
rest, then prints **🍵 Tea.** once for the draft and once for the final answer.
An incomplete character at the end rejects the reply.

In Node.js, `open` can also return a readable stream of `Buffer` chunks.
Leave the stream in byte mode. The adapter waits for each update before
requesting the next piece. Even an empty piece counts toward the
[chunk limit](../../spec/examples/stream-reply.blastospec). On an early stop
it asks the iterator to close with `return()` when available. Pass the signal
to the source too, since an outstanding read can delay cleanup.

## Read strings from an npm package

If your library returns an async iterable of text, use `streamTokens`.
It accepts an async generator directly or a promise for an async iterable.
Try this after loading `tea` in the example above.

```ts
const { streamTokens } = await import('@blasto/async-js')
const reply = await streamTokens({
  signal: new AbortController().signal,
  async *open() {
    yield 'Hot '
    yield 'tea.'
  },
  review: tea.review,
  update(card) { console.log(card.text) },
})
console.log(reply.error || reply.text)
```

The two updates print `Hot ` and `Hot tea.`. The last line prints the
finished answer, `Hot tea.`. To connect a library, pass the signal to
its request in `open(signal)` and yield the new text from each event.
Each token must be a complete Unicode string. Use `streamText` for raw
bytes, which can split a character across reads.

The same 8,192 byte UTF-8 limit and 256 piece limit apply. Empty strings
count toward the piece limit. The adapter waits for each update before
requesting more. On cancellation, rejection or failure it calls the
iterator’s `return()` method if present. The host may still need time to
finish pending work. Cleanup errors do not replace the original result.

## Stop a web stream of strings

When a package gives you a `ReadableStream<string>`, return it from
`open` directly or through a promise. Try replacing the generator in
the previous example with this method.

```ts
open() {
  return new ReadableStream<string>({
    start(controller) {
      controller.enqueue('Hot ')
      controller.enqueue('tea.')
      controller.close()
    },
  })
},
```

The [TypeScript example](consumer.mts) produces the same two drafts and
finished card. Supply an unlocked stream of complete Unicode strings.
The adapter holds a reader while displaying drafts. Calling
`controller.abort()` on the **AbortController** cancels a pending read
and releases the lock even if the source never sends another word.
The source can still take time to shut down. For a response body with
raw bytes, use [streamText](#read-bytes-from-an-npm-package).

## Check the example

With the source compiler on your path, run these commands in this folder.

```sh
npx playwright install chromium
npm test
```

Set `CHROMIUM_PATH` to an installed Chromium executable to skip the download. Set `BLASTO` to an absolute compiler path if needed. The [tests](test.mjs) install both private packages offline in a temporary project, check TypeScript, run the actual Wasm in Node and exercise playback, cancellation, rejection and missing assets in Chromium.

To repeat the check in Firefox and WebKit, install them with
`npx playwright install firefox webkit`. In Bash, run
`BLASTO_BROWSER=firefox npm test` and `BLASTO_BROWSER=webkit npm test`.
Use `FIREFOX_PATH` or `WEBKIT_PATH` for an existing compatible browser.
