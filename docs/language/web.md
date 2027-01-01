# Local HTTP routes

Serve a greeting from your computer. Save this as `greeting.blasto` in the [Blasto checkout](https://github.com/blastoinc/blasto).

```blasto
/// Return the greeting for the home page.
@GET("/", "message")
function hello(): string {
    return "Hello, Blasto!";
}

function main(): void {
    console.log(hello());
}
```

```output
Hello, Blasto!
```

Running the program calls `main` and prints the greeting. Serving it calls `hello` whenever a browser requests `/`. The word `message` names the field in the JSON response.

## Check what is public

Anyone who can reach a Blasto HTTP route can call it. A menu price is public. A guest’s receipt belongs behind a sign-in and an ownership check in the host app. A receipt number alone cannot tell you who is asking. Keep private data out of URLs, source files and public replies.

**Source preview after 0.5.0.** The menu app below should expose exactly one path. Check it without running the app, then build it with the same check.

```sh
target/release/blasto check examples/menu.blasto --expect-get /menu --json
target/release/blasto build examples/menu.blasto --emit=worker --expect-get /menu -o target/menu-worker
```

The check prints `{"ok":true}`. If a change adds a second route, Blasto stops and points to its annotation. A missing path also fails. Review the change before updating the list. For two routes, repeat the option, as in `--expect-get / --expect-get /price`. Order does not matter. Duplicate method and path pairs and wildcards are errors.

Use the same check with `serve`, `doctor --target=cloudflare-workers` or a server, CGI or Worker build. Use it separately from `check --suggest`. It compares the public methods and paths. It cannot spot a change to what an existing route returns. Omitting the option keeps all declared routes available. The generated OpenAPI description marks the API as public with `security: []` on each operation.

Handlers read inputs, calculate and return JSON. They have no shell, login or cookie API. In the source preview, a handler can [call a web service](http.md#use-it-in-a-web-server) with `blasto:http`, [exchange messages over a WebSocket](websocket.md), [let visitors in over one](websocket.md#let-visitors-in) or read a [SQL](sql.md), [PostgreSQL](postgres.md), [MySQL](mysql.md) or [MongoDB](mongodb.md) database. It can also use a [Redis](redis.md) or [Memcached](memcached.md) cache, send a message with [Kafka](kafka.md), [RabbitMQ](rabbitmq.md) or [SQS](sqs.md), [encrypt text](crypto.md) with `blasto:crypto`, call [AWS](aws.md), [Google Cloud](gcp.md), [Azure](azure.md), [DigitalOcean](digitalocean.md) or [Cloudflare](cloudflare.md), keep a file in [S3](s3.md) or [R2](r2.md), look up a user with [Supabase](supabase.md), [Firebase](firebase.md), [Auth0](auth0.md) or [Clerk](clerk.md), report a problem with [Datadog](datadog.md), [Sentry](sentry.md) or [PagerDuty](pagerduty.md), or read files from [Bunny Storage](bunny.md), [Dropbox](dropbox.md) or [Google Drive](gdrive.md). It can also call a [web service module](sdks.md) such as OpenWeather. It can also read [Gmail](gmail.md), [Outlook](outlook.md) or [Fastmail](fastmail.md), or call the other REST modules. The [core modules](core-modules.md) read local files, settings and the clock, [start another program](core-modules.md#other-programs) without a shell and [share values](core-modules.md#shared-values) between visits. They also read [CSV](core-modules.md#spreadsheets), [YAML](core-modules.md#settings-in-yaml) and [TOML](core-modules.md#settings-in-toml). A separate host must enforce access rules and protect sessions. For HTML, insert values as text with [HTML templates](syntax.md#html-templates). Ordinary strings can contain markup.

In this preview, JSON replies from Blasto’s HTTP, CGI and Worker adapters ask browsers to block scripts and framing and omit referrers. They also disable caching and content sniffing. These headers cover application replies, including errors. Check the final headers at your host too. A page that displays the JSON needs its own protections.

## Start the server

Use Blasto 0.7.0 with Rust 1.88+, Cargo and a native linker. The first server build downloads any missing HTTP libraries. From the repository root, run these commands.

```sh
cargo build --release --locked
target/release/blasto run greeting.blasto
target/release/blasto serve greeting.blasto --port 3000
```

With the [offline Linux x64 SDK](sdk.md), skip the Cargo step and use `./bin/blasto` in place of `target/release/blasto`.

Wait for `Listening on http://127.0.0.1:3000`. Open that address in your browser or run this command in another terminal.

```sh
curl -sS http://127.0.0.1:3000/
```

```json
{"message":"Hello, Blasto!"}
```

Stop the server with Ctrl+C.

## Find a menu item

The [menu](https://github.com/blastoinc/blasto/blob/main/examples/menu.blasto) has tea and soup. Ask for a third item and the app says `No item here.` The next person can still look up the soup.

```blasto
/// Look up a menu item by position, starting at zero.
@GET("/menu", "item")
function menu(position: u32): string {
    const names = ["Tea", "Soup"];
    if (const name = names[position]) { return name; } else { return "No item here."; }
}

test(menu(0) === "Tea");
test(menu(1) === "Soup");
test(menu(2) === "No item here.");

function main(): void {
    console.log(menu(1));
    console.log(menu(2));
}
```

```output
Soup
No item here.
```

The first position is `0`. The `if (const …)` line looks up one item. If it exists, `name` holds that item. Otherwise the `else` block gives the reply.

From a fresh checkout, start the server.

```sh
cargo build --release --locked
target/release/blasto serve examples/menu.blasto --port 3000
```

In a second terminal, try these requests.

```sh
curl -sS 'http://127.0.0.1:3000/menu?position=1'
curl -sS 'http://127.0.0.1:3000/menu?position=2'
```

The first returns `{"item":"Soup"}`. The second returns `{"item":"No item here."}`. Both positions are valid numbers. A negative position such as `-1` cannot fit in `u32`, so the server returns HTTP 400 before calling `menu`. Press Ctrl+C in the first terminal to stop the server.

## Choose an HTTP method

**Source preview after 0.8.0.** Use `@GET`, `@POST`, `@PUT`, `@PATCH`, `@DELETE`, `@HEAD` or `@OPTIONS` on a native server, in CGI or in a Worker. Declare each method explicitly in uppercase. A WebSocket needs its own path and uses GET for the opening request.

Save this as `cart.blasto`. The example calculates the new size without saving a cart.

```blasto
@GET("/cart")
function cartSize(): u8 { return 1; }

@POST("/cart", "size", n >= 1 && n <= 4)
function addItem(n: u8): u8 { return n + 1; }

function main(): void { console.log(addItem(cartSize())); }
```

```output
2
```

```sh
target/release/blasto check cart.blasto --expect-get /cart --expect-route POST /cart
target/release/blasto serve cart.blasto --expect-get /cart --expect-route POST /cart
```

In another terminal, run `curl -X POST 'http://127.0.0.1:3000/cart?n=3'` to get `{"size":4}`. The same path with GET and no query returns `{"result":1}`. The check needs both routes. Listing only `--expect-get /cart` fails as soon as the POST route appears. Use `--expect-route GET /cart` in place of `--expect-get /cart` if you prefer. The browser flag `--public-get` still requires a GET handler.

All methods use the same numeric query rules. GET also accepts [checkbox choices](#send-a-checkbox-choice) and [a short search term](#search-by-name) in the source preview. Only a route with a [typed JSON body](#send-a-json-object) accepts a request body. HEAD runs its own calculation and sends no body, even on errors. A successful OPTIONS response includes an `Allow` header listing the declared methods for that path. Blasto keeps [cross-origin response sharing](#allow-a-browser-origin) off by default. It does not authenticate callers. Keep private operations behind access checks in the host app.

## Share a versioned API with TypeScript

**Source preview after 0.8.0.** Keep an existing route at `/v1/menu` and add a new response at `/v2/menu`. The [client generator](../../tools/http-client/README.md) reads the compiler's OpenAPI document and generates one typed Fetch client for the selected version. The [React menu](../../examples/react-quote/README.md#find-a-drink) uses `checkQueryText` to check a drink search before sending it to `/v2/drinks`. It can tell you to remove a tab or to shorten the search. Use `queryByteLimit` to read just the maximum. Check for stale types in CI and keep testing the server rules independently.

In the [snack bag](../../tools/http-client/README.md#check-how-many-snacks-fit), `listLimit('store', 'body', 'snacks')` gives the number of snacks that fit. Use `integerLimits('store', 'body', 'snacks', '*', 'count')` for the allowed count on each snack. Both helpers read the generated description locally.

The [React menu](../../examples/react-quote/README.md#when-a-quote-is-too-large) sets `maxResponseBytes` to 1024 when it calls `createClient`. The [optional limit](../../tools/http-client/README.md#limit-the-reply-size) counts the whole JSON reply after decompression. The client rejects damaged UTF-8 even when you omit the limit.

For HTTP 429 and 503, the [generated client](../../tools/http-client/README.md#tell-someone-when-to-try-again) reads whole seconds from a visible `Retry-After` header. If the server sends a time instead, the client measures the wait from the reply's `Date` header. Expose both headers across origins for this to work. Check `HttpError.retryAfterSeconds` for `undefined` before showing a wait. The client leaves retries to the caller.

## Send a JSON object

**Source preview after 0.8.0.** Give a POST, PUT or PATCH handler one final interface parameter. The server reads it from the request body. Earlier parameters come from the query string. Save this as `orders.blasto`.

```blasto
interface Order { count: u8; note?: string; }
interface Receipt { name: string; total: u32; }

@POST("/orders", "receipt", price >= 1 && price <= 100)
function buy(price: u32, order: Order): Receipt {
    return { name: order.note ?? "Guest", total: price * u32(order.count) };
}

function main(): void {
    const order: Order = { count: 2 };
    const receipt: Receipt = buy(5, order);
    console.log(receipt.total);
}
```

```output
10
```

Run `target/release/blasto serve orders.blasto --expect-route POST /orders`. From another terminal, send a JSON object.

```sh
curl -H 'Content-Type: application/json' -d '{"count":2}' 'http://127.0.0.1:3000/orders?price=5'
```

The reply is `{"receipt":{"name":"Guest","total":10}}`. With `"note":"Pat"` in the order, the name becomes `Pat`. An HTTP handler that sends a response body can return an interface. As with a numeric result, the annotation names the response field. The default is `result`.

- Use a plain interface with fields of type `string`, `boolean`, `u8`, `u16`, `u32`, `i8`, `i16`, `i32` or lists of up to 1,024 of those values. The usual rules for [omitted](syntax.md#leave-a-field-out) and [nullable](syntax.md#keep-a-key-with-a-null-value) fields apply. A field can also hold another plain interface or a list of such records. A basket can hold a list of items, each with a name and price.
- Count up to four levels of records including the outer object. Each request or reply can have up to 128 fields after expanding the interfaces. Using the same interface twice counts its fields twice. A list counts its item shape once. Leave out recursive records, type parameters and wider numbers. The [TypeScript client test](../../tools/http-client/README.md#test-the-generator) shares a nested record with browser Wasm and a server.
- Send at most 1 MiB of UTF-8 JSON. Use `Content-Type: application/json` with optional `charset=utf-8`. Omit `Content-Encoding`. In CGI the web server supplies the byte count in `CONTENT_LENGTH`.
- The same checks run on native servers, CGI and Workers. Invalid JSON, duplicate or unknown keys, missing required fields and wrong types return `400` before the helper runs. The reply omits the input. For the request and response schemas, run `target/release/blasto doc orders.blasto --openapi`.
- The example takes a public price to demonstrate a query parameter. Look up the price on the server in a real checkout. Authenticate the caller and verify access before processing private orders.

## Allow a browser origin

**Source preview after 0.8.0.** A browser page running at `http://localhost:5173` might need to call a Blasto server at `http://127.0.0.1:3000`. These addresses have different origins. Use `--cors-origin` to let that page read responses from the public HTTP routes in [orders.blasto](#send-a-json-object).

```sh
target/release/blasto serve orders.blasto --expect-route POST /orders --cors-origin http://localhost:5173
```

Before sending JSON, the browser asks whether it may use POST and set the content type. Try its preflight request from another terminal.

```sh
curl -i -X OPTIONS 'http://127.0.0.1:3000/orders?price=5' \
  -H 'Origin: http://localhost:5173' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type'
```

The server replies with `204` and no body. It allows that origin, POST and the `Content-Type` header. A preflight skips the handler, even when you declare `@OPTIONS` on that path. An ordinary OPTIONS request still uses your route.

Repeat the flag to allow another page. The compiler saves the list in server, CGI and Worker builds. Rebuild to change it.

```sh
target/release/blasto build orders.blasto --emit=worker --expect-route POST /orders \
  --cors-origin https://app.example.org --cors-origin https://preview.example.org -o target/orders-worker
```

- Use exact HTTPS origins with lowercase ASCII domain names or dotted IPv4 addresses. For local development, `localhost`, `127.0.0.1` and `[::1]` also accept HTTP. Include a port only when it differs from the default. Leave out any trailing slash, path, query, fragment or credentials. Wildcards and `null` are errors.
- By default the adapters send no CORS sharing headers. With a list, a supported request from a listed origin gets `Access-Control-Allow-Origin` even on input errors. Responses vary by origin. OPTIONS also varies by the requested method and headers. A preflight can request `Content-Type` only for a typed JSON body. Other requested headers, credentials and private network access are outside this preview.
- CORS controls which browser pages can read a reply. It cannot stop callers from sending ordinary requests. Protect sensitive operations in your host app. Blasto never adds `Access-Control-Allow-Credentials` and omits sharing headers when the request carries a cookie or authorization header.
- The flag applies to HTTP routes only. WebSocket origin checks stay in place. Classic CGI forms and live hotfix trials cannot use the flag.

## Send a checkbox choice

**Source preview after 0.8.0.** The [soup example](../../examples/soup.blasto) offers bean soup when a guest checks **Vegetarian** and chicken soup when they leave it unchecked.

From the repository root, use a current source build.

```sh
target/release/blasto test examples/soup.blasto
target/release/blasto serve examples/soup.blasto --expect-get /v2/soup
```

In another terminal, run `curl 'http://127.0.0.1:3000/v2/soup?vegetarian=true'` for `{"item":"Bean soup"}`. Change `true` to `false` for `{"item":"Chicken soup"}`.

Declare the input as `vegetarian: boolean`. Pass the checkbox's `checked` value to the [generated TypeScript client](../../tools/http-client/README.md#send-a-checkbox-choice). A regular HTML form can omit an unchecked box or send `on` for a checked one. Send the field once either way, using the exact lowercase word `true` or `false`. Missing, repeated or encoded values, `on`, `1` and `0` all get a 400 response.

The [React lunch special](../../examples/react-quote/README.md#choose-a-lunch-special) sends two flags together. With both boxes checked, `GET /v2/special?vegetarian=true&spicy=true` returns `{"dish":"Spicy bean tacos"}`.

## Search by name

**Source preview after 0.8.0.** A customer types `tea` in a menu search. The [menu](../../examples/menu-search.blasto) answers with `{"drink":"Mint tea"}`. Try `café` for `Café latte`, `soda` for `No match` or an empty value for `Enter a name`.

Build from source and run these commands in the repository root.

```sh
target/release/blasto test examples/menu-search.blasto
target/release/blasto serve examples/menu-search.blasto --expect-get /search
```

In another terminal, run `curl -G --data-urlencode 'term=café' http://127.0.0.1:3000/search`. In a browser, use `new URLSearchParams({ term })` to encode the search. A space can travel as `+` or `%20`. A literal plus sign travels as `%2B`.

The annotation `@GET("/search", "drink", term.bytes() <= 60)` gives one `string` input a limit of 60 UTF-8 bytes. The limit counts the decoded text. A single 🍵 takes four bytes. A missing field, a second copy, malformed UTF-8, a control character or a value over the limit gets a 400 response. The key must be spelled exactly as declared. Numeric fields still require raw decimal digits.

Keep terms public. A URL can be stored in history or logs. Check the complete request size too. A percent-encoded byte takes three characters and the server or gateway can limit the whole URL. CGI checks each environment value, including the raw query and request URI, against an 8192-byte limit.

## Limit a GET input

**Source preview.** The [catalog](https://github.com/blastoinc/blasto/blob/main/examples/catalog/price.blasto) accepts item numbers 1 through 3. Item 2 is free. Item 3 has no price yet. Item 0 is outside the catalog.

Build from source to try `@GET("/price", "price", item >= 1 && item <= 3)`. Released 0.5.0 supports only an upper limit.

```sh
cargo build --release --locked
target/release/blasto serve examples/catalog/price.blasto --port 3000
```

Open these paths at `http://127.0.0.1:3000`.

| Path | Result |
| --- | --- |
| `/price?item=2` | HTTP 200 with `{"price":"0"}` |
| `/price?item=3` | HTTP 200 with `{"price":"missing"}` |
| `/price?item=0` or `/price?item=4` | HTTP 400 before the lookup runs |

The local server, CGI program and Cloudflare Worker all reject out-of-range inputs with HTTP 400. Calling the [exported browser function](cli.md#choose-a-browser-function) with an out-of-range number throws `RangeError`. Calls inside Blasto use the parameter type alone. Check the range in your program too if it matters on the command line.

### Limit several inputs

**Source preview after 0.8.0.** A [box order](../../examples/box-quote.blasto) costs 500 cents for pickup. Delivery adds 150 cents per box. The route accepts 1 to 25 boxes. Enter 1 for pickup or 0 for delivery.

```sh
target/release/blasto serve examples/box-quote.blasto --expect-get /boxes
```

| Path | Result |
| --- | --- |
| `/boxes?boxes=2&pickup=0` | HTTP 200 with `{"cents":800}` |
| `/boxes?pickup=1&boxes=25` | HTTP 200 with `{"cents":500}` |
| `/boxes?boxes=26&pickup=0` or `/boxes?boxes=1&pickup=2` | HTTP 400 |

The annotation is `@GET("/boxes", "cents", boxes >= 1 && boxes <= 25, pickup <= 1)`. Use a comma between different inputs. Use `&&` between the lower and upper limits of the **same** input. Each range can appear once, in any order. Leave out a range to use the full integer type.

A GET can combine a text limit with numeric ones, such as `term.bytes() <= 8, page >= 1 && page <= 3`. The [generated TypeScript client](../../tools/http-client/README.md#repeat-the-request-in-three-browsers) reads the limits from OpenAPI. Rebuild the client and browser module when a limit changes.

## Build a standalone server

Save the server as a program you can run again. The executable needs the usual system libraries on a compatible machine. It runs without Blasto, Rust or Node.js.

```sh
target/release/blasto build greeting.blasto --emit=server --release -o target/greeting
./target/greeting --port 3000
```

### Run requests in parallel

**Source preview after 0.5.0.** By default, one thread runs an event loop. While one visitor is still sending a request, the server can answer another. Once a calculation starts, that thread must finish it before starting the next one.

To let two visitors’ calculations run at the same time, build the CLI from this checkout and start the server with two workers.

```sh
cargo build --release --locked
target/release/blasto serve examples/web.blasto --port 3000 --threads 2
```

Open `http://127.0.0.1:3000/` for the same greeting. Use a whole number from 1 to 64. Omit `--threads` or pass `--threads 1` for the single event loop. With 2 or more, a separate listener sends connections to that many worker threads. Each handler still runs synchronously on one worker.

For a standalone server built with the source preview, pass the option when starting the program, as in `./target/greeting --port 3000 --threads 2`. Live hotfix trials require one server thread.

With the source preview, [lower the loop limit](cli.md#lower-the-loop-limit) for each request by adding `--loop-limit` and a number to `blasto serve` or `blasto build --emit=server`. A failed request returns HTTP 500. The next request gets its own full allowance.

## Use Apache or Nginx

**Ticket desk example.** Five tickets cost $20. Apache or Nginx serves the [browser files](https://github.com/blastoinc/blasto/tree/main/examples/browser/public) and forwards requests for `/quote` to a standalone Blasto server on the same computer.

Stop the greeting server with Ctrl+C to free port 3000. From the repository root, build and start the price server.

```sh
target/release/blasto build examples/browser/server/quote.blasto --emit=server --release -o target/ticket-server
./target/ticket-server --port 3000
```

In another terminal, check the price directly.

```sh
curl -sS 'http://127.0.0.1:3000/quote?quantity=5'
```

```json
{"dollars":20}
```

Follow the [Apache and Nginx examples](https://github.com/blastoinc/blasto/tree/main/examples/browser/proxy) to build the browser files and connect the page to this server. The browser checks the seating locally. The server sets the price.

## Use CGI on shared hosting

A shared host can run the same ticket price route without root access or a server process you manage. With CGI, the host starts the program for one request and the program exits after sending its answer. FastCGI is unsupported.

**Source preview for forms.** The [guestbook](https://github.com/blastoinc/blasto/tree/main/examples/apps/cgi-guestbook) serves HTML and saves messages. With no routes and a call to `formField` from `blasto:cgi`, `--emit=cgi` runs your own `main` once. Print fixed CGI headers followed by a blank line and the page. Use [HTML templates](syntax.md#html-templates) for visitor text. Your program handles the method, query, cookies and response headers. For JSON requests, [declare a typed body](#send-a-json-object).

`formField("name")` reads a field from an `application/x-www-form-urlencoded` POST. It reads exactly `CONTENT_LENGTH` bytes once per process, up to 8192 bytes. Use `??` or an `else` branch for a missing field, duplicate key, malformed escape, invalid UTF-8, NUL or incomplete body. Calls in tests stay offline.

Ask your provider whether your plan allows native CGI programs and passes `PATH_INFO` to them. A cPanel account alone does not guarantee either feature.

- Build `tickets.cgi` with `--emit=cgi` on a machine that matches the host’s operating system, processor and system libraries. Follow the [CGI walkthrough](https://github.com/blastoinc/blasto/tree/main/examples/browser/cgi).
- Upload the executable to the host’s CGI folder. Set the file permissions your provider requires to run it.
- For a host using `cgi-bin`, open `/cgi-bin/tickets.cgi/quote?quantity=5` on your site. The host passes `/quote` as `PATH_INFO`. Five tickets should return `{"dollars":20}`.

## Spot a server problem

Ask the server to tell you when a calculation takes more than half a second. A fast greeting produces no alert.

```sh
target/release/blasto serve examples/web.blasto --watch-ms 500
```

The server prints one JSON line to standard error when a handler panics, returns HTTP 500 three times in a row or takes longer than the budget. A trial panic counts even when the original function recovers. The report names the function and leaves out paths, inputs, answers and error messages. The server never contacts a model or a monitoring service.

Use a positive whole number of milliseconds. The same flag works when starting a compiled server. The timer covers only the handler. For each function, another result resets the failure count. Repeated failures generate one `repeated_500` event per streak. The `panic` and `slow` events are separate. To limit noise, each function can print up to ten reports of each kind per one-minute window. Leave off the flag to disable reports. In the source preview, caught handler errors stay out of the terminal by default, even when Rust backtraces are enabled.

[Try the alert receiver](https://github.com/blastoinc/blasto/tree/main/examples/alerts) with three sample reports. It can also accept filtered OpenTelemetry logs and custom New Relic or Datadog webhooks. It saves a private record for review. You still need a test that shows what went wrong.

## Try a fix on your computer

**Local experiment.** Use a real terminal on Linux, Node.js 22+, Rust with `wasm32-wasip1` and the current checkout. Use only trusted examples with made-up data. This is a separate local server. It cannot update an existing service.

The [tour booking example](https://github.com/blastoinc/blasto/blob/main/examples/repair/seats.blasto) counts only the three paying guests. The guide rides free but still needs a seat. To reserve all four seats, a saved reply suggests `guests + staff`. Start the experiment from the repository root.

```sh
rustup target add wasm32-wasip1
cargo build --release --locked
target/release/blasto serve examples/repair/seats.blasto --live-hotfix \
  --function seats --reply examples/repair/seats-reply.json \
  --hidden-tests examples/repair/seats.tests
```

Blasto reproduces the failure and tests the saved change on native and WebAssembly builds without calling a model. The extra test in `seats.tests` checks that four guests and two guides get six seats. This catches a shortcut like adding one seat to every group with a guide.

The terminal shows the calculation before and after. The server starts with the original, incorrect count.

1. Review the change. Type `approve` in the server terminal to try it on every twentieth valid request for `/seats`.
2. From a second Bash terminal, send twenty requests with the command below. Expect nineteen answers of `3` followed by one answer of `4`.
3. Check the answer yourself. Type `promote` in the first terminal to use the fix on all requests to this route. Run the same command again to see twenty answers of `4`.
4. Type `rollback` to return to the original three seats. Stop with Ctrl+C. Your source file stays unchanged.

```sh
for i in {1..20}; do
  curl -sS 'http://127.0.0.1:3000/seats?guests=3&staff=1'
done
```

Only the terminal can control this experiment. Promotion requires at least one successful response from the new calculation. If the new calculation panics or returns a server error, Blasto switches back to the original and retries the request there. A wrong answer can still look like a successful response. A slow calculation can still block the server. Other routes keep their original code. Keep real users, payments, authentication and permissions out of this experiment.

## Inspect routes as JSON

Run `target/release/blasto doc greeting.blasto --json`. In `functions`, find `hello` and read its `route` object. This route takes no inputs.

```json
{
  "method": "GET",
  "path": "/",
  "field": "message",
  "result": "string",
  "params": []
}
```

Ordinary functions and `main` omit `route`. The [repository example](https://github.com/blastoinc/blasto/blob/main/examples/web.blasto) includes a second route with inputs. Its [generated JSON](#inspect-routes-as-json) lists each parameter's `name` and inclusive `max`.

In the source preview, a positive minimum adds `min`. For example, `target/release/blasto doc examples/catalog/price.blasto --json` shows `{"name":"item","min":1,"max":3}` in `params`. For numbers an omitted `min` means zero. A [checkbox choice](#send-a-checkbox-choice) has a type instead of a range, as in `{"name":"vegetarian","type":"boolean"}`.

## Route reference

```text
route = method "(" path [ "," field [ "," limits ] ] ")"
      | "@WEBSOCKET" "(" path [ "," protocol ] [ "," limits ] ")"
method = "@GET" | "@POST" | "@PUT" | "@PATCH" | "@DELETE" | "@HEAD" | "@OPTIONS"
limits = limit { "," limit }
limit = lower [ "&&" upper ] | upper [ "&&" lower ] | text-limit
text-limit = parameter "." "bytes" "(" ")" "<=" decimal
lower = parameter ">=" decimal
upper = parameter "<=" decimal
```

- Put `///` comments above the HTTP annotation. Place the annotation immediately before a helper that returns a value. In the [source preview](syntax.md#share-a-public-calculation), you can put `export` between the annotation and `function` to share that calculation with a browser. Keep one `main`. Serving skips `main` and the tests.
- Use a double-quoted path that is unique for the method. Start with `/` and separate segments with slashes. Each segment must match `[A-Za-z0-9_-]+`. Only the root path can end in a slash.
- Accept zero or more `u8`, `u16` or `u32` parameters. Pass each name once in the query string with unsigned decimal digits. Use raw ASCII without percent encoding.
- In the source preview after 0.8.0, only GET accepts [Boolean query fields](#send-a-checkbox-choice). Use no numeric or byte limit on a flag. The route metadata and OpenAPI schema use `"type":"boolean"`.
- A GET route may also take one `string` input. Write `term.bytes() <= 60` with a maximum from 1 through 4096. The route metadata includes `"type":"string"` and `"maxBytes":60`. OpenAPI uses `x-maxBytes`.
- For each numeric limit, name one query parameter. Separate [different inputs](#limit-several-inputs) with commas. A JSON body and a WebSocket visitor are outside the query. In the [source preview](#limit-a-get-input), use a minimum (`item >= 1`), a maximum (`item <= 3`) or both in either order with `&&`. Write each limit at most once and repeat the same parameter name. Both limits are inclusive and must fit the parameter type. The minimum cannot exceed the maximum.
- In the source preview, `@WEBSOCKET` [keeps a visitor's connection open](websocket.md#let-visitors-in). Its function returns `void`, and its first input is a `string` that stands for the visitor. Use only numeric query inputs after the visitor.
- Return `u8`, `u16`, `u32` or `string`. A handler other than HEAD can also return a [JSON record](#send-a-json-object) in the source preview. Write the return type after `):`. The second argument to the annotation names the response field. It defaults to `result`. For example, `@GET("/price", "cents", pct <= 100)` puts the answer in `cents` and limits `pct` to 100.

## Request failures and limits

- `400` means an input was missing, repeated, unexpected, malformed or out of range.
- `404` means no route matched the path.
- `405` means the path exists but does not support this method. Check the `Allow` header.
- `413` means a declared JSON body exceeded 1 MiB.
- `415` means a declared JSON body used an unsupported media type or encoding.
- `500` means the handler failed, for example on integer overflow.

`serve` and `build --emit=server` default to `src/main.blasto`. They accept `--release` and reject `--target`. The server listens only on `127.0.0.1`. The default port is 3000. For automated checks, pass `--port 0` to `serve` or the saved executable and read the address from its startup line.

Use trusted programs locally. All threads share a limit of 64 active HTTP/1 connections. Each connection has an 8 KiB read buffer limit and closes after one response. The five-second timeout applies to network activity. A calculation can keep a worker busy past that deadline. If all workers are busy, other requests wait.
