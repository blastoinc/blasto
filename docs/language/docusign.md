# DocuSign

**Source preview.** Create an envelope and check whether it is signed.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

It works in native programs, servers and Cloudflare Workers.

## Try a call

Save this program as `docusign.blasto`.

```text
import { listEnvelopes } from "blasto:docusign";

function main(): void {
    console.log(listEnvelopes("from_date=2026-12-01"));
}
```

You need a token in an environment variable. Blasto never accepts a token in a `.blasto` file.

```sh
target/release/blasto build docusign.blasto -o docusign
export DOCUSIGN_ACCESS_TOKEN='your-token'
export DOCUSIGN_ACCOUNT_ID='your-account-id'
./docusign
```

No AI is involved.

## Before a real call

Set `DOCUSIGN_ACCOUNT_ID` to your account ID. Write `ACCOUNT` in the path of `request` and Blasto puts the ID there. The default address is the DocuSign test service. Set `DOCUSIGN_API_URL` for live documents.

## Point at a test server

Set `urlEnv` to the name of a variable that holds the base address. Tests can use `http://127.0.0.1` with a port. A live service must use `https`.

```text
listEnvelopes("from_date=2026-12-01", { urlEnv: "DOCUSIGN_API_URL", tokenEnv: "DOCUSIGN_ACCESS_TOKEN" })
```

## Reach the rest of DocuSign

`request` sends any method, path and body to DocuSign with the same token. Read the path in the service's own guide.

```text
request("GET", "/restapi/v2.1/accounts/ACCOUNT/templates", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

## Function reference

| Function | What it does |
| --- | --- |
| `listEnvelopes` | List envelopes. Name a start date in the fields. |
| `getEnvelope` | Read one envelope by ID. |
| `createEnvelope` | Create an envelope from JSON. |
| `updateEnvelope` | Update an envelope from JSON. |
| `request` | Call any path of DocuSign with your token and return the reply as text. |
| `requestBytes` | Call any path of DocuSign with your token and return a file as base64. |
| `requestFull` | Call any path of DocuSign with your token and return the status, the headers and the body as JSON. |

Every function returns the reply as text, or `OK` when the reply is empty. It accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `tokenEnv` | `"DOCUSIGN_ACCESS_TOKEN"` | The variable with the access token or password. |
| `account` | None | Someone's [connected account](oauth.md), in place of `tokenEnv`. |
| `urlEnv` | `"DOCUSIGN_API_URL"` | The variable with the base address. Default host: `DOCUSIGN_API_URL`, or `https://demo.docusign.net` when that variable is empty. |
| `accountEnv` | `"DOCUSIGN_ACCOUNT_ID"` | The variable with the account ID. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a token here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a token, a password or a message body.
