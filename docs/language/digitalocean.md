# DigitalOcean

**Source preview.** Your café keeps today's menu in DigitalOcean Spaces, a service that stores files online. This program saves the menu there and reads it back. The same module can also ask the DigitalOcean API about your account, such as which servers you have. It runs in a native program, a server and a Cloudflare Worker.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Save a menu

You need a DigitalOcean account and a Spaces bucket. A bucket is a named place for files. [Create one](https://docs.digitalocean.com/products/spaces/how-to/create/) first, then use its name instead of `cafe-menu`. DigitalOcean charges for Spaces.

Save this program as `menu.blasto`.

```text
import { spacesGet, spacesPut } from "blasto:digitalocean";

function main(): void {
    spacesPut("cafe-menu", "today.txt", "Tea 3, Cake 5");
    console.log(spacesGet("cafe-menu", "today.txt"));
}
```

Build it. Then tell it which region your bucket is in and run it. A region is the place you picked for the bucket, such as `nyc3`. The program also needs [your Spaces key](#keep-keys-out-of-the-code).

```sh
target/release/blasto build menu.blasto -o menu
export DO_SPACES_REGION='nyc3'
./menu
```

It prints the menu.

```text
Tea 3, Cake 5
```

The first build downloads Rust packages and can take several minutes. No AI is involved.

## Keep keys out of the code

Blasto never accepts a DigitalOcean key or token in a `.blasto` file. The program reads them from these variables when it runs.

| Variable | What it holds | Used by |
| --- | --- | --- |
| `DO_SPACES_KEY` | The ID of a [Spaces access key](https://docs.digitalocean.com/products/spaces/how-to/manage-access/). | Spaces |
| `DO_SPACES_SECRET` | The secret part of that key. | Spaces |
| `DO_SPACES_REGION` | The region of the bucket, such as `nyc3`. | Spaces |
| `DIGITALOCEAN_TOKEN` | A [personal access token](https://docs.digitalocean.com/reference/api/create-personal-access-token/). | The API |

A Spaces key and an API token are two different things. You need only the ones your program uses. Give each one access to as little as you can, such as one bucket.

To read the region or the token from another variable, give its name.

```text
spacesGet("cafe-menu", "today.txt", { regionEnv: "CAFE_REGION" })
apiGet("/v2/droplets", { tokenEnv: "CAFE_TOKEN" })
```

The compiler rejects anything that does not look like a variable name and does not repeat it in the error. It also rejects the ID of a Spaces key in that spot. This check cannot spot every secret, so review your code before you share it.

To try a program against a server on this computer, set `DO_API_URL` or `DO_SPACES_ENDPOINT` to its address, such as `http://127.0.0.1:8080`. An address on another computer must start with `https://`.

## Plan for a failure

A call by itself stops the program when it fails. Add a backup after `??` or read the reason in an `else` block.

```text
if (const menu = spacesGet("cafe-menu", "today.txt")) {
    console.log(menu);
} else (const reason) {
    console.log(reason);
}
```

If there is no such file, the reason is `no object is saved under this key`.

`blasto test` never opens a connection. Every call fails with `the network is off in tests`, so you can test your backup.

## Ask the DigitalOcean API

DigitalOcean calls its servers Droplets. `apiGet` asks the [DigitalOcean API](https://docs.digitalocean.com/reference/api/) for them and returns the reply as JSON text.

```text
const servers = apiGet("/v2/droplets");
```

Start the path with `/v2/`. Blasto adds the rest of the address, so your token only goes to DigitalOcean.

`apiPost` sends JSON text and `apiDelete` removes something. For `PUT` and `PATCH`, see [`request`](#reach-the-rest-of-digitalocean). This makes a tag and removes it again.

```text
apiPost("/v2/tags", "{\"name\":\"cafe\"}");
apiDelete("/v2/tags/cafe");
```

These calls change your real account. Some create things that cost money, and a deleted Droplet does not come back. Never let a visitor choose the path.

## Where it runs

Use this module in a native program, a native server or a Cloudflare Worker. In a Worker, save each key as a [secret](https://developers.cloudflare.com/workers/configuration/secrets/) with the same name as the variable.

```sh
npx wrangler secret put DO_SPACES_KEY
npx wrangler secret put DO_SPACES_SECRET
```

Browser, CGI, assembly and non-desktop `--target` builds do not support these calls either. See [where modules work](stdlib.md#where-modules-work).

## Reach the rest of DigitalOcean

`request` sends any method, path and body to DigitalOcean with your token and returns the reply as text.

```text
request("PUT", "/v2/domains/cafe.example/records/RECORD_ID", "{\"type\":\"A\",\"data\":\"203.0.113.7\"}")
```

This one changes where a web address points. Put the ID of the record in place of `RECORD_ID`. Find each path in the [DigitalOcean guide](https://docs.digitalocean.com/reference/api/).

Spaces has a general call of its own, `spacesRequest`. The path starts with the bucket. This one lists the files in it.

```text
spacesRequest("GET", "/cafe-menu?list-type=2", "")
```

This one lets everybody read the menu.

```text
spacesRequest("PUT", "/cafe-menu/today.txt?acl", "", { headers: { "x-amz-acl": "public-read" } })
```

Spaces understands most of the calls of Amazon S3. The [Spaces guide](https://docs.digitalocean.com/reference/api/spaces/) lists them. For a list and other questions the reply is XML text.

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` and `spacesRequestBytes` return a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

These calls can change or delete anything your token or key may touch. Never let a visitor choose the path.

## Function reference

| Function | Result |
| --- | --- |
| `spacesGet(bucket, key)` | The text of the file. It fails if there is none. |
| `spacesGetBytes(bucket, key)` | Any file as base64, up to 16 MiB. It fails if there is none. |
| `spacesPut(bucket, key, body)` | `OK`. It replaces an older file with the same key. |
| `spacesDelete(bucket, key)` | `OK`, even if there was no such file. |
| `spacesRequest(method, path, body)` | The reply of any path of Spaces as text, or `OK` if it is empty. |
| `spacesRequestBytes(method, path, body)` | A file from Spaces as base64. |
| `spacesRequestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |
| `apiGet(path)` | The reply as text. |
| `apiPost(path, bodyJson)` | The reply as text, or `OK` if it is empty. |
| `apiDelete(path)` | The reply as text, or `OK` if it is empty. |
| `request(method, path, body)` | The reply of any path of DigitalOcean as text, or `OK` if it is empty. |
| `requestBytes(method, path, body)` | A file as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every input is a string. Every function returns a `string` and accepts options in braces at the end. In Spaces, a key is also the name of a file inside a bucket. That kind of key is not a password.

| Option | Default | Use |
| --- | --- | --- |
| `regionEnv` | `"DO_SPACES_REGION"` | The variable with the region. For Spaces only. |
| `tokenEnv` | `"DIGITALOCEAN_TOKEN"` | The variable with the API token. For the API only. |
| `headers` | None | Extra headers for `spacesPut`, `request`, `spacesRequest` and the functions that start with those names. Never put a key here. |
| `maxRetries` | `0` | How many more times these four calls try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit of these four calls in milliseconds, up to 300,000. A server always stops after 4 seconds. |

## Limits

- `spacesGet`, requests and replies hold UTF-8 text up to 1 MiB. `spacesPut` marks the file as plain text unless you name another kind, and keeps it private. For a photo or PDF, use base64 text and see [Send a file](stdlib.md#send-a-file).
- A long list from the API comes in pages. Add `?page=2` to the path to read the next one.
- The body for `apiPost` must be JSON that starts with `{` or `[`.
- `blasto:cloudflare` also has `apiGet` and `apiPost`. Import each module in its own file.
- A call stops after 30 seconds in a native program and after 4 seconds in a native server.
- `spacesGet`, `spacesPut` and `spacesDelete` try twice more after a short network problem. Blasto never repeats the other calls unless you set `maxRetries`. A call that ran out of time may still have changed something.

| Reason | What to check |
| --- | --- |
| `missing environment variable NAME` | The variable is set where the program runs. |
| `environment variable NAME must hold a region such as nyc3` | Use only the short name of the region. |
| `DigitalOcean Spaces refused the keys` | `DO_SPACES_KEY` and `DO_SPACES_SECRET` belong together. |
| `these DigitalOcean Spaces keys may not do that` | The key may use this bucket. |
| `no bucket has this name` | The name of the bucket and `DO_SPACES_REGION`. |
| `DigitalOcean refused the key or token. It may have expired` | The token is active and has no typing mistakes. |
| `this DigitalOcean account, key or token may not do that` | The scopes of the token. |
| `DigitalOcean found nothing at this path` | The path and any ID in it. |
| `DigitalOcean rejected the request with HTTP 422` | The JSON you sent. |
| `could not connect to the service` | The network, and the spelling of the region. |

Reasons never include a key, a path, a value or a credential.
