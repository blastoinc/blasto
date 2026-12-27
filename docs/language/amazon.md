# Amazon Selling Partner

**Source preview.** List marketplace orders and catalog items.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

It works in native programs, servers and Cloudflare Workers.

## Try a call

Save this program as `amazon.blasto`.

```text
import { listOrders } from "blasto:amazon";

function main(): void {
    console.log(listOrders("createdAfter=2026-12-01T00:00:00Z"));
}
```

You need a token in an environment variable. Blasto never accepts a token in a `.blasto` file.

```sh
target/release/blasto build amazon.blasto -o amazon
export AMAZON_ACCESS_TOKEN='your-token'
./amazon
```

No AI is involved.

## Before a real call

Set `AMAZON_MARKETPLACE_ID` to the ID of your marketplace before you use the catalog. `listOrders` needs `createdAfter` or `lastUpdatedAfter`.

## Point at a test server

Set `urlEnv` to the name of a variable that holds the base address. Tests can use `http://127.0.0.1` with a port. A live service must use `https`.

```text
listOrders("createdAfter=2026-12-01T00:00:00Z", { urlEnv: "AMAZON_API_URL", tokenEnv: "AMAZON_ACCESS_TOKEN" })
```

## Reach the rest of Amazon Selling Partner

`request` sends any method, path and body to Amazon Selling Partner with the same token. Read the path in the service's own guide.

```text
request("GET", "/sellers/v1/marketplaceParticipations", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

## Function reference

| Function | What it does |
| --- | --- |
| `listOrders` | List orders. Name a start time in the fields. |
| `getOrder` | Read one order by ID. |
| `listCatalog` | Find catalog items by words. |
| `getCatalogItem` | Read one catalog item by its Amazon ID. |
| `request` | Call any path of Amazon Selling Partner with your token and return the reply as text. |
| `requestBytes` | Call any path of Amazon Selling Partner with your token and return a file as base64. |
| `requestFull` | Call any path of Amazon Selling Partner with your token and return the status, the headers and the body as JSON. |

Every function returns the reply as text, or `OK` when the reply is empty. It accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `tokenEnv` | `"AMAZON_ACCESS_TOKEN"` | The variable with the access token or password. |
| `urlEnv` | `"AMAZON_API_URL"` | The variable with the base address. Default host: `AMAZON_API_URL`, or `https://sellingpartnerapi-na.amazon.com` when that variable is empty. |
| `marketplaceEnv` | `"AMAZON_MARKETPLACE_ID"` | The variable with the marketplace ID. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a token here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a token, a password or a message body.
