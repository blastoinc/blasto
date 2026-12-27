# PagerDuty

**Source preview.** If the oven is down, someone needs to know. This program opens a PagerDuty incident.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Open an incident

```text
import { trigger } from "blasto:pagerduty";

function main(): void {
    console.log(trigger("oven down"));
}
```

```sh
target/release/blasto build alert.blasto -o alert
export PAGERDUTY_ROUTING_KEY='your-routing-key'
./alert
```

The routing key comes from an Events API v2 integration on your PagerDuty service. The reply holds a `dedup_key`. Give it to `resolve` when the oven works again. No AI is involved.

An account in Europe needs `PAGERDUTY_URL` with `https://events.eu.pagerduty.com`.

## Where it runs

This module works in native programs, native servers and Cloudflare Workers.

## Reach the rest of PagerDuty

`request` sends any method, path and body to PagerDuty with the same key. Read the path in the service's own guide.

```text
request("GET", "/incidents", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

This part needs a REST API key in `PAGERDUTY_TOKEN`. PagerDuty also wants your email address when you open an incident this way: `{ headers: { "From": "sam@cafe.test" } }`.

## Function reference

| Function | Result |
| --- | --- |
| `trigger(summary)` | The PagerDuty reply. The summary can have up to 1,024 letters. |
| `resolve(dedupKey)` | The PagerDuty reply. |
| `acknowledge(dedupKey)` | The PagerDuty reply. |
| `request(method, path, body)` | The reply of any path of PagerDuty as text. |
| `requestBytes(method, path, body)` | A file as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every function returns a `string` and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `extraEnv` | `"PAGERDUTY_ROUTING_KEY"` | The variable with the routing key, for alerts. |
| `tokenEnv` | `"PAGERDUTY_TOKEN"` | The variable with the REST API key, for `request`, `requestBytes` and `requestFull`. |
| `endpointEnv` | `"PAGERDUTY_URL"` or `"PAGERDUTY_API_URL"` | The variable with another address. Alerts use the first one and `request` the second. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a key here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a key or the text that you sent.
