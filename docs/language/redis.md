# Redis

**Source preview.** Your café shows a drink of the day. Save it once, and every program that needs it can read it in an instant. Redis keeps small pieces of text like this, each under a name called a key.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Save the drink of the day

You need a Redis server. You can [install one on your computer](https://redis.io/docs/latest/operate/oss_and_stack/install/). Save this program as `drink.blasto`.

```text
import { get, set } from "blasto:redis";

function main(): void {
    set("drink", "Mint tea");
    console.log(get("drink"));
}
```

Build it. Then tell it where Redis is and run it.

```sh
target/release/blasto build drink.blasto -o drink
export REDIS_URL='redis://127.0.0.1:6379'
./drink
```

It prints the drink.

```text
Mint tea
```

The first build downloads Rust packages and can take a few minutes. No AI is involved.

## Let a value run out

The drink changes every day, so yesterday's answer should not stay. Give `ttlSeconds` to say how many seconds to keep it. TTL is short for "time to live".

```text
set("drink", "Mint tea", { ttlSeconds: 3600 });
```

After an hour, the key is gone. Without `ttlSeconds`, Redis keeps the value until you change or remove it. `set` and `setBytes` accept this option.

## Count visits

`incr` adds one and returns the new number. A key that does not exist yet starts at `1`.

```text
const visits = incr("visits");
```

Two programs can count at the same moment and neither visit is lost. A Cloudflare Worker needs a [Redis address](#use-it-in-a-cloudflare-worker) to count.

## Use the rest of Redis

Redis can do much more, such as keep a whole menu under one key. `command` sends any [Redis command](https://redis.io/docs/latest/commands/). Give the name first and then its values in a list.

```text
command("HSET", ["menu", "tea", 3]);
console.log(command("HGETALL", ["menu"]));
```

It prints each name and its value.

```text
["tea","3"]
```

One piece of text or one number comes back as it is. A list comes back as JSON, with `null` where nothing is saved. If the whole reply is empty, the call fails with `no value is saved for this key`.

Each value travels on its own, so text from a visitor can never start another command. Never let a visitor choose the command itself. It can read or remove everything in this Redis.

## Do two things together

Count a visit and let the count run out after a minute. `transaction` runs both, and no other program can change a value in between.

```text
transaction(`[["INCR", "visits"], ["EXPIRE", "visits", 60]]`)
```

It returns the replies as a JSON list, such as `[1,1]`. If Redis does not know one of the commands, none of them runs. If one fails later because of the value it finds, the others still take effect.

## Save a photo

`set` keeps text. A photo or another file is not text, so `setBytes` takes it as base64, which writes any file with ordinary letters. `getBytes` gives it back the same way.

```text
const photo = readBytes("menu.jpg");
setBytes("photo", Bytes.toBase64(photo));
const saved = getBytes("photo");
```

[`readBytes`](core-modules.md#files-and-folders) comes from `blasto:fs`. The file in Redis is the photo itself, so other programs can read it.

For other commands, set `base64` to `true`. Every text in the list is then a file as base64, and every saved value in the reply comes back as base64. The command name and numbers stay as they are. Encode a key with `base64Encode` from [`blasto:crypto`](crypto.md).

```text
command("GETRANGE", [base64Encode("photo"), 0, 99], { base64: true })
```

## Wait for an order

The kitchen wants to hear about each order as it comes in. One program publishes a message on a channel, which is a name that both programs know. Every program that listens to the channel gets it.

Save this program as `kitchen.blasto`.

```text
import { subscribe, next, close } from "blasto:redis";

function main(): void {
    const orders = subscribe(["orders"]);
    console.log(next(orders));
    close(orders);
}
```

Build it and start it in one window. In another window, publish an order. Any program can also do this with `command("PUBLISH", ["orders", "Mint tea"])`.

```sh
redis-cli PUBLISH orders "Mint tea"
```

The kitchen prints it.

```text
Mint tea
```

`next` waits up to 30 seconds and then fails with `no message came in time`. The subscription stays open, so you can call `next` again. Set another time with `timeoutMs`.

To listen to many channels at once, give more names, or use `pattern` with a `*`. `nextFull` also tells you which channel a message came from.

```text
const line = subscribe(["orders.*"], { pattern: true });
console.log(nextFull(line));
```

```text
{"channel":"orders.3","pattern":"orders.*","type":"text","text":"Mint tea"}
```

If the message is a file, `next` fails and keeps it for `nextFull`. The type is then `bytes`, with the file in `base64`.

Redis does not keep these messages. A program that is not listening misses them. If every order matters, save them in a list or a stream with `command`.

A connection can break off, for example when the server restarts. Set `reconnect` to `true` for a program that runs all day. It then subscribes again by itself while `next` waits. Orders that came in between are lost.

```text
const orders = subscribe(["orders"], { reconnect: true });
```

## Use a Redis Cluster

A big shop can spread its keys over several Redis servers that work together. This is called a Redis Cluster. Put the address of any one of them in `REDIS_URL`. Blasto asks there first, and that server says who holds the key. Blasto remembers the answer for later calls.

Give more addresses with commas between them, so your program still starts while one server is away. A Worker and a native program use the first one that answers.

```sh
export REDIS_URL='rediss://:password@one.example.com:6379,rediss://:password@two.example.com:6379'
```

`transaction`, and a command with several keys, need all their keys on one server. Put the same word in braces in each key, and Redis keeps them together.

```text
transaction(`[["INCR", "{tea}sold"], ["DECR", "{tea}left"]]`)
```

A command without a key, such as `DBSIZE` or `SCAN`, reaches only the server in the address. To ask each server, give each one its own variable and use `urlEnv`.

Ordinary channels work across the whole cluster. A sharded channel stays on one server, which is faster for a busy shop. Listen with `sharded` and publish with `SPUBLISH`. It needs Redis 7.

```text
const orders = subscribe(["orders"], { sharded: true, reconnect: true });
command("SPUBLISH", ["orders", "Mint tea"]);
```

A cluster can move a sharded channel to another server. That ends the subscription, unless you set `reconnect`.

## Plan for a missing value

A call by itself stops the program when it fails. `get` fails when nothing is saved under the key. Add a backup after `??` or read the reason in an `else` block.

```text
const drink = get("drink") ?? "Water";

if (const saved = get("drink")) {
    console.log(saved);
} else (const reason) {
    console.log(reason);
}
```

For a missing key, the reason is `no value is saved for this key`.

`blasto test` never opens a connection. Every call fails with `the network is off in tests`, so you can test your backup.

## Keep the address out of the code

A Redis address often holds a password. Blasto reads it from the `REDIS_URL` environment variable. To use another variable, give its name.

```text
get("drink", { urlEnv: "CAFE_REDIS_URL" })
```

The compiler rejects an address in that spot and does not repeat it in the error. Start the address with `rediss://`, with two letters s, to use a secure connection. Use it whenever Redis runs on another computer.

## Use it in a Cloudflare Worker

A Worker can use the same Redis server or Cloudflare's own store.

**With Redis:** Save the address as a secret named `REDIS_URL`. Every function on this page then works. The server must accept connections from the internet, so use a `rediss://` address with a password.

```sh
npx wrangler secret put REDIS_URL
```

**With Workers KV:** KV is Cloudflare's own store for keys and text. Without an address, `get`, `set`, `del`, `exists`, `getBytes` and `setBytes` use KV. The two stores do not share data. The rest of this section is about KV.

This route shows the drink.

```text
import { get } from "blasto:redis";

@GET("/drink")
function drink(): string {
    return get("drink") ?? "Water";
}

function main(): void {
    console.log(drink());
}
```

Build the Worker.

```sh
target/release/blasto build drink.blasto --emit=worker --release -o drink-worker
```

Then add your KV namespace to `wrangler.jsonc` in the `drink-worker` folder. A namespace is one named store. Cloudflare explains how to [create a namespace](https://developers.cloudflare.com/kv/get-started/) and find its ID.

```json
"kv_namespaces": [
  { "binding": "CACHE", "id": "your-namespace-id" }
]
```

If you choose another binding name, such as `KV`, give it to the call. The name goes in the code because it is not a secret.

```text
get("drink", { binding: "KV" })
```

A call that names a `binding` uses KV even if the Worker has an address. You can set `urlEnv` and `binding` in the same call. A native program uses the first and a Worker uses the second.

KV behaves differently from Redis in a few ways.

- `incr`, `command`, `transaction` and `subscribe` need Redis. KV cannot add one safely, because two visits at the same moment could save the same number.
- A change can take 60 seconds or more to reach every place in the world. Until then, some visitors see the old value or no value.
- `ttlSeconds` must be `60` or more.
- KV allows one write to the same key each second. A faster one can fail.

One visit can make up to 20 calls. `subscribe` counts as one. Waiting for a message does not count. See [how a Worker makes calls](http.md#use-it-in-a-cloudflare-worker).

Your route is public. Return only what every visitor may see. Browsers and search engines can open a GET address at any time, so do not save or remove anything important there.

## Function reference

| Function | Result |
| --- | --- |
| `get(key)` | The saved text. It fails if there is none. |
| `set(key, value)` | `OK`. It replaces any older value. |
| `del(key)` | How many keys were removed, `0` or `1`. |
| `exists(key)` | `1` if the key has a value and `0` if not. |
| `incr(key)` | The new number, such as `2`. |
| `command(name, values?)` | The reply of any Redis command. A list comes back as JSON. |
| `transaction(commands)` | The replies of several commands as a JSON list. |
| `getBytes(key)` | The saved file as base64. |
| `setBytes(key, valueBase64)` | `OK`. It saves the file, not the base64. |
| `subscribe(channels)` | A value that stands for the subscription. |
| `next(subscription)` | The text of the next message. |
| `nextFull(subscription)` | The next message of any kind, as JSON with its channel. |
| `close(subscription)` | `OK`. It stops listening. |

Every input is a string, except the list of values or channels. Every function returns a `string`, including the counts, and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `urlEnv` | `"REDIS_URL"` | The variable with the address. |
| `binding` | `"CACHE"` | The name of the KV binding. Workers only. Only for `get`, `set`, `del`, `exists`, `getBytes` and `setBytes`. |
| `ttlSeconds` | None | How many seconds to keep the value, as a `u32`. For `set` and `setBytes`. |
| `base64` | `false` | Texts and saved values are files as base64. For `command` and `transaction`. |
| `pattern` | `false` | Read each channel as a pattern, such as `orders.*`. For `subscribe`. |
| `timeoutMs` | `30000` | How long `next` waits, from 1 to 600000 milliseconds. For `subscribe`. |
| `reconnect` | `false` | Subscribe again when the connection breaks off. For `subscribe`. |
| `sharded` | `false` | Listen to sharded channels. For `subscribe`. |

## Limits

- A key can hold up to 512 bytes and a value up to 1 MiB.
- `get` returns text. For a file, use `getBytes`. `get` cannot read a Redis list, set or hash. Use `command` for those.
- A command and its reply can hold up to 1 MiB each.
- A program can keep 8 subscriptions open, each with up to 100 channels. A web route closes them when it ends, and waits at most 4 seconds in a native server.
- Without `reconnect`, a subscription does not connect again by itself. After `the connection to the cache broke off`, call `subscribe` again. A wrong password also ends one with `reconnect`.
- `command` refuses commands that would change the connection for later calls, such as `SELECT` and `CLIENT`. Put a database number at the end of the address, such as `redis://127.0.0.1:6379/2`.
- In a cluster, Blasto always asks the server that holds the key. It does not read from copies.
- `incr` needs a whole number. It fails if the key holds other text.
- `blasto:http` and `blasto:memcached` also have a `get`. Import each one in its own file.
- A call stops after 30 seconds in a native program or a Worker and after 4 seconds in a native server.
- Blasto never tries a failed call again. One that ran out of time may still have changed the value.

| Reason | What to check |
| --- | --- |
| `missing environment variable NAME` | The variable is set where the program runs. |
| `environment variable NAME must start with redis:// or rediss://` | The start of the address. |
| `missing KV binding NAME` | `wrangler.jsonc` lists a KV namespace with that binding name. |
| `no message came in time` | Nothing was published. Call `next` again or set a longer `timeoutMs`. |
| `the connection to the cache broke off` | Call `subscribe` again, or set `reconnect`. |
| `a cluster can only use these names together ...` | Put the same word in braces in each key or channel. |
| `the cluster is moving these keys. Try again` | Wait a moment. Nothing was changed. |
| `the cluster is not ready. Try again` | Every server of the cluster is running. |
| `this message is a file, not text ...` | Read it with `nextFull`. |
| `the saved value is not UTF-8 text` | Read it with `getBytes`. |
| `write every text in the list as base64 ...` | Encode each text, also the key. |
| `could not connect to the cache` | Redis is running and the address is right. |
| `the cache refused the user name or password` | The user name and password in the address. |
| `the key holds a list or another kind of value` | Another program uses this key. Choose a new one. |
| `the saved value is not a whole number or is too large to count` | Remove the key or count under another one. |
| `the cache does not know this command` | The spelling, and whether your server has this command. |
| `this command needs more or fewer values` | The values in the list. |
| `write the values as a list of text and numbers ...` | The list has only text and numbers. |
| `the reply is not text that Blasto can read` | The command returns bytes, or the address belongs to another kind of server. |
| `the cache rejected the request with code ...` | Look up the code in the Redis guide. KV gives no code. |

Reasons never include the address, a key or a value. Browser, CGI, assembly and non-desktop `--target` builds do not support these calls. See [where modules work](stdlib.md#where-modules-work).
