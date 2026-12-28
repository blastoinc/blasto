# Shopify

**Source preview.** List products and read an order from a Shopify shop.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

It works in native programs, servers and Cloudflare Workers.

## Try a call

Save this program as `shopify.blasto`.

```text
import { listProducts } from "blasto:shopify";

function main(): void {
    console.log(listProducts("tea"));
}
```

You need a token in an environment variable. Blasto never accepts a token in a `.blasto` file.

```sh
target/release/blasto build shopify.blasto -o shopify
export SHOPIFY_ACCESS_TOKEN='your-token'
export SHOPIFY_STORE_URL='https://cafe.myshopify.com'
./shopify
```

No AI is involved.

## Before a real call

Set `SHOPIFY_STORE_URL` to your store, such as `https://cafe.myshopify.com`. Shopify calls these product and order calls legacy and keeps its newest features in GraphQL. Reach that with `request("POST", "/admin/api/2026-10/graphql.json", "{\"query\":\"{ shop { name } }\"}")`.

## Point at a test server

Set `urlEnv` to the name of a variable that holds the base address. Tests can use `http://127.0.0.1` with a port. A live service must use `https`.

```text
listProducts("tea", { urlEnv: "SHOPIFY_STORE_URL", tokenEnv: "SHOPIFY_ACCESS_TOKEN" })
```

## Reach the rest of Shopify

`request` sends any method, path and body to Shopify with the same token. Read the path in the service's own guide.

```text
request("GET", "/admin/api/2026-10/shop.json", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

## Function reference

| Function | What it does |
| --- | --- |
| `listProducts` | List products that match a search. |
| `getProduct` | Read one product by ID. |
| `createProduct` | Create a product from JSON. |
| `updateProduct` | Update a product from JSON. |
| `deleteProduct` | Delete a product. |
| `listOrders` | List orders that match a search. |
| `getOrder` | Read one order by ID. |
| `request` | Call any path of Shopify with your token and return the reply as text. |
| `requestBytes` | Call any path of Shopify with your token and return a file as base64. |
| `requestFull` | Call any path of Shopify with your token and return the status, the headers and the body as JSON. |

Every function returns the reply as text, or `OK` when the reply is empty. It accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `tokenEnv` | `"SHOPIFY_ACCESS_TOKEN"` | The variable with the access token or password. |
| `account` | None | Someone's [connected account](oauth.md), in place of `tokenEnv`. |
| `urlEnv` | `"SHOPIFY_STORE_URL"` | The variable with the base address. Default host: `SHOPIFY_STORE_URL`. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a token here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a token, a password or a message body.
