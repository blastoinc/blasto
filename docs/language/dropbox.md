# Dropbox

**Source preview.** Your café shares today's menu in a Dropbox folder. This program saves the menu there and reads it back.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Save a menu

First, [create a Dropbox app](https://www.dropbox.com/developers/apps). This gives your program its own way in.

1. Choose **App folder**, so the program can reach only one folder.
2. On the **Permissions** tab, turn on `files.content.read`, `files.content.write` and `files.metadata.read`.
3. On the **Settings** tab, generate an access token. A token is a long password for programs.

Save this program as `menu.blasto`.

```text
import { download, upload } from "blasto:dropbox";

function main(): void {
    upload("/menus/today.txt", "Tea 3, Cake 5");
    console.log(download("/menus/today.txt"));
}
```

Build it, give it the token and run it.

```sh
target/release/blasto build menu.blasto -o menu
export DROPBOX_ACCESS_TOKEN='your-token'
./menu
```

It prints the menu.

```text
Tea 3, Cake 5
```

The first build downloads Rust packages and can take several minutes. No AI is involved.

## Keep the token out of the code

Blasto never accepts a token in a `.blasto` file. It reads the token from the `DROPBOX_ACCESS_TOKEN` environment variable. To use another variable, give its name.

```text
download("/menus/today.txt", { tokenEnv: "CAFE_TOKEN" })
```

The compiler rejects anything that does not look like a variable name and does not repeat it in the error. This check cannot spot every secret, so review your code before you share it.

To try a native program against a server on this computer, set `DROPBOX_API_URL` to a local address such as `http://127.0.0.1:8080`. Any other value is refused. `request`, `requestBytes` and `requestFull` read `DROPBOX_API_URL` too, and there it can also be an `https` address. In a Worker, the other calls still talk to Dropbox.

**A Dropbox token stops working after a short time.** For a program that runs for days, [connect an account](oauth.md) and use its option `account`. `fresh` renews it.

## Plan for a failure

A call by itself stops the program when it fails. Add a backup after `??` or read the reason in an `else` block.

```text
if (const menu = download("/menus/today.txt")) {
    console.log(menu);
} else (const reason) {
    console.log(reason);
}
```

If there is no such file, the reason is `nothing in Dropbox has this path`.

`blasto test` never opens a connection. Every call fails with `the network is off in tests`, so you can test your backup.

## See what is in a folder

`listFolder` returns everything directly inside one folder as JSON text. Use `""` for the top folder.

```text
import { listFolder } from "blasto:dropbox";

interface Entry { name: string; path: string; type: string; }

function main(): void {
    const entries: Entry[] = JSON.parse(listFolder("/menus"));
    for (const entry of entries) {
        console.log(entry.path);
    }
}
```

The text looks like `[{"name":"today.txt","path":"/menus/today.txt","type":"file"}]`. The `type` is `file` or `folder`. Dropbox sends a long list in parts, and Blasto joins them.

## Use it in a Cloudflare Worker

This route shows the menu.

```text
import { download } from "blasto:dropbox";

@GET("/menu")
function menu(): string {
    return download("/menus/today.txt") ?? "Ask at the counter";
}

function main(): void {
    console.log(menu());
}
```

Build the Worker.

```sh
target/release/blasto build menu.blasto --emit=worker --release -o menu-worker
```

A native program uses Dropbox's official Rust package. That package cannot run in a Worker, so there the same calls reach the Dropbox web service with Cloudflare's own `fetch`. The results and reasons are the same.

The token comes from a [Worker secret](https://developers.cloudflare.com/workers/configuration/secrets/) with the same name. The [HTTP guide](http.md#use-it-in-a-cloudflare-worker) shows how to set one. It never enters the compiled Blasto program.

One visit can make up to 20 calls. Your route is public. Return only what every visitor may see, and do not save or delete files in a route.

## Reach the rest of Dropbox

`request` sends any method, path and body to Dropbox with your token and returns the reply as text.

```text
request("POST", "/2/sharing/create_shared_link_with_settings", "{\"path\":\"/menus/today.txt\"}")
```

This one makes a link that you can send to a customer. Your app needs the `sharing.write` permission for it. Find each path and its fields in the [Dropbox guide](https://www.dropbox.com/developers/documentation/http/documentation). Dropbox wants `POST` for all of them.

Blasto picks the right Dropbox address for each path. For a download, such as `/2/files/download`, write the fields in the body as usual. Blasto moves them to the header where Dropbox reads them. For an upload, the body is the text of the file, so put the fields in that header yourself.

```text
request("POST", "/2/files/upload", "Tea 3", {
    headers: { "Dropbox-API-Arg": "{\"path\":\"/menus/today.txt\",\"mode\":\"overwrite\"}" },
})
```

Some calls can sign in as your app instead of a person. They read things that anyone with a link can see, so nobody has to connect an account. Name the variable with your app key.

```text
request("POST", "/2/sharing/get_shared_link_metadata", "{\"url\":\"https://www.dropbox.com/s/abc/menu.txt\"}", {
    appKeyEnv: "DROPBOX_APP_KEY",
})
```

The app secret comes from `DROPBOX_APP_SECRET`. To use another variable, give its name in `appSecretEnv`. Both are on the page of your app in the [Dropbox App Console](https://www.dropbox.com/developers/apps). `/2/check/app` tests them and always uses them. The guide of each call says `App Authentication` when it accepts this. Use either a token or the app in one call.

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

These calls can change or delete anything your token may touch. Never let a visitor choose the path.

## Function reference

| Function | Result |
| --- | --- |
| `download(path)` | The text of the file. It fails if there is none. |
| `downloadBytes(path)` | Any file as base64, up to 16 MiB. It fails if there is none. |
| `upload(path, body)` | `OK`. It replaces an older file with the same path and creates missing folders. |
| `deleteFile(path)` | `OK`. If the path is a folder, Dropbox deletes everything in it. |
| `listFolder(path)` | JSON text with the `name`, `path` and `type` of each entry. |
| `request(method, path, body)` | The reply of any path of Dropbox as text, or `OK` if it is empty. |
| `requestBytes(method, path, body)` | A file as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every input is a string. Every function returns a `string` and accepts options in braces at the end. Start each path with `/`. With an **App folder** app, `/` is the folder of the app.

| Option | Default | Use |
| --- | --- | --- |
| `tokenEnv` | `"DROPBOX_ACCESS_TOKEN"` | The variable with the access token. |
| `account` | None | Someone's [connected account](oauth.md), in place of `tokenEnv`. |
| `headers` | None | Extra headers for `upload`, `request`, `requestBytes` and `requestFull`. `upload` takes only a `Content-Type`. Never put a key here. |
| `maxRetries` | `0` | How many more times `request` tries a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit of `request` in milliseconds, up to 300,000. A server always stops after 4 seconds. |

## Limits

- `download` returns UTF-8 text up to 1 MiB, so an image fails there. For a photo or PDF, use base64 text and see [Send a file](stdlib.md#send-a-file). Dropbox finds the kind of a file by its name. Dropbox Paper documents fail.
- A list can hold up to 1 MiB of names and paths.
- `blasto:bunny` and `blasto:gdrive` share some of these names. Import each module in its own file.
- A call stops after 30 seconds in a program or Worker and after 4 seconds in a native server. A long list counts as one call.
- Blasto never tries a failed call again. One that ran out of time may still have changed a file.
- Blasto stays on version 0.21.0 of the `dropbox-sdk` package. It works with Rust 1.88. Requests travel through `reqwest`, the package that `blasto:http` uses, so every call has a time limit.

| Reason | What to check |
| --- | --- |
| `missing environment variable DROPBOX_ACCESS_TOKEN` | The variable is set where the program runs. |
| `Dropbox refused the token. It may have expired or lack a permission` | Turn on the permissions first, then generate a new token. |
| `use a path that starts with /, such as /menus/today.txt` | The path also has no `/` at the end. |
| `this path is a folder` | `download` needs a file. |
| `a folder or another file is in the way` | Choose another path. |
| `too many requests. Try again later` | Wait a moment before the next call. |

Reasons never include a path, a file or a token. Browser, CGI, assembly and non-desktop `--target` builds do not support these calls. See [where modules work](stdlib.md#where-modules-work).
