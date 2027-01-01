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

**Source preview after 0.8.0.** The [JavaScript adapter](../../tools/async-js/README.md#read-server-sent-events) can read the same service in Node.js. It passes each message to a decoder so only the words go into the card.

For a service that sends one JSON value per line, [read JSON Lines](../../tools/async-js/README.md#read-json-lines) and check each value before adding words to the card.

Try the [browser version](../../tools/async-js/README.md) to stop the simulated reply or check its length as it arrives. It runs entirely on your device.

For other services, see [read a reply while it arrives](../../docs/language/http.md#read-a-reply-while-it-arrives).

## Check a short answer from a local model

The [optional client](ollama.mjs) asks how long tea takes. It prints each growing draft. [Blasto](../../tools/async-js/example/answer.blasto) checks the text before it appears. A card holds up to 40 characters and needs a period at the end. A draft can still fail the final check. Use only the line marked **Card** as the finished answer.

**Source preview after 0.8.0.** Use Node.js 24.15 or newer, Rust, Cargo and the local compiler. Try the [offline test](ollama.test.mjs) first. It starts its own server on a temporary port. No model, API key or npm install is needed. From the repository root in Bash, run these commands.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
export BLASTO="$PWD/target/release/blasto"
"$BLASTO" spec check examples/streaming/card.blastospec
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

Press Ctrl+C to stop. The [stream helper](../../tools/async-js/README.md) closes the request on cancellation or rejection. The request asks for at most 48 tokens. The client stops after 60 seconds or 64 KiB of reply data. Each line must be a UTF-8 JSON record with a text response and a boolean `done`. Use a single line of plain answer text. Control and formatting characters are rejected. A cut-off reply, an invalid record or a length limit cannot finish the card.

For example, suppose you see `Draft "Three "`. The next line says `"done":false` but gives `"done_reason":"length"`. The client closes the request immediately. You keep the first draft. No later line can turn it into a finished card.

The [card rules](card.blastospec) allow a missing, null or empty `done_reason` while the answer grows. The final line must have `"done":true` and `"done_reason":"stop"`. It can include the last words of the answer.

### Keep the whole tea cup

For the answer **Hot 🍵.**, the network can deliver part of the cup in one read and the rest in another. The client waits for the full JSON line before showing the draft. The [offline test](ollama.test.mjs) also splits the JSON spelling `\ud83c\udf75` across two reads.

Each response string must contain complete characters. If two separate records each contain half of the cup, the [string reader](../../tools/async-js/README.md#read-strings-from-an-npm-package) rejects the first broken piece and closes the request. An earlier draft may still be visible. The [card rules](card.blastospec) apply to both local clients.

## Read a tea label with llama.cpp

A tea label says to steep for three minutes. The [timer client](llama.mjs)
asks a local model to copy the time. The last line of a successful run is
`Card "Three minutes."`. A `Draft` line is a preview. Never use a draft
to set a timer.

Use Node.js 24.15 or newer and the compiler setup above. First run the
[fixture tests](llama.test.mjs) from the repository root. These tests use
a temporary loopback server and never contact a model.

```sh
node --test examples/streaming/llama.test.mjs
```

### Run with a model

This optional step runs inference on your CPU. Use a trusted local
[llama.cpp build](https://github.com/ggml-org/llama.cpp/releases/tag/b13858)
and a compatible local GGUF file. Check their sources and licenses. The
example does not download either one. Use a free loopback port and start
the server with your own file path.

```sh
llama-server --offline --no-webui --no-agent --no-slots --host 127.0.0.1 --port 8999 \
  -m /path/to/model.gguf -c 1024 -t 2 -np 1 -n 48 -ngl 0 --no-warmup
```

Wait for the model to load. In another terminal with `BLASTO` set,
run the client from the project root.

```sh
node examples/streaming/llama.mjs 8999 three
```

One run printed the following lines.

```text
Draft "Three"
Draft "Three minutes"
Draft "Three minutes."
Card "Three minutes."
```

Try `two`, `three`, `five`, `seven`, `eight`, `nine`, `ten` or `twelve`.
Only these sample labels are allowed. The request gives the model two
worked examples using four and six minutes. It sends the chosen label to
`127.0.0.1` and asks for one short answer. The port must belong to your
offline server. Press Ctrl+C to cancel. Stop the server separately.

### What the checks cover

The client reads one JSON data line per event from the chat completions
endpoint. It passes complete text pieces to [streamTokens](../../tools/async-js/README.md#read-strings-from-an-npm-package).
The compiled Blasto rule checks the growing card and its final punctuation.
The host checks the exact time against the label. A wrong time, a reply
cut short by the token limit or a missing end marker cannot finish a card.
The client requests at most 48 tokens and stops after 60 seconds or
64 KiB of reply data. It accepts plain text only and refuses redirects.

On Linux x64 with llama.cpp b13858 and the
[SmolLM2 135M Instruct Q4_K_M file](https://huggingface.co/unsloth/SmolLM2-135M-Instruct-GGUF/tree/9e6855bc4be717fca1ef21360a1db4b29d5c559a),
all eight labels produced matching cards across 26 drafts. Cancelling
after one draft left the server ready for another request. This checks
streaming and copying a given time. Other models may split text differently
or fail to follow the example. No model is needed to read a known timer
value in a real app.
