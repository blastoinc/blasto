# HTTP requests

**Source preview.** Your café keeps its menu on a small web server. This program asks for the menu and prints it.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Read a menu

First, make a menu and share it on your own computer. This needs [Python 3](https://www.python.org/downloads/).

```sh
mkdir cafe
echo 'Tea $3' > cafe/menu.txt
python3 -m http.server 8000 --bind 127.0.0.1 --directory cafe
```

Leave that running. Save this program as `menu.blasto` and open a second terminal.

```text
import { get } from "blasto:http";

function main(): void {
    const menu = get("http://127.0.0.1:8000/menu.txt");
    console.log(menu.trim());
}
```

It prints the menu.

```text
Tea $3
```

Build it once, then run it.

```sh
target/release/blasto build menu.blasto -o menu
./menu
```

The first build downloads Rust packages and can take a few minutes. `get` sends the request, waits for the reply and returns it as a `string`. No AI is involved.

## Plan for a closed kitchen

Stop the Python server with Ctrl+C and run `./menu` again. The program stops and tells you why.

```text
blasto:http: could not connect in main at line 4, column 18
```

To keep going, give a backup after `??`.

```text
const menu = get("http://127.0.0.1:8000/menu.txt") ?? "Ask at the counter";
```

To use the reason, add an `else` block.

```text
if (const menu = get("http://127.0.0.1:8000/menu.txt")) {
    console.log(menu);
} else (const reason) {
    console.log(reason);
}
```

A reply with a status outside 200 to 299 is a failure too. A missing page gives the reason `HTTP 404`.

## Send an order

`post` sends text to a service. Use `JSON.stringify` to turn an object into JSON.

```text
import { post } from "blasto:http";

interface Order {
    item: string;
    count: u32;
}

function main(): void {
    const order: Order = { item: "Tea", count: 2 };
    const reply = post("https://example.com/orders", JSON.stringify(order));
    console.log(reply);
}
```

Replace the address with your own service. To ignore the reply, write `post(url, body);` on its own line in a `void` function. A failure still stops the program.

To send a form, as a web page does, write the fields as a JSON object. `postForm` encodes spaces and accents for you.

```text
postForm("https://example.com/orders", '{"item":"Mint tea","count":2}');
```

## See the whole reply

`get` returns only the text of a good reply. Use `getFull` when you also want the status or a header.

```text
import { getFull } from "blasto:http";
import { get } from "blasto:json";

function main(): void {
    const reply = getFull("http://127.0.0.1:8000/cake.txt");
    console.log(get(reply, "/status"));
}
```

There is no cake on the menu, so it prints `404`. The reply is JSON text with five parts.

```json
{"status":404,"headers":{"content-type":"text/html"},"body":"...","bodyBase64":"","url":"http://127.0.0.1:8000/cake.txt"}
```

A status such as `404` is an answer here, not a failure. The call fails only when no reply arrives. Header names are in small letters. If the body is not text, `body` is empty and `bodyBase64` holds the bytes as base64.

## Send a photo

A photo is not text. Base64 writes its bytes as letters and digits, so a `string` can hold them. This copies a photo from one address to another.

```text
import { getBytes, postBytes } from "blasto:http";

function main(): void {
    const photo = getBytes("https://example.com/tea.png");
    postBytes("https://example.com/photos", photo, { headers: { "Content-Type": "image/png" } });
}
```

Some services want a photo inside a form. List the parts as JSON. Each one has a `name` and either a `value` with text or a `base64` with bytes. A file can also have a `filename` and a `contentType`.

```text
const parts = `[{"name":"note","value":"Two cups"},{"name":"photo","filename":"tea.png","contentType":"image/png","base64":"${photo}"}]`;
postMultipart("https://example.com/photos", parts);
```

## Try again

A busy service may answer a moment later. `maxRetries` says how many more times to try.

```text
const menu = get("https://example.com/menu", { maxRetries: 3 });
```

Blasto tries again after `HTTP 429`, any status from 500 to 599, or a broken connection. It waits half a second, then one second, then two. If the service sends a `Retry-After` header, Blasto waits that long instead.

**Take care with orders.** A reply can get lost after the order was saved, and a second try could save it twice. Give the order its own key. A service that supports `Idempotency-Key` then knows it is the same order.

```text
postJson("https://example.com/orders", order, { maxRetries: 3, idempotencyKey: "order-1042" });
```

## Read a reply while it arrives

An AI service writes an answer over several seconds. With `postStream` your program can show each part right away.

```text
import { postStream, nextEvent } from "blasto:http";
import { get } from "blasto:json";

function main(url: string, question: string): void {
    const request = `{"stream":true,"question":${JSON.stringify(question)}}`;
    const reply = postStream(url, request);
    let message = nextEvent(reply);
    while (message !== "") {
        const words = get(message, "/text") ?? "";
        process.stdout.write(words);
        message = nextEvent(reply);
    }
    console.log("");
}
```

The [small example](https://github.com/blastoinc/blasto/tree/main/examples/streaming) runs this with a pretend service on your computer. `Tea takes about three minutes.` appears a few words at a time, because `process.stdout.write` prints text without a line break. If your program also needs to write while the reply arrives, use a [WebSocket](websocket.md).

`postStream` sends the request and returns once the service starts to answer. `nextEvent` waits for the next message. When the answer is complete, it returns an empty string.

**When AI is involved.** Blasto only passes the text along. The service you call decides whether a model writes it, and it may charge you. Each service picks its own address, request and place for the words. OpenAI chat, for example, puts them at `/choices/0/delta/content` and sends `[DONE]` as its last message. That message is not JSON, so the `?? ""` above skips it.

Use `next` in place of `nextEvent` for plain text. It returns all the text that has arrived since the last call, so where one part stops and the next begins can differ each time. Call `close(reply)` to stop early.

## Use a key

Many services ask for a key. Keep it in an environment variable and give Blasto the name of that variable.

```text
const orders = get("https://example.com/orders", { bearerEnv: "CAFE_TOKEN" });
```

Set `CAFE_TOKEN` on the computer that runs the program. The program sends its value as `Authorization: Bearer ...`. For a service with its own header, use `headersEnv`.

```text
const orders = get("https://example.com/orders", {
    headersEnv: { "X-Api-Key": "CAFE_KEY" },
});
```

Some services want the key as a field in the body. Name the field and the variable in `bodyEnv`.

```text
const reply = postJson("https://example.com/check-in", '{"table":4}', {
    bodyEnv: { license_key: "CAFE_KEY" },
});
```

The service receives `{"license_key":"...","table":4}` with the value of `CAFE_KEY` in it. Your program never holds the key. This works with a JSON object and with `postForm`. A request like this cannot follow redirects, so the key goes only to the address you wrote. This is a source preview.

- The variable name must be in quotes. Use capital letters, digits and `_`.
- The compiler rejects headers such as `Authorization`, `Cookie` and `X-Api-Key` in plain `headers`.
- A request with a key needs an `https://` address. Your own computer is the one exception, for local tests.
- Never write a key in the address or the body yourself. The compiler cannot spot it there.
- If the variable is missing, the call fails with `missing environment variable CAFE_TOKEN`. It sends nothing.
- `blasto run` and `blasto serve` remove some well-known keys before they start your program. These include `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GH_TOKEN` and `GITHUB_TOKEN`. Pick your own name, such as `CAFE_TOKEN`, or build the program and start it yourself.

## Use it in a web server

A `@GET` route can call a service and return the answer.

```text
import { get } from "blasto:http";

@GET("/menu")
function menu(): string {
    return get("https://example.com/menu", { bearerEnv: "CAFE_TOKEN" }) ?? "closed";
}

function main(): void {
    console.log(menu());
}
```

A call without a backup answers `500` when it fails. The reason stays out of the reply.

Each call holds one server thread while it waits. Start the server with `--threads 4` to help other visitors in the meantime. A call in a server stops after 4 seconds.

Your route is public. Anyone who opens `/menu` makes the server use your key. Return only what every visitor may see.

## Use it in a Cloudflare Worker

Build the same file as a Worker.

```sh
target/release/blasto build menu.blasto --emit=worker --release -o menu-worker
```

The Worker sends requests with Cloudflare's own `fetch`. Keys come from [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/). For a local test, put `CAFE_TOKEN=...` in a file named `.dev.vars` in the `menu-worker` folder. Keep that file out of Git. For a live Worker, run `npx wrangler secret put CAFE_TOKEN` in that folder. This changes the live Worker right away.

The key never enters the compiled Blasto program. The Worker adds it as the request leaves.

A Blasto program in a Worker cannot pause. For each call, the Worker makes the request and starts your function again with the reply. Earlier replies are saved, so each request goes out once. One visit can make up to 20 calls. Long calculations before a call run again, so make calls first.

### Ask another Worker of yours

Your café has two Workers. One shows the menu and the other runs the kitchen. A [service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) lets the first ask the second directly, without a trip over the public internet.

Add it to the `wrangler.jsonc` of the menu Worker.

```json
"services": [{ "binding": "KITCHEN", "service": "cafe-kitchen" }]
```

Then name it in the call.

```text
const drink = get("https://kitchen.example.com/today", { serviceBinding: "KITCHEN" }) ?? "Water";
```

The kitchen Worker sees the whole address, so it can still tell `/today` from `/orders`. If the binding is missing, the call fails and nothing goes to the public address. A program that [runs in a Worker you already have](worker.md#let-your-own-program-make-calls) needs `{ KITCHEN: env.KITCHEN }` in `env`. On your computer, the call fails with `serviceBinding works only in a Cloudflare Worker`.

If you allow redirects, a redirect to another site leaves the binding and uses the public internet.

## Function reference

| Function | Request |
| --- | --- |
| `get(url)` | GET |
| `post(url, body)` | POST |
| `put(url, body)` | PUT |
| `patch(url, body)` | PATCH |
| `del(url)` | DELETE. JavaScript reserves the word `delete`. |
| `request("HEAD", url, "")` | The method you name in quotes. Choose GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS. |
| `postJson(url, json)` | POST. It checks that the body and the reply are JSON. |
| `requestJson("PUT", url, json)` | The same with another method. Leave `json` empty for GET. |
| `postForm(url, fields)` | POST. `fields` is a JSON object of text, numbers, `true` or `false`. |
| `postMultipart(url, parts)` | POST. `parts` is a JSON list with a text or a file in each item. |
| `postBytes(url, bodyBase64)` | POST with bytes. |

These return the body of the reply as a `string`. A status outside 200 to 299 is a failure.

| Function | Result |
| --- | --- |
| `getBytes(url)` | The body as base64. A status outside 200 to 299 is a failure. |
| `getFull(url)` | The whole reply as JSON, whatever the status is. |
| `postFull(url, body)` | The same after a POST. |
| `requestFull("PUT", url, body)` | The same with the method you name. |
| `requestBytes("PUT", url, bodyBase64)` | Sends bytes. The whole reply comes back with its body always in `bodyBase64`. |

These read a reply while it arrives.

| Function | Result |
| --- | --- |
| `getStream(url)` | A value that stands for the open reply. |
| `postStream(url, body)` | The same after a POST. |
| `requestStream("PUT", url, body)` | The same with the method you name. |
| `next(reply)` | The text that has arrived since the last call. It waits if there is none. Empty text means the reply has ended. |
| `nextEvent(reply)` | The `data` of the next [server-sent event](https://html.spec.whatwg.org/multipage/server-sent-events.html). Empty text means the reply has ended. |
| `close(reply)` | `OK`. It stops the reply early. |

Every input is a `string`. Each function accepts options in braces at the end, except `next`, `nextEvent` and `close`.

| Option | Example | Use |
| --- | --- | --- |
| `headers` | `{ Accept: "text/plain" }` | Plain headers. Put a name with a dash in quotes. |
| `bearerEnv` | `"CAFE_TOKEN"` | The variable that holds a bearer token. |
| `headersEnv` | `{ "X-Api-Key": "CAFE_KEY" }` | Headers with values from variables. |
| `bodyEnv` | `{ license_key: "CAFE_KEY" }` | Fields to add to a JSON object or a form, with values from variables. Source preview. |
| `serviceBinding` | `"KITCHEN"` | Another Worker of yours that answers the call. Workers only. |
| `maxRetries` | `3` | How many more times to try, from 0 to 10. The default is 0. |
| `retryDelayMs` | `500` | The first wait in milliseconds. It doubles each time, up to 30 seconds. |
| `idempotencyKey` | `"order-1042"` | Text for the `Idempotency-Key` header. Every try sends the same text. |
| `followRedirects` | `true` | Go to the new address when a page has moved, up to 10 times. |
| `maxRedirects` | `3` | Another limit for redirects, from 0 to 20. It also turns them on. |
| `timeoutMs` | `5000` | The time limit in milliseconds, up to 300000. It covers every try and wait. |
| `maxBytes` | `50000` | The most bytes a reply may have. A longer reply is a failure, and the rest is not downloaded. Source preview. |

## Limits

- Start the address with `https://` or `http://`. Encode spaces and accents first. Leave out user names and passwords.
- Do not let a visitor choose the address. They could reach private services on your network. Blasto does not block those addresses.
- Requests and replies can hold up to 1 MiB of UTF-8 text. The functions with `Full`, `Bytes` or `Multipart` in their name can send up to 16 MiB. Those with `Full` in their name, `getBytes` and `requestBytes` can also receive that much. In a Worker the larger limit is 4 MiB. `maxBytes` can only make a limit smaller. You cannot use it with an open reply.
- Joining text with `+` or a template stops at 1 MiB, and so does `blasto:json`. Pass a larger file straight from one call to the next.
- A call stops after 30 seconds in a program or Worker unless you set `timeoutMs`. In a server it always stops after 4 seconds.
- An open reply has its own limits. `timeoutMs` covers the wait for the start and then each wait for more text, so a long answer can take longer in total. In a server the whole reply still has 4 seconds. `maxRetries` only repeats the start.
- A program can keep 8 replies open at a time, each up to 16 MiB, or 4 MiB in a Worker. A message can hold up to 1 MiB. A Worker can read up to 10,000 parts in one visit, and these do not count as calls. Open replies close when the program ends.
- After a failure or `close`, reading on returns empty text. `nextEvent` skips messages without text and one that was cut off at the end.
- Without `followRedirects`, a page that has moved fails with a reason such as `HTTP 301`. With it, your keys stay on the first site. Blasto drops them as soon as a redirect leads to another site, and it never goes from `https://` to `http://`. Plain `headers` still travel along, and so does the body of a 307 or 308 redirect.
- After a 301, 302 or 303 redirect, a POST continues as a GET without a body, as in a browser.
- A request with a body is sent as `application/json`. `postBytes` and `requestBytes` use `application/octet-stream`. Set `"Content-Type"` in `headers` to change that.
- Blasto tries again only if you set `maxRetries`. A call that timed out may still have reached the service. Check before you send an order twice.
- If the next wait would pass the time limit, the call ends at once with the last reply.

| Reason | What to check |
| --- | --- |
| `HTTP 401` or `HTTP 403` | The key and what it may do. |
| `HTTP 404` | The address. |
| `the body already has a field named NAME` | `bodyEnv` adds that field. Leave it out of the body. |
| `write the body as a JSON object to add a secret` | `bodyEnv` needs a body such as `{"table":4}` or a form. |
| `a request with a secret in its body cannot follow redirects` | Remove `followRedirects` and `maxRedirects`, or send the key in a header. |
| `could not connect` | The service is running and the site name is right. |
| `request timed out` | The service is slow. Try later. |
| `request failed` | The connection broke. A Worker also uses this when it cannot connect. |
| `missing environment variable NAME` | The variable is set where the program runs. |
| `missing service binding NAME` | `wrangler.jsonc` lists the binding. A Worker that runs your own program must also pass it in `env`. |
| `the reply exceeds 1 MiB` | Ask the service for less at a time, or use `getBytes`. |
| `the reply exceeds 50000 bytes` | The reply is longer than your `maxBytes`. |
| `the reply is not UTF-8 text` | The address returns text. For a file, use `getBytes`. |
| `8 replies are open. Read one to its end or close it first` | Close the replies you no longer need. |
| `use the value that getStream, postStream or requestStream returned` | The value you pass to `next`, `nextEvent` or `close`. Inside `parallelMap`, read a reply in the same step that opened it. |
| `could not read the reply` | The service stopped before the end. |
| `the reply is not JSON` | The address belongs to an API and not to a web page. |
| `too many redirects` | The address leads back to itself, or `maxRedirects` is too low. |
| `a redirect leads to an address that is not safe to open` | The new address leaves `https://` or holds a password. |

Browser, CGI, assembly and non-desktop `--target` builds do not support these calls. See [where modules work](stdlib.md#where-modules-work).
