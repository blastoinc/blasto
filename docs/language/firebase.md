# Firebase

**Source preview.** Your café keeps today's menu in Firebase Realtime Database. This program saves the menu and reads it back.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Save a menu

You need a Firebase database. Save this program as `menu.blasto`.

```text
import { get, set } from "blasto:firebase";

function main(): void {
    set("menus/today", "{\"item\":\"Tea\",\"price\":3}");
    console.log(get("menus/today"));
}
```

```sh
target/release/blasto build menu.blasto -o menu
export FIREBASE_URL='https://your-project.firebaseio.com'
export FIREBASE_TOKEN='your-database-token'
./menu
```

It prints the saved document. The first build downloads Rust packages. No AI is involved.

## Keep keys out of the code

The token can be a Google access token, an ID token of a signed-in person or an old database secret. The database reads the last two from the address of a request, so Blasto puts them there. Prefer an access token.

`set` replaces everything at a path. `update` changes some fields and keeps the others.

## Where it runs

This module works in native programs, native servers and Cloudflare Workers.

## Reach the rest of Firebase

`request` sends any method, path and body to Firebase with the same key. Read the path in the service's own guide.

```text
request("GET", "/menus.json?shallow=true", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

Firestore has another address. Put `https://firestore.googleapis.com` in a variable and name it.

```text
request("GET", "/v1/projects/cafe/databases/(default)/documents/menus/today", "", { endpointEnv: "FIRESTORE_URL" })
```

## Function reference

| Function | Result |
| --- | --- |
| `get(path)` | The value as JSON text, or `null` when there is none. |
| `set(path, document)` | The saved value. |
| `update(path, fields)` | The changed fields. |
| `push(path, value)` | The new name, such as `{"name":"-Nx1"}`. |
| `remove(path)` | `null` when the value is gone. |
| `request(method, path, body)` | The reply of any path of Firebase as text. |
| `requestBytes(method, path, body)` | A file as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every function returns a `string` and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `endpointEnv` | `"FIREBASE_URL"` | The variable with the database address. |
| `tokenEnv` | `"FIREBASE_TOKEN"` | The variable with the token. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a key here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a key or the text that you sent.
