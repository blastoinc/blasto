# Let a Blasto program make its own calls in a Worker

A café page can show today's drink, save a note, send an order and tell a customer when a drink is ready. In each case a small Blasto program contacts the other service itself. Everything here runs on your computer. You don't need a Cloudflare account, and no AI is involved.

**Source preview.** This needs a compiler built from this checkout. It is not in a published release yet.

## Four small programs

| Program | What it does | What it prints |
| --- | --- | --- |
| [menu.blasto](menu.blasto) | Asks another website for today's drink. | `Today's drink: Mint tea`, or `Water` if the website is down |
| [note.blasto](note.blasto) | Saves a note, then reads it back. | `Saved: Bring cups` |
| [order.blasto](order.blasto) | Sends an order with a secret token. | `Order sent: {"received":{"item":"Tea"}}` |
| [live.blasto](live.blasto) | Shows a line while the drink is made, then another when it is ready. | `We have your order`, then `Mint tea is ready` |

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
../../target/release/blasto build live.blasto --emit=worker-module --release -o build/live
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
curl -N http://127.0.0.1:8844/live
```

You see the lines from the table. The last program answers in two steps, two seconds apart. Stop `cafe.mjs` with Ctrl+C and ask for the menu again. It now says `Today's drink: Water`.

## How it works

[worker.mjs](worker.mjs) passes text to a program and returns what the program prints. For `live.blasto` it uses `stream`, which sends each line right away. The `host.mjs` file that Blasto builds makes the calls the program asks for.

`order.blasto` holds only the name `CAFE_TOKEN`. `host.mjs` adds the token's value to the request, so the program never sees it. The Worker also hands each program only the settings it needs.

The token and the saved notes in this example are for practice. Anyone who can open the page can save a note or send an order, so add a sign-in check before you put something like this online. See the [Worker guide](../../docs/language/worker.md#let-your-own-program-make-calls) for the limits.
