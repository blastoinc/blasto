# Keep a connection open

**Source preview.** You order tea and want to know when it is ready. With an ordinary web request, your program would have to ask again and again. A WebSocket stays open instead. Your program sends the order, and the kitchen writes back when something changes. Chats, live prices and games work this way.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Follow an order

`connect` opens the connection and returns a value that stands for it. Give that value to the other functions. `send` sends text, and `next` waits for the next message.

```text
import { connect, send, next } from "blasto:websocket";

function main(url: string, drink: string): void {
    const kitchen = connect(url);
    console.log(send(kitchen, drink));
    let message = next(kitchen);
    while (message !== "") {
        console.log(message);
        message = next(kitchen);
    }
}
```

The [small example](https://github.com/blastoinc/blasto/tree/main/examples/websocket) runs this with a pretend kitchen on your computer. `OK` means that the order went out.

```text
OK
Tea is on the stove
Tea is ready
```

**Empty text means that the connection has closed.** No AI is involved.

## Use a secret key

Put the key in an environment variable and name it in the options. Blasto adds it to the start of the connection and never prints it.

```text
const kitchen = connect("wss://cafe.example/orders", { bearerEnv: "CAFE_TOKEN" });
```

An address starts with `wss://`, which is encrypted. `ws://` is not encrypted, so it cannot carry a secret, except to your own computer.

Some services want the key in the address. `queryEnv: { key: "CAFE_KEY" }` adds `?key=` and the value.

## Plan for problems

A call by itself stops the program when it fails. Add a backup after `??` or read the reason in an `else` block.

```text
if (const message = next(kitchen)) {
    console.log(message);
} else (const reason) {
    console.log(reason);
}
```

| Reason | What happened |
| --- | --- |
| `HTTP 401` | The service refused the connection. The number says why. |
| `the server did not open a WebSocket` | The address leads to an ordinary page. |
| `no message came in time` | Nothing arrived yet. The connection is still open, so you can call `next` again. |
| `the connection broke off` | The connection ended without a goodbye. Messages may be missing. Call `connect` again, or set `reconnect`. |
| `this connection is closed` | You sent something after the end. |
| `this message is a file, not text. Read it with nextFull` | The next message holds bytes. It is still waiting for you. |
| `the network is off in tests` | `blasto test` never opens a connection. |

Blasto waits 30 seconds for the connection and for each message. `timeoutMs` changes that.

## Come back after a break

The kitchen restarts its computer, and your connection is gone. Set `reconnect` for a program that runs all day. It then connects again by itself while `next` waits. `startWith` is a text that goes out first on every new connection. Use it to say again what you want to hear about.

```text
const kitchen = connect("wss://cafe.example/orders", {
    reconnect: true,
    startWith: "follow table 3"
});
```

- Messages sent during the break are lost. `nextFull` returns `{"type":"reconnected"}` after a break, so you can ask for what you missed. `next` goes on without a word.
- If the service stays away, `next` stops with the reason, such as `HTTP 503`. Call it again to keep trying. Each try waits a little longer, up to 10 seconds.
- `send` also connects again first when the connection is gone.
- A normal goodbye still ends the connection. The codes 1001, 1012 and 1013 say that a server goes away for a moment, so they count as a break.
- In a Worker, each new connection counts as one of the 20 outside calls.

## Send and receive files

`sendBytes` sends a file written as [base64 text](stdlib.md#send-a-file). `nextFull` returns the next message of any kind as JSON.

```json
{"type":"text","text":"Tea is ready"}
{"type":"bytes","base64":"iVAA//4K"}
{"type":"close","code":1000,"reason":"closed for today"}
```

The last form is the goodbye of the other side, with its code and reason. `next` skips a message with empty text, while `nextFull` returns it.

## Make messages smaller

A kitchen that sends the whole menu again and again repeats a lot of words. `compress: true` squeezes longer messages on the way, much like a zip file. Your program still reads and writes ordinary text.

```text
const kitchen = connect("wss://cafe.example/orders", { compress: true });
```

This works if the service can do it too. Otherwise messages travel as they are. Leave it off when one connection carries both a secret and text from strangers, because the size of a message can give a secret away.

## Let visitors in

Now you run the cafe, and guests connect to you. Put `@WEBSOCKET` and a path above a function. Blasto calls it once for each visitor. The first input stands for that visitor's open connection, so `next` and `send` work as before.

```text
import { next, send } from "blasto:websocket";

/// Tell each visitor how their drink is coming along.
@WEBSOCKET("/orders")
function orders(visitor: string): void {
    const drink = next(visitor);
    if (drink !== "") {
        send(visitor, `${drink} is on the stove`);
        send(visitor, `${drink} is ready`);
    }
}
```

Start it with `target/release/blasto serve examples/websocket/cafe.blasto --port 3000`. A page or program can then connect to `ws://127.0.0.1:3000/orders`. The [small example](https://github.com/blastoinc/blasto/tree/main/examples/websocket) orders a tea this way.

- **The path is public.** Anyone who can reach it can connect. Blasto does not check who they are. Add the path to [`--expect-get`](web.md#check-what-is-public) like any other.
- `next` waits as long as the visitor stays. Empty text means that they left. A `while` loop can serve them all day.
- When the function ends, the connection closes. If it fails, the visitor gets the code 1011 and other visitors notice nothing.
- A page on another website cannot connect, because it could use a guest's browser to get in. Programs that are not browsers do not say where they come from, so they can.
- Each visitor has a separate run of the function. To pass something from one visitor to another, use a service such as [Redis](redis.md).

The address can carry numbers, checked as in [`@GET`](web.md#limit-a-get-input). A visitor to `/table?seat=2` gets seat 2, and seat 9 is refused. The second text is optional. It names the protocol for visitors who ask for one.

```text
@WEBSOCKET("/table", "tea.v1", seat >= 1 && seat <= 4)
function table(visitor: string, seat: u8): void {
    send(visitor, `Welcome to seat ${seat}`);
}
```

Before the connection opens, a visitor can be turned away with one of these replies.

| Reply | What it means |
| --- | --- |
| `400` | A number is missing or out of range. |
| `403` | The page belongs to another website. |
| `426` | This was an ordinary request, not a WebSocket. |
| `503` | 64 visitors are connected already. Only a native server says this. |

Behind a proxy such as Nginx, pass on the `Host`, `Upgrade` and `Connection` headers. Without the right `Host`, pages of your own site get `403`.

## Close a connection

`close(kitchen)` says goodbye. `closeWith(kitchen, 4000, "All done")` adds your own code and reason. Use the code 1000 or one from 3000 to 4999. The end of the program or of a web request closes everything that is still open.

## Where it works

| Build | What happens |
| --- | --- |
| Native program or server | Rust opens the connection. The build needs Cargo and downloads `reqwest`, `tokio-tungstenite` and `flate2`. |
| [Cloudflare Worker](worker.md) | The Worker opens the connection with Cloudflare's own `fetch`. |
| Browser or plain WASI program | Not supported. |

An `@GET` route has to answer within 4 seconds, so there the limit covers the whole connection. An `@WEBSOCKET` function has no such limit, but each call to another kind of service still has 4 seconds in a native server. In a Worker, opening a connection counts as one of the 20 outside calls. Messages do not.

`@WEBSOCKET` works with `blasto serve`, `--emit=server` and `--emit=worker`. A CGI program cannot use it.

## Limits

- One message can hold up to 16 MiB. In a Worker, it can hold up to 4 MiB, and one connection can bring in up to 16 MiB in total.
- A program can keep 8 connections open at a time.
- A native program reads a little ahead and then lets the service wait. A Worker cannot make a service wait. If more than 8 MiB is waiting to be read, the connection ends.
- `connect` does not follow a redirect.
- A native server gives each of its 64 visitors a thread. It asks a silent visitor for a sign of life every 20 seconds and lets go after a minute without an answer. A visitor has 30 seconds to take a message.
- In a Worker, one visit can make up to 1,000 outside calls, and Cloudflare's own limits still apply. An older runtime that cannot pause a program allows 20 outside calls, 10,000 messages and 16 MiB for each visit.
- One visit can use 1,000,000 loop steps in total by default. [Lower the limit](cli.md#lower-the-loop-limit) with `--loop-limit` when building or serving.
- Messages to and from visitors are not compressed.

## Function reference

Each function returns text, or fails with a reason.

| Function | What it does |
| --- | --- |
| `connect(url)` | Opens a connection and returns the value for it. |
| `send(socket, text)` | Sends text and returns `OK`. |
| `sendBytes(socket, base64)` | Sends a file and returns `OK`. |
| `next(socket)` | Waits for the next text. Empty text means closed. |
| `nextFull(socket)` | Waits for the next message of any kind and returns JSON. |
| `close(socket)` | Closes the connection and returns `OK`. |
| `closeWith(socket, code, reason)` | Closes the connection with your own code and reason. |

`connect` takes these options.

| Option | What it sets |
| --- | --- |
| `bearerEnv` | The environment variable with a bearer token. |
| `basicEnv` | The environment variable with a user name and password, written as `name:password`. |
| `headers` | Plain headers for the start of the connection. |
| `headersEnv` | Headers whose values come from environment variables. |
| `queryEnv` | Parts of the address after `?` whose values come from environment variables. |
| `protocol` | The message format both sides agree on, such as `"graphql-transport-ws"`. Separate several names with commas. |
| `maxRetries` | How many more times to try to connect, from 0 to 10. The default is 0. |
| `reconnect` | `true` connects again after a break. The default is `false`. |
| `compress` | `true` makes longer messages smaller on the way. The default is `false`. |
| `startWith` | A text to send each time the connection opens. |
| `timeoutMs` | How long to wait for the connection and for each message, up to 300000 milliseconds. |
