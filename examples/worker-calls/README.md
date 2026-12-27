# Let a Blasto program make its own calls in a Worker

A café page can show today's drink, save a note and send an order. In each case a small Blasto program contacts the other service itself. Everything here runs on your computer. You don't need a Cloudflare account, and no AI is involved.

**Source preview.** This needs a compiler built from this checkout. It is not in a published release yet.

## Three small programs

| Program | What it does | What it prints |
| --- | --- | --- |
| [menu.blasto](menu.blasto) | Asks another website for today's drink. | `Today's drink: Mint tea`, or `Water` if the website is down |
| [note.blasto](note.blasto) | Saves a note, then reads it back. | `Saved: Bring cups` |
| [order.blasto](order.blasto) | Sends an order with a secret token. | `Order sent: {"received":{"item":"Tea"}}` |

## Build them

From the project folder, use Rust 1.88+ with Cargo and rustup, a native linker and Node.js 22.19+.

```sh
cargo build --release --locked
rustup target add wasm32-wasip1
cd examples/worker-calls
mkdir build
../../target/release/blasto build menu.blasto --emit=worker-module --release -o build/menu
../../target/release/blasto build note.blasto --emit=worker-module --release -o build/note
../../target/release/blasto build order.blasto --emit=worker-module --release -o build/order
```

Each build needs a new folder. Move the old `build` folder aside before you build again.

## Try them

[cafe.mjs](cafe.mjs) is a pretend café website. Start it in one terminal.

```sh
node cafe.mjs
```

Start the Worker in a second terminal, from the same folder. The first run may download tools.

```sh
npx --yes wrangler@4.176.0 dev --local
```

Then try each program in a third terminal.

```sh
curl http://127.0.0.1:8844/menu
curl -d 'Bring cups' http://127.0.0.1:8844/note
curl -d '{"item":"Tea"}' http://127.0.0.1:8844/order
```

You see the three lines from the table. Stop `cafe.mjs` with Ctrl+C and ask for the menu again. It now says `Today's drink: Water`.

## How it works

[worker.mjs](worker.mjs) passes text to a program and returns what the program prints. The `host.mjs` file that Blasto builds makes the calls the program asks for.

`order.blasto` holds only the name `CAFE_TOKEN`. `host.mjs` adds the token's value to the request, so the program never sees it. The Worker also hands each program only the settings it needs.

The token and the saved notes in this example are for practice. Anyone who can open the page can save a note or send an order, so add a sign-in check before you put something like this online. See the [Worker guide](../../docs/language/worker.md#let-your-own-program-make-calls) for the limits.
