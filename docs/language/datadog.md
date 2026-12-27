# Datadog

**Source preview.** Your café wants to know how many cups it sold. This program sends one number to Datadog.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Send a count

```text
import { metric } from "blasto:datadog";

function main(): void {
    console.log(metric("cafe.cups", "3"));
}
```

```sh
target/release/blasto build cups.blasto -o cups
export DATADOG_API_KEY='your-api-key'
./cups
```

Datadog keeps the number with the current time. No AI is involved.

## Pick your site

Each Datadog account lives on one site. Without `DATADOG_URL`, Blasto uses `https://api.datadoghq.com`. An account in Europe needs `https://api.datadoghq.eu`. Logs go to a separate address of the same site, and Blasto finds it from this one.

Sending needs only the API key. Reading, such as a list of monitors, also needs an application key in `DATADOG_APP_KEY`.

## Where it runs

This module works in native programs, native servers and Cloudflare Workers.

## Reach the rest of Datadog

`request` sends any method, path and body to Datadog with the same key. Read the path in the service's own guide.

```text
request("GET", "/api/v1/monitor", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

## Function reference

| Function | Result |
| --- | --- |
| `metric(name, value)` | The Datadog reply. `value` must be a number. |
| `log(message)` | `OK` when Datadog has the message. |
| `event(title, text)` | The Datadog reply. |
| `request(method, path, body)` | The reply of any path of Datadog as text. |
| `requestBytes(method, path, body)` | A file as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every function returns a `string` and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `endpointEnv` | `"DATADOG_URL"` | The variable with the address of your site. |
| `tokenEnv` | `"DATADOG_API_KEY"` | The variable with the API key. |
| `extraEnv` | `"DATADOG_APP_KEY"` | The variable with the application key. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a key here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a key or the text that you sent.
