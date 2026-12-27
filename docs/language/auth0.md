# Auth0

**Source preview.** Your café needs to look up a signed-in guest. Auth0 keeps those accounts. This program reads one user.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Read a user

You need an Auth0 tenant and a Management API token. Save this program as `user.blasto`.

```text
import { getUser } from "blasto:auth0";

function main(): void {
    console.log(getUser("auth0|1"));
}
```

```sh
target/release/blasto build user.blasto -o user
export AUTH0_DOMAIN='https://your-tenant.auth0.com'
export AUTH0_TOKEN='your-management-token'
./user
```

It prints the user as JSON text. No AI is involved.

## Keep keys out of the code

Never write the token in the source. `AUTH0_DOMAIN` can be a plain domain, such as `your-tenant.auth0.com`. A Management API token expires, so a program that runs for a long time needs a new one from time to time.

## Where it runs

This module works in native programs, native servers and Cloudflare Workers.

## Reach the rest of Auth0

`request` sends any method, path and body to Auth0 with the same key. Read the path in the service's own guide.

```text
request("GET", "/api/v2/roles", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

## Function reference

| Function | Result |
| --- | --- |
| `getUser(id)` | One user as JSON text. |
| `listUsers(query)` | Matching users as JSON text. |
| `createUser(body)` | The new user as JSON text. |
| `updateUser(id, body)` | The changed user as JSON text. |
| `deleteUser(id)` | What the service answers, or `OK`. The user is gone for good. |
| `request(method, path, body)` | The reply of any path of Auth0 as text. |
| `requestBytes(method, path, body)` | A file as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every function returns a `string` and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `endpointEnv` | `"AUTH0_DOMAIN"` | The variable with the tenant domain. |
| `tokenEnv` | `"AUTH0_TOKEN"` | The variable with the Management API token. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a key here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a key or the text that you sent.
