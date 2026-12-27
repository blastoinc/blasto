# Clerk

**Source preview.** Your café uses Clerk for sign-in. This program reads one user from the Clerk API.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Read a user

You need a Clerk secret key. Save this program as `user.blasto`.

```text
import { getUser } from "blasto:clerk";

function main(): void {
    console.log(getUser("user_1"));
}
```

```sh
target/release/blasto build user.blasto -o user
export CLERK_SECRET_KEY='your-secret-key'
./user
```

It prints the user as JSON text. No AI is involved.

## Keep keys out of the code

Never write the secret in the source. Blasto asks for the `2025-11-10` version of the service. Name another one with `{ headers: { "Clerk-API-Version": "2025-04-10" } }`.

## Where it runs

This module works in native programs, native servers and Cloudflare Workers.

## Reach the rest of Clerk

`request` sends any method, path and body to Clerk with the same key. Read the path in the service's own guide.

```text
request("GET", "/v1/organizations", "")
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
| `request(method, path, body)` | The reply of any path of Clerk as text. |
| `requestBytes(method, path, body)` | A file as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every function returns a `string` and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `endpointEnv` | `"CLERK_API_URL"` | The variable with another address. Without it, Blasto uses `https://api.clerk.com`. |
| `tokenEnv` | `"CLERK_SECRET_KEY"` | The variable with the secret key. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a key here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a key or the text that you sent.
