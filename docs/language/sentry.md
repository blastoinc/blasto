# Sentry

**Source preview.** When the menu is missing, the café can tell Sentry. This program sends one message.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Report a problem

```text
import { capture } from "blasto:sentry";

function main(): void {
    console.log(capture("menu missing"));
}
```

```sh
target/release/blasto build alert.blasto -o alert
export SENTRY_DSN='your-project-dsn'
./alert
```

The DSN is an address that Sentry shows in the settings of a project, under Client Keys. The program prints the ID of the new event, such as `{"id":"5f0c..."}`. No AI is involved.

`event` sends an event of your own. Blasto adds an ID and the time when they are missing.

```text
event("{\"message\":\"menu missing\",\"level\":\"warning\",\"tags\":{\"shop\":\"Main\"}}")
```

## Where it runs

This module works in native programs, native servers and Cloudflare Workers.

## Reach the rest of Sentry

`request` sends any method, path and body to Sentry with the same key. Read the path in the service's own guide.

```text
request("GET", "/api/0/projects/", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

This part needs an auth token in `SENTRY_TOKEN`. The DSN can only send events.

## Function reference

| Function | Result |
| --- | --- |
| `capture(message)` | The ID of the new event. Its level is `error`. |
| `event(body)` | The ID of the new event. `body` is a JSON object. |
| `request(method, path, body)` | The reply of any path of Sentry as text. |
| `requestBytes(method, path, body)` | A file as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every function returns a `string` and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `extraEnv` | `"SENTRY_DSN"` | The variable with the DSN, for `capture` and `event`. |
| `tokenEnv` | `"SENTRY_TOKEN"` | The variable with the auth token, for `request`, `requestBytes` and `requestFull`. |
| `endpointEnv` | `"SENTRY_URL"` | The variable with another address for `request`, `requestBytes` and `requestFull`. Without it, Blasto uses `https://sentry.io`. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a key here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a key or the text that you sent.
