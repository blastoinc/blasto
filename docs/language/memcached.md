# Memcached

**Source preview.** Your café's price list takes a few seconds to put together. Do the work once, keep the answer for a minute and hand it to everyone who asks. Memcached is a server that holds text for a short time, each piece under a name called a key.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Keep a price list

You need a Memcached server. You can [install one on your computer](https://docs.memcached.org/serverguide/). Save this program as `prices.blasto`.

```text
import { get, set } from "blasto:memcached";

function main(): void {
    set("prices", "Tea 3, Cake 5", { ttlSeconds: 60 });
    console.log(get("prices"));
}
```

Build it. Then tell it where Memcached is and run it.

```sh
target/release/blasto build prices.blasto -o prices
export MEMCACHED_URL='memcache://127.0.0.1:11211'
./prices
```

It prints the list.

```text
Tea 3, Cake 5
```

`ttlSeconds` says how many seconds to keep the text. After a minute, the key is gone. Without it, Memcached keeps the text for as long as it has room.

No AI is involved.

## Plan for a missing value

**Memcached can forget anything at any time.** It clears old values when it needs room and loses everything when it restarts. Keep the real data somewhere else, such as a [database](sql.md).

A call by itself stops the program when it fails. `get` fails when nothing is saved under the key. Add a backup after `??` or read the reason in an `else` block.

```text
if (const saved = get("prices")) {
    console.log(saved);
} else (const reason) {
    console.log(reason);
}
```

For a missing key, the reason is `no value is saved for this key`.

`blasto test` never opens a connection. Every call fails with `the network is off in tests`, so you can test your backup.

## Count visits

`incr` adds one and returns the new number. A key that does not exist yet starts at `1`.

```text
const visits = incr("visits");
```

`decr` takes one away. It stops at `0`, and it fails if the key does not exist. Both accept `amount` to count in bigger steps.

```text
incr("visits", { amount: 5 })
```

Memcached can forget a count too. Use [`blasto:redis`](redis.md#count-visits) or a database for a number you need to keep.

## Read several keys at once

`getMany` asks for up to 100 keys in one call. It returns a JSON object and leaves out keys without a value.

```text
console.log(getMany(["tea", "cake"]));
```

If only the price of tea is saved, it prints this.

```text
{"tea":"3"}
```

## Change a value without losing someone else's change

Two programs may read the same list and both save a new one. The second would wipe out the change of the first. `gets` returns the value with a version number, and `cas` saves only if that version is still the newest. The names come from Memcached. `cas` is short for "check and set".

```text
import { gets, cas } from "blasto:memcached";
import { get as field } from "blasto:json";

function main(): void {
    const saved = gets("prices");
    const version = field(saved, "/version");
    console.log(cas("prices", "Tea 4, Cake 5", version) ?? "Someone else was faster");
}
```

If another program changed the value, the reason is `another program changed this value`. Read it again and try once more.

## Keep the address out of the code

Blasto reads the address from the `MEMCACHED_URL` environment variable. To use another variable, give its name.

```text
get("prices", { urlEnv: "CAFE_CACHE_URL" })
```

The compiler rejects an address in that spot and does not repeat it in the error.

An address looks like `memcache://127.0.0.1:11211`. If you leave out the port, Blasto uses `11211`. If your server needs a name and password, write `memcache://name:password@127.0.0.1:11211`. In a name or password, write `%40` for `@`, `%3A` for `:` and `%2F` for `/`.

Memcached has two ways to sign in. Most servers with a password expect the older one, and Blasto uses it. If yours was started with a password file, add `?protocol=ascii` to the end of the address.

A plain `memcache://` address is not encrypted. Anyone on the network between your program and the server could read it. Use it for a server on the same computer or a private network. Write `memcache+tls://cache.example.com:11211` for a server that accepts encrypted connections. Blasto checks its certificate and stops if it cannot trust it. If your company makes its own certificates, a native program can read them from the file named by `SSL_CERT_FILE`.

## Save a picture

`setBytes` saves any file, and `getBytes` reads it back. Both use base64, which writes a file as plain letters and numbers.

```text
import { readBytes } from "blasto:fs";
import { setBytes } from "blasto:memcached";

function main(): void {
    const photo = readBytes("tea.png");
    console.log(setBytes("photo", Bytes.toBase64(photo)));
}
```

It prints `OK`.

## Send any other command

The functions above cover everyday work. `command` sends any [command of Memcached](https://docs.memcached.org/protocols/basic/), including the newer ones that start with `m`. Give its name and then a list of words. A value to save comes last.

```text
import { command } from "blasto:memcached";

function main(): void {
    command("ms", ["tea", "T60"], "Mint tea");
    console.log(command("mg", ["tea", "v", "t"]));
}
```

`ms` saves the text for 60 seconds. `mg` asks for the value (`v`) and the seconds it has left (`t`).

```text
{"reply":"VA","words":["t60"],"value":"Mint tea"}
```

Leave out the size of the value. Blasto counts it and puts it in the right place.

The reply is a JSON object.

| Field | What it holds |
| --- | --- |
| `reply` | The first word of the answer, such as `HD`, `EN` or `STORED`. It is empty if you used the flag `q` and Memcached had nothing to say. |
| `words` | The other words of the answer. |
| `value` | The saved text, if `mg` or `ma` returned one. |
| `valueBase64` | The same as base64, if the value is not text. |
| `values` | A list for `get`, `gets`, `gat` and `gats`, with `key`, `flags`, `value` and sometimes `version`. |
| `lines` | The lines of a longer answer, such as the one from `stats`. |

An answer such as `NOT_FOUND` or `EN` is a normal reply here, not a failure. To save a file, add `{ base64: true }` and give the value as base64 text.

`watch` and `quit` do not work here, and neither does the word `noreply`.

If your server uses the older way to sign in, `command` knows only the everyday names: `get`, `gets`, `gat`, `gats`, `set`, `add`, `replace`, `append`, `prepend`, `cas`, `delete`, `incr`, `decr`, `touch`, `flush_all`, `stats`, `version` and `mn`. The replies look the same. For any other name, the reason tells you what to try.

**Some commands change the whole server.** `flush_all` removes every value and `shutdown` stops it.

## Where it runs

The same program runs in a native program, a native server and a Cloudflare Worker. In a Worker, save the address as a secret.

```sh
npx wrangler secret put MEMCACHED_URL
```

A Worker needs an address that starts with `memcache+tls://` and a server that it can reach over the internet. It uses a plain address only for a server on your own computer while you test. All calls of one run share one connection.

A Worker can also use [`blasto:redis`](redis.md#use-it-in-a-cloudflare-worker), which saves text in Redis or in Workers KV.

Browser, CGI, assembly and non-desktop `--target` builds do not support these calls. See [where modules work](stdlib.md#where-modules-work).

## Function reference

| Function | Result |
| --- | --- |
| `get(key)` | The saved text. It fails if there is none. |
| `getMany(keys)` | A JSON object with the value of each key that has one. |
| `getAndTouch(key)` | The saved text. It also gives the key a new time limit. |
| `set(key, value)` | `OK`. It replaces any older value. |
| `add(key, value)` | `OK`. It fails if the key already has a value. |
| `replace(key, value)` | `OK`. It fails if the key has no value. |
| `append(key, value)` | `OK`. It puts text after the saved value. |
| `prepend(key, value)` | `OK`. It puts text before the saved value. |
| `del(key)` | How many keys were removed, `0` or `1`. |
| `incr(key)` | The new number, such as `2`. |
| `decr(key)` | The new number. It never goes below `0`. |
| `touch(key)` | `OK`. It gives a saved value a new time limit. |
| `gets(key)` | A JSON object with the `value` and its `version`. |
| `cas(key, value, version)` | `OK`. It fails if the value changed since that version. |
| `getBytes(key)` | A saved file as base64 text. |
| `setBytes(key, valueBase64)` | `OK`. It saves a file that comes as base64 text. |
| `command(name, words?, value?)` | The reply to any command as a JSON object. |
| `flush()` | `OK`. **It removes every value on the server.** |
| `stats(group?)` | Facts about the server as a JSON object. A group can be `items`, `slabs` or `settings`. |
| `version()` | The version of the server, such as `1.6.24`. |

Every input is a string, except the lists of keys and words. Every function returns a `string`, including the counts, and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `urlEnv` | `"MEMCACHED_URL"` | The variable with the address. |
| `ttlSeconds` | None | How many seconds to keep the value, as a `u32` from `1` to `2592000`. That is 30 days. For `set`, `setBytes`, `add`, `replace`, `cas`, `touch` and `getAndTouch`. |
| `amount` | `1` | How much to add or take away, as a `u32`. For `incr` and `decr`. |
| `base64` | `false` | `true` if the value is a file as base64 text. For `command`. |

## Limits

- A key can hold up to 250 bytes. It cannot contain spaces.
- A value can hold up to 1 MiB. Most servers are set to stop a little below that.
- `touch` and `getAndTouch` without `ttlSeconds` remove the time limit.
- `incr` and `decr` need a whole number. They fail if the key holds other text.
- After `decr`, `get` can return a number with a space at the end, such as `9 ` after `10`. Memcached keeps the old length.
- A reply can hold up to 1 MiB. The words of a command can hold up to 32 KiB.
- In a Worker, each function counts as one of the 20 outside calls of a run.
- `blasto:http` and `blasto:redis` also have a `get`. Import each one in its own file.
- A call stops after 30 seconds in a native program or a Worker and after 4 seconds in a native server.
- Blasto never tries a failed call again. One that ran out of time may still have changed the value.

| Reason | What to check |
| --- | --- |
| `missing environment variable NAME` | The variable is set where the program runs. |
| `environment variable NAME must look like …` | The start of the address and anything after the port. |
| `could not make a safe connection to the cache` | The name in the address matches the certificate, and the server accepts encrypted connections. |
| `use memcache+tls:// for a server away from this computer, so the values stay private` | A Worker needs an encrypted connection. |
| `could not connect to the cache` | Memcached is running and the address is right. |
| `the cache refused the user name or password` | The user name and password. Try the address with and without `?protocol=ascii`. |
| `the cache needs a user name and password` | Add them to the address. |
| `this key already has a value` | Use `set` or `replace` to change it. |
| `another program changed this value` | Read it with `gets` and try again. |
| `the value is too large for this cache` | Save less text or raise the limit on the server. |
| `the cache does not know this command, or it needs more words` | The name and the words of `command`, and the version of the server. |
| `the saved value is not a whole number` | Remove the key or count under another one. |

Reasons never include the address, a key or a value.
