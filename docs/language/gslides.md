# Google Slides

**Source preview.** Create a short slide deck for the daily specials.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

It works in native programs, servers and Cloudflare Workers.

## Try a call

Save this program as `gslides.blasto`.

```text
import { getPresentation } from "blasto:gslides";

function main(): void {
    console.log(getPresentation("abc123"));
}
```

You need a token in an environment variable. Blasto never accepts a token in a `.blasto` file.

```sh
target/release/blasto build gslides.blasto -o gslides
export GOOGLE_SLIDES_ACCESS_TOKEN='your-token'
./gslides
```

No AI is involved.

## Point at a test server

Set `urlEnv` to the name of a variable that holds the base address. Tests can use `http://127.0.0.1` with a port. A live service must use `https`.

```text
getPresentation("abc123", { urlEnv: "GOOGLE_SLIDES_API_URL", tokenEnv: "GOOGLE_SLIDES_ACCESS_TOKEN" })
```

## Reach the rest of Google Slides

`request` sends any method, path and body to Google Slides with the same token. Read the path in the service's own guide.

```text
request("GET", "/v1/presentations/DECK-1", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

## Function reference

| Function | What it does |
| --- | --- |
| `getPresentation` | Read a slide deck by ID. |
| `createPresentation` | Create a slide deck from JSON. |
| `updatePresentation` | Update a slide deck from JSON. |
| `request` | Call any path of Google Slides with your token and return the reply as text. |
| `requestBytes` | Call any path of Google Slides with your token and return a file as base64. |
| `requestFull` | Call any path of Google Slides with your token and return the status, the headers and the body as JSON. |

Every function returns the reply as text, or `OK` when the reply is empty. It accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `tokenEnv` | `"GOOGLE_SLIDES_ACCESS_TOKEN"` | The variable with the access token or password. |
| `account` | None | Someone's [connected account](oauth.md), in place of `tokenEnv`. |
| `urlEnv` | `"GOOGLE_SLIDES_API_URL"` | The variable with the base address. Default host: `GOOGLE_SLIDES_API_URL`, or `https://slides.googleapis.com` when that variable is empty. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a token here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a token, a password or a message body.
