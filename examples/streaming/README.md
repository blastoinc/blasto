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

To use a real service, see [read a reply while it arrives](../../docs/language/http.md#read-a-reply-while-it-arrives).
