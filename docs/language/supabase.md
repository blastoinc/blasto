# Supabase

**Source preview.** Your café keeps the menu in Supabase, a hosted database with a web API. This program reads the menu and can add a row.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Read the menu

You need a Supabase project. Save this program as `menu.blasto`.

```text
import { select } from "blasto:supabase";

function main(): void {
    console.log(select("menu", "select=name,price"));
}
```

Build it. Then give it the project address and key, and run it.

```sh
target/release/blasto build menu.blasto -o menu
export SUPABASE_URL='https://your-project.supabase.co'
export SUPABASE_KEY='your-secret-or-publishable-key'
./menu
```

It prints the rows as JSON text. The first build downloads Rust packages and can take a few minutes. No AI is involved.

## Keep keys out of the code

Never write a key in a `.blasto` file. Name the environment variable instead.

```text
select("menu", "select=name", { tokenEnv: "CAFE_SUPABASE_KEY" })
```

The compiler rejects text that does not look like a variable name and does not repeat it.

New keys start with `sb_`. The older `anon` and `service_role` keys work too. A secret key can read and change every row, so keep it on a server.

## Change rows

```text
update("menu", "id=eq.1", "{\"price\":4}")
```

The middle text names the rows to change. `update` and `remove` refuse an empty one, since that would reach the whole table. Write a space as `%20`.

## Act for a signed-in person

A key can reach every row. To show people only their own orders, sign them in and pass their access token as `userToken`. Supabase then follows the [row rules](https://supabase.com/docs/guides/database/postgres/row-level-security) that you wrote for them.

```text
import { request, select } from "blasto:supabase";
import { get } from "blasto:json";

function orders(login: string): string {
    const session = request("POST", "/auth/v1/token?grant_type=password", login);
    const token = get(session, "/access_token");
    return select("orders", "select=drink", { userToken: token });
}
```

`login` is JSON such as `{"email":"sam@cafe.test","password":"..."}`. The call still sends your key, and the person's token decides which rows come back. Turn on row rules for each table first, or everyone sees every row.

A token lasts one hour unless you change that in Supabase. An empty or broken token stops the call, so it never falls back to the key alone.

## Plan for a failure

A call by itself stops the program when it fails. Add a backup after `??` or read the reason in an `else` block.

## Where it runs

This module works in native programs, native servers and Cloudflare Workers. For a local test, `SUPABASE_URL` may be `http://127.0.0.1` with a port.

## Reach the rest of Supabase

`request` sends any method, path and body to Supabase with the same key. Read the path in the service's own guide.

```text
request("GET", "/auth/v1/admin/users", "")
```

The method is `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. Use `""` when there is no body. `requestBytes` returns a file as base64, up to 16 MiB. A text reply can be up to 1 MiB. To send a file, see [Send a file](stdlib.md#send-a-file). `requestFull` also returns the status and the headers. See [Read the whole reply](stdlib.md#read-the-whole-reply).

This reaches sign-in, file storage, functions and stored procedures, such as `/rest/v1/rpc/close_day`.

## Function reference

| Function | Result |
| --- | --- |
| `select(table, query)` | Matching rows as JSON text. |
| `insert(table, row)` | The saved row. |
| `update(table, query, row)` | The changed rows. |
| `remove(table, query)` | `OK` when the rows are gone. |
| `request(method, path, body)` | The reply of any path of Supabase as text. |
| `requestBytes(method, path, body)` | A file as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every function returns a `string` and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `endpointEnv` | `"SUPABASE_URL"` | The variable with the project address. |
| `tokenEnv` | `"SUPABASE_KEY"` | The variable with the key. |
| `extraEnv` | `"SUPABASE_SCHEMA"` | The variable with the name of a schema. Leave it empty for `public`. |
| `userToken` | None | The access token of a signed-in person. It is text, not the name of a variable. |
| `headers` | None | Extra headers, such as `{ headers: { "X-Shop": "Main" } }`. Never put a key here. |
| `maxRetries` | `0` | How many more times to try a busy service, up to 10. A repeated request can act twice. |
| `timeoutMs` | `30000` | The time limit in milliseconds, up to 300,000. A server always stops after 4 seconds. |

`blasto test` never opens a connection. Every call fails with `the network is off in tests`.

Reasons never include a key or the text that you sent.
