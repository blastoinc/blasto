# Say hello with a local Worker

[Try the live greeting](https://blasto.dev/cloudflare/). Click **Run on Cloudflare**. A server checks the time in UTC and passes just the hour to a Blasto function. The function runs as WebAssembly and picks a greeting. The server returns the greeting, time and data center code when available. JavaScript updates the page without a reload.

The [cart demo](https://blasto.dev/blasto/#examples) also uses WebAssembly. It runs in your browser. The difference is where the calculation happens. Read [the guide](https://github.com/blastoinc/blasto/blob/main/docs/CLOUDFLARE.md) to compare all three ways to use Blasto on the web.

In the [ticket example](https://github.com/blastoinc/blasto/tree/main/examples/browser), select five tickets. The browser calls `shop.seating(5)` to show **Two rows**. Click **Ask for a price** and the [Worker](https://github.com/blastoinc/blasto/blob/main/examples/browser/server/quote.blasto) checks the count and calculates $20. First generate the page from [page.blasto](https://github.com/blastoinc/blasto/blob/main/examples/browser/page.blasto) with `target/release/blasto run examples/browser/page.blasto -- false > examples/browser/public/index.html`. The ticket desk keeps the price calculation on the server. For a public calculation, the [source preview](cli.md#build-the-same-calculation-for-a-page-and-a-worker) can build both targets from one file. Build the browser helper with `--emit=browser --function seating` and the server’s `@GET` routes with `--emit=worker`. See **Call Blasto from JavaScript** in the [compiler guide](cli.md).

Try your own “Hello, Blasto!” Worker locally without a Cloudflare account.

## Build and start a Worker

Use the [Blasto 0.7.0 source](https://github.com/blastoinc/blasto) with Rust 1.88+, Cargo, rustup and a native linker. Install Node.js 22.19+ with npm to run Wrangler, Cloudflare’s development server. From the project folder, run these commands.

```sh
cargo build --release --locked
rustup target add wasm32-wasip1
target/release/blasto build examples/web.blasto --emit=worker --release -o target/hello-worker
npx --yes wrangler@4.176.0 dev --local --config target/hello-worker/wrangler.jsonc
```

Open `http://127.0.0.1:8844/`. You should see this response.

```json
{"message":"Hello, Blasto!"}
```

Press Ctrl+C to stop the server. The build creates a new folder. Choose a different output name if it already exists. Only the last command starts Wrangler. It may download tools on the first run.

## Check before building

From a current checkout, check whether your file and local tools are ready. The greeting example should list `GET /` and `GET /price`.

```sh
target/release/blasto doctor --target=cloudflare-workers examples/web.blasto
```

The check links a built-in greeting in a temporary folder, then type-checks your file for WebAssembly. It runs no application code or tests, downloads nothing and leaves no Worker folder. Plain `blasto doctor` still checks native builds. Node.js and Wrangler are only needed to start the local Worker.

- Add `--json` for agents. Require exit status zero and `ok: true`. The `blasto.doctor.v1` result includes the target and the same routes as `routes.json`. On failure, read `code`, `message` and any source location.
- If the target is missing, run `rustup target add wasm32-wasip1` and check again.
- Use at least one `@GET` route (or another [HTTP method](web.md#choose-an-http-method) in the source preview after 0.8.0) on a value-returning helper, or an `@WEBSOCKET` route that [keeps a visitor's connection open](websocket.md#let-visitors-in). Numeric inputs can be `u8`, `u16` or `u32`. In the source preview after 0.8.0 a GET route can also take [one short search term](web.md#search-by-name). A result can be one of those types or `string`. The preview after 0.8.0 also supports [typed JSON requests and responses](web.md#send-a-json-object). Keep native packages such as libcurl in the host application. Blasto cannot import packages yet. In the source preview, a route can [call a web service](http.md#use-it-in-a-cloudflare-worker) with `blasto:http`, [exchange messages over a WebSocket](websocket.md) with `blasto:websocket`, [read a D1 database](sql.md#use-it-in-a-cloudflare-worker) with `blasto:sql`, [use Workers KV](redis.md#use-it-in-a-cloudflare-worker) with `blasto:redis` or [encrypt text](crypto.md#use-it-in-a-cloudflare-worker) with `blasto:crypto` or [use R2, KV and the Cloudflare API](cloudflare.md) with `blasto:cloudflare`. It can also read files from [Bunny Storage](bunny.md#use-it-in-a-cloudflare-worker), [Dropbox](dropbox.md#use-it-in-a-cloudflare-worker) or [Google Drive](gdrive.md#use-it-in-a-cloudflare-worker), read and change rows in [MySQL](mysql.md#use-it-in-a-cloudflare-worker) through Hyperdrive, call [PostgreSQL](postgres.md) through a REST gateway, connect to [MongoDB](mongodb.md), send a message with [Kafka](kafka.md), [RabbitMQ](rabbitmq.md) or [SQS](sqs.md), keep a file in [S3](s3.md) or [R2](r2.md), or use [Supabase](supabase.md), [Firebase](firebase.md), [Auth0](auth0.md), [Clerk](clerk.md), [Datadog](datadog.md), [Sentry](sentry.md) or [PagerDuty](pagerduty.md). It can also call a [service module](services.md) such as `blasto:stripe` or a [web service module](sdks.md) such as `blasto:openweather`. A route can also call [Gmail](gmail.md), [Outlook](outlook.md), [Fastmail](fastmail.md) and the other REST modules. [Email over SMTP](smtp.md#use-it-in-a-cloudflare-worker) works too, and [IMAP](imap.md#use-it-in-a-cloudflare-worker) reads a mailbox. The [core modules](core-modules.md) help with settings, dates and text. The [AWS](aws.md#where-it-runs), [Google Cloud](gcp.md#where-it-runs) and [Azure](azure.md#where-it-runs) modules can save files, send messages and read secrets. The [DigitalOcean](digitalocean.md), [Memcached](memcached.md), [local file](core-modules.md#files-and-folders), [process](core-modules.md#other-programs) and [shared value](core-modules.md#shared-values) modules do not run in a Worker. A [Rust block](rust-interop.md#where-rust-works) can still do a calculation. The Worker build stops if that block reads files, opens sockets, starts a process or thread, or uses `std::os`. The [market example](syntax.md#import-a-local-calculation) shows how to share a local calculation in a source build. Run `target/release/blasto doctor --target=cloudflare-workers examples/market/main.blasto` to check the entry file and its imports locally.

This check covers local build requirements. Test the compiled Worker separately for request handling and Cloudflare limits.

## Use a shopping cart instead

[The cart](https://github.com/blastoinc/blasto/blob/main/examples/migration/cart.blasto) uses a function imported from PHP. Three $5 items cost $15. Run it on your computer first.

```sh
target/release/blasto run examples/migration/cart.blasto -- 5 3
```

```output
15
```

Build the same file as a Worker.

```sh
target/release/blasto build examples/migration/cart.blasto --emit=worker --release -o target/cart-worker
npx --yes wrangler@4.176.0 dev --local --config target/cart-worker/wrangler.jsonc
```

Open `http://127.0.0.1:8844/cart?price=5&quantity=3` to get `{"total":15}`. Change `quantity` to `0` for an empty cart. The total should be zero. You can also [serve the same file natively](web.md) with `target/release/blasto serve examples/migration/cart.blasto` on port 3000.

## Let your own program make calls

**Source preview.** A café page asks another website for today's drink. If you already have a Worker, a Blasto program with its own `main` can make that call and answer with a line of text. This needs a compiler built from this checkout.

```text
import { get } from "blasto:http";

function main(url: string): void {
    const drink = get(url) ?? "Water";
    console.log(`Today's drink: ${drink}`);
}
```

Save it as `menu.blasto` and build it into a new folder.

```sh
target/release/blasto build menu.blasto --emit=worker-module --release -o menu
```

Then run it from your Worker.

```js
import program from './menu/program.wasm'
import { run } from './menu/host.mjs'

export default {
  async fetch(request, env) {
    return new Response(await run(program, ['https://cafe.example/drink'], {}))
  },
}
```

If the website replies with `Mint tea`, the page shows `Today's drink: Mint tea`. If the website is down, it shows `Today's drink: Water`. No AI is involved. The [small examples](https://github.com/blastoinc/blasto/tree/main/examples/worker-calls) run on your computer and also save a note, send an order with a secret token and show live text.

`run` takes the program, a list with one text for each input of `main`, and the settings the program may use. It returns the printed text.

- **Pass only what the program needs.** Write `{ CAFE_TOKEN: env.CAFE_TOKEN }` instead of the whole `env`. For calls that take a variable name, such as `bearerEnv`, `host.mjs` adds the secret to the request and the program never sees it. A program that calls `get` from `blasto:env` does read the value.
- **Know what happens during a call.** The program waits for the reply and then goes on. A runtime that cannot pause a program starts it again for each call instead, with the same inputs and time and every reply so far. You get the same text either way, and each call is made once, unless you ask for retries. On a runtime like that, make calls first, because long calculations before a call run again.
- **Handle failures.** Use `??` or an `else` block. A call that fails without one stops the program, and `run` throws an error. Calls that already went out are not undone.
- **Stay within the limits.** One run can make up to 20 calls and return up to 4 MiB of text. Change the text limit with `run(program, inputs, env, { maxBytes: 1000 })`.
- **Check who is asking.** Your Worker decides who may start the program. Never let a visitor choose an address that the program calls.

The build works with every module that [works in a Worker](stdlib.md#where-modules-work). It does not support `@stdin`. Pass text as an ordinary input instead of `@stdin`. The folder also has `host.d.mts` with types for TypeScript.

### Run it on your own server

**Source preview.** The café runs its site on its own computer with Node.js instead of Cloudflare. The same `menu` folder works there. Read the program from the disk, then run it as before.

```js
import { readFile } from 'node:fs/promises'
import { run } from './menu/host.mjs'

const program = await WebAssembly.compile(await readFile('./menu/program.wasm'))
console.log(await run(program, ['https://cafe.example/drink'], {}))
```

A program that sends mail or opens a database needs a connection that stays open. Its folder also has `node.mjs`, which opens such connections from Node.js. Hand it over once, when your server starts.

```js
import { useConnect } from './menu/host.mjs'
import { connect } from './menu/node.mjs'

useConnect(connect)
```

This covers [MySQL](mysql.md#use-it-on-your-own-nodejs-server), [mail with SMTP](smtp.md) and IMAP, Redis, MongoDB, RabbitMQ, Kafka and Memcached. A Worker does not need these lines. Node.js checks certificates against its own list. To trust a certificate you made yourself, start Node.js with [`NODE_EXTRA_CA_CERTS`](https://nodejs.org/api/cli.html#node_extra_ca_certsfile).

### Show text while the program works

**Source preview.** A customer orders a drink that takes a while. The page can show the first line right away and the second when the drink is ready.

```text
import { get } from "blasto:http";

function main(url: string): void {
    console.log("We have your order");
    const drink = get(url) ?? "Water";
    console.log(`${drink} is ready`);
}
```

Build it as before into a folder named `live`. Use `stream` in place of `run`, without `await`.

```js
import program from './live/program.wasm'
import { stream } from './live/host.mjs'

export default {
  async fetch(request, env) {
    return new Response(stream(program, ['https://cafe.example/drink'], {}))
  },
}
```

The visitor sees `We have your order`, then a moment later `Mint tea is ready`. No AI is involved.

`stream` takes the same inputs and has the same limits as `run`. Every line keeps its line break. Text from `process.stdout.write` goes out before the next call, without waiting for the end of the line.

- **A failure comes late.** The page already has a success status when the first line goes out. If the program stops after that, the connection ends with an error. Print a clear message with `??` or an `else` block instead.
- **A visitor can leave.** The program then stops at a later line or call. One more call may still go out. An open reply closes.
- **Pass on an answer as it is written.** A program can [read a reply while it arrives](http.md#read-a-reply-while-it-arrives), such as text from an AI service, and print each part.

## What Blasto builds

The compiler uses your route declarations and checks the entire file, including `main`. For a browser page on another site, a source build after 0.8.0 can [allow a browser origin](web.md#allow-a-browser-origin) with `--cors-origin`. The Worker calls the route handler for each request. It does not run your command-line entry point.

- `program.wasm` contains the compiled handlers in a single WebAssembly module.
- `worker.mjs` accepts requests, checks inputs, calls the module and returns JSON.
- `routes.json` lists each path, response field and input limit for agents. In the [source preview](web.md#limit-a-get-input), a parameter can also include a positive `min`. If omitted, the minimum is zero.
- `wrangler.jsonc` configures local development on `127.0.0.1:8844`.

The [offline SDK](sdk.md) can build these files with `./bin/blasto`. Node.js is needed for the Wrangler commands. The [example tests](https://github.com/blastoinc/blasto/tree/main/examples/worker) cover the supported routes locally. Use trusted programs. There is no CPU limit for a handler in the adapter. The live greeting runs a single reviewed handler. Check production limits and performance for your own application.
