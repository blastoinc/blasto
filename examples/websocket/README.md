# Follow an order over an open connection

You order tea and want to know when it is ready. This program sends the order once. The kitchen then writes back whenever something changes, so the program never has to ask again.

**Source preview.** This needs a compiler built from this checkout. It is not in a published release yet.

[kitchen.mjs](kitchen.mjs) is a pretend kitchen on your own computer. No AI is involved and you need no key. Start it with Node.js in one terminal.

```sh
node examples/websocket/kitchen.mjs
```

Build [order.blasto](order.blasto) from the project folder and run it in another terminal.

```sh
target/release/blasto build examples/websocket/order.blasto -o order
./order ws://127.0.0.1:8902 Tea
```

`OK` means that the order went out. The last line follows one second after the others.

```text
OK
Tea is on the stove
Tea is ready
```

## Open your own cafe

[cafe.blasto](cafe.blasto) plays the kitchen in Blasto. Start it in the first terminal instead of `kitchen.mjs`.

```sh
target/release/blasto serve examples/websocket/cafe.blasto --port 3000
```

Then order from it.

```sh
./order ws://127.0.0.1:3000/orders Tea
```

You see the same three lines, this time without a pause. When the function ends, Blasto says goodbye to the visitor.

To use a real service, see [keep a connection open](../../docs/language/websocket.md).
