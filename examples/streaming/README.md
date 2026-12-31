# Show an answer while it is being written

An AI service can take many seconds to finish an answer. This program shows each part as soon as it arrives.

**Source preview.** This needs a compiler built from this checkout. It is not in a published release yet.

[service.mjs](service.mjs) is a pretend AI service. It sends the same three parts every time, one second apart, so no AI is involved and you need no key. Start it with Node.js in one terminal.

```sh
node examples/streaming/service.mjs
```

Build [chat.blasto](chat.blasto) from the project folder and run it in another terminal.

```sh
target/release/blasto build examples/streaming/chat.blasto -o chat
./chat http://127.0.0.1:8901/chat "How long does tea take?"
```

The sentence grows on one line, a few words at a time.

```text
Tea takes about three minutes.
```

Try the [browser version](../../tools/async-js/README.md) to stop the simulated reply or check its length as it arrives. It runs entirely on your device.

For other services, see [read a reply while it arrives](../../docs/language/http.md#read-a-reply-while-it-arrives).

## Check a short answer from a local model

The [optional client](ollama.mjs) asks how long tea takes. It prints each growing draft. [Blasto](../../tools/async-js/example/answer.blasto) checks the text before it appears. A card holds up to 40 characters and needs a period at the end. A draft can still fail the final check. Use only the line marked **Card** as the finished answer.

**Source preview after 0.8.0.** Use Node.js 24.15 or newer, Rust, Cargo and the local compiler. Try the [offline test](ollama.test.mjs) first. It starts its own server on a temporary port. No model, API key or npm install is needed. From the repository root in Bash, run these commands.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
export BLASTO="$PWD/target/release/blasto"
node --test examples/streaming/ollama.test.mjs
```

The command example in the test prints these lines.

```text
Draft "Three "
Draft "Three minutes."
Card "Three minutes."
```

### Ask your own model

Only run this step if you have a trusted Ollama server with cloud access disabled and a text model already installed locally. Replace `my-model` with its local name. This step sends the fixed tea question to the server and runs inference. The actual words and timing depend on the model.

```sh
node examples/streaming/ollama.mjs my-model
```

The default address is `http://127.0.0.1:11434/api/generate`. For a different local port, put its number after the model name. The client ignores `OLLAMA_HOST` and refuses redirects. It accepts simple names and tags such as `tea:small`, without slashes or the word `cloud`. Only the server controls where inference happens. Use an offline server.

Press Ctrl+C to stop. The [stream helper](../../tools/async-js/README.md) closes the request on cancellation or rejection. The request asks for at most 48 tokens. The client stops after 60 seconds or 64 KiB of reply data. Each line must be a UTF-8 JSON record with a text response and a boolean `done`. Use a single line of plain answer text. Control and formatting characters are rejected. The final record must include `"done_reason":"stop"`. A cut-off reply, an invalid record or a length limit cannot finish the card.
