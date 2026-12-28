# RabbitMQ

**Source preview.** Your café sends each order to RabbitMQ, a program that keeps messages in line. The kitchen takes the next order when it is ready, so no order gets lost on a busy day.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

The same program runs on your computer and in a [Cloudflare Worker](#use-it-in-a-cloudflare-worker).

## Send an order and read it

RabbitMQ keeps messages in a **queue**, a line with a name such as `orders`. Save this program as `order.blasto`.

```text
import { publish, get } from "blasto:rabbitmq";

function main(): void {
    if (const sent = publish("orders", "Tea")) {
        console.log(sent);
    } else (const reason) {
        console.log(`Not sent: ${reason}`);
    }
    console.log(get("orders") ?? "no order");
}
```

```sh
target/release/blasto build order.blasto -o order
export RABBITMQ_URL='amqp://127.0.0.1:5672'
./order
```

It prints `OK` and then `Tea`. No AI is involved.

`publish` makes the queue if there is none. `OK` means that RabbitMQ has the message. `get` reads the oldest message and removes it from the queue. With no message, it gives the reason `no message is waiting`. Add `waitMs` to wait for one.

```text
get("orders", { waitMs: 2000 })
```

## Keep an order until the work is done

`get` removes the message at once. If your program stops halfway, that order is gone. Use `take` for work that must not get lost.

```text
if (const order = take("orders")) {
    console.log(order);
} else (const reason) {
    console.log(`No order: ${reason}`);
}
```

It returns the message with an `id`:

```json
{"id":"1","body":"Tea","redelivered":false,"exchange":"","routingKey":"orders","properties":{"deliveryMode":2}}
```

Give that `id` to one of these when you are done.

| Function | What happens to the order |
| --- | --- |
| `ack(id)` | The work is done. RabbitMQ removes it. |
| `requeue(id)` | It goes back in the queue. |
| `reject(id)` | RabbitMQ drops it, or passes it to the queue's dead letter exchange. |

If your program stops first, RabbitMQ offers the order again. So the same order can come twice. A program can hold up to 8 orders at a time. In a web server or a Worker, finish each order before the visit ends.

## Read several orders

```text
getMessages("orders", { limit: 10 })
readMessages("orders", { limit: 10 })
```

Both return a JSON list, with the oldest message first. `getMessages` removes the messages. `readMessages` only looks and leaves them in the queue. One call returns up to 1 MiB, and the rest stays in the queue. A message that is not text comes back as `bodyBase64`.

Send several at once with `publishMany`. Each one is text, or an object with `body` or `bodyBase64`, and `properties`.

```text
publishMany("orders", ["Tea", "Pie"])
```

Tell more about a message with `properties`. This one disappears after a minute if nobody takes it.

```text
publish("orders", "Tea", { properties: "{\"expiration\":\"60000\",\"headers\":{\"table\":4}}" })
```

If the connection breaks at the wrong moment, RabbitMQ may still have saved the message. The reason says so. Send it again only if a second copy does no harm.

## Send one message to several queues

An **exchange** passes messages on to queues. Here both the kitchen and the till hear about each order.

```text
createExchange("sales", "fanout")
createQueue("kitchen")
createQueue("till")
bindQueue("kitchen", "sales", "")
bindQueue("till", "sales", "")
publishTo("sales", "", "Tea")
```

A `fanout` exchange copies each message to every queue. A `direct` or `topic` exchange looks at the key, the second value of `publishTo`, and picks the queues that asked for it. If no queue takes the message, you get a reason and nothing is saved.

## Ask a question and wait for the answer

```text
ask("prices", "Tea", { waitMs: 2000 })
```

This puts `Tea` in the queue `prices` and returns the answer of the program that takes it. That program sends its answer to the queue named in `properties.replyTo`, as RabbitMQ's own examples do. The call `command("basic.publish", ...)` below can do that.

## Set up queues

```text
createQueue("orders", { settings: "{\"x-message-ttl\":60000}" })
describeQueue("orders")
emptyQueue("orders")
deleteQueue("orders")
```

`describeQueue` returns `{"queue":"orders","messages":2,"readers":1}`. A queue keeps the settings it was made with. Asking for others gives a reason.

A **stream** is a queue that keeps its messages after they are read. Make one with `{ settings: "{\"x-queue-type\":\"stream\"}" }`. Then choose where to start: `first`, `last`, or the number of a message in quotes.

```text
readMessages("diary", { offset: "first", limit: 10 })
```

## Sign in

Put the name, the password and the area in the address. RabbitMQ calls an area a virtual host. Without one, Blasto uses `/`.

```sh
export RABBITMQ_URL='amqps://sam:password@rabbit.example.com/cafe'
```

Away from your computer, the address must start with `amqps`, so the password stays private. Write special letters in a name or password as in a web address, such as `%40` for `@`. If your server takes access tokens, put the token in place of the password. If your company signs its own certificates, put the path to its certificate file in `SSL_CERT_FILE`.

Some servers know a program by a **client certificate** instead of a password. That is a file that says who your program is. Leave the name and password out of the address, and put the paths to the certificate and its private key in two variables.

```sh
export RABBITMQ_URL='amqps://rabbit.example.com/cafe'
export RABBITMQ_CERTIFICATE='/keys/kitchen.pem'
export RABBITMQ_CERTIFICATE_KEY='/keys/kitchen.key'
```

RabbitMQ needs its plugin `rabbitmq_auth_mechanism_ssl` for this, and a user with the name in the certificate. If the address has a name and password, Blasto shows the certificate and signs in with the password.

Each variable can hold the text of the file instead. If one PEM file holds both, `RABBITMQ_CERTIFICATE` is enough. The key must not have a password. The management API still needs a name and password.

This works in native programs. Cloudflare does not let a Worker show a certificate here, so a Worker returns a reason.

## Send any other command

`command` sends any command of RabbitMQ by its name, with its fields as JSON, and returns the answer. `commands` sends several in a row on the same connection.

```text
command("queue.delete", "{\"queue\":\"orders\",\"ifEmpty\":true}")
commands("[[\"tx.select\",{}],[\"basic.publish\",{\"routingKey\":\"orders\",\"body\":\"Tea\"}],[\"tx.commit\",{}]]")
```

The second line sends an order in a transaction, so it counts only after `tx.commit`. Names and fields are the ones in the [list of RabbitMQ commands](https://www.rabbitmq.com/amqp-0-9-1-reference), with a dot between the two parts of a name and a capital letter in place of a dash in a field. Blasto opens and closes the connection and the channel itself. Add `waitMs` to `commands` to collect messages that arrive afterwards.

## Manage the server

The management plugin of RabbitMQ is a web service for users, rules, counts and settings. Put its address in `RABBITMQ_API_URL`, such as `http://127.0.0.1:15672`. Blasto signs in with the name and password from `RABBITMQ_URL`.

```text
listQueues()
request("GET", "/api/overview", "")
request("PUT", "/api/vhosts/cafe", "{}")
```

`request` reaches every path in the [management guide](https://www.rabbitmq.com/docs/management#http-api).

## Use it in a Cloudflare Worker

Save the address in your Worker with `wrangler secret put RABBITMQ_URL`. A Worker that [runs your own program](worker.md#let-your-own-program-make-calls) must also pass it in `env`. One visit can make up to 20 calls, and each function counts as one.

A Worker trusts only certificates from a public authority. `SSL_CERT_FILE` has no effect there.

You can also set `RABBITMQ_REST_URL` to a small web service of your own that passes messages on. Blasto then sends `POST /queues/orders/publish` with the message, and `GET /queues/orders/get`. Only `publish` and `get` without options work this way.

## Function reference

| Function | Result |
| --- | --- |
| `publish(queue, message)` | `OK` when RabbitMQ has the message. |
| `publishMany(queue, messages)` | `OK` when RabbitMQ has every message. |
| `publishTo(exchange, key, message)` | `OK` when at least one queue has the message. |
| `get(queue)` | The text of the next message, or a reason if none is waiting. |
| `getMessages(queue)` | Messages with their details as a JSON list. Removes them. |
| `readMessages(queue)` | The same list. Leaves them in the queue. |
| `take(queue)` | One message with an `id`, as JSON. |
| `ack(id)`, `reject(id)` and `requeue(id)` | `OK` when RabbitMQ knows what to do with it. |
| `ask(queue, message)` | The text of the answer. |
| `createQueue(queue)` | `OK` when the queue exists. It survives a restart. |
| `describeQueue(queue)` | The number of waiting messages and readers, as JSON. |
| `emptyQueue(queue)` | `OK` when the waiting messages are gone. |
| `deleteQueue(queue)` | `OK` when the queue is gone. |
| `createExchange(exchange, kind)` | `OK` when the exchange exists. |
| `deleteExchange(exchange)` | `OK` when the exchange is gone. |
| `bindQueue(queue, exchange, key)` | `OK` when the queue gets messages with that key. |
| `unbindQueue(queue, exchange, key)` | `OK` when it no longer does. |
| `command(name, fields)` | The answer to any command as JSON, or `OK` if it has none. |
| `commands(steps)` | Every answer as a JSON list. |
| `listQueues()` | Every queue as a JSON list, from the management plugin. |
| `request(method, path, body)` | The reply of the management plugin as text, or `OK` if it is empty. |
| `requestBytes(method, path, body)` | The same reply as base64. |
| `requestFull(method, path, body)` | The status, the headers and the body as JSON, even if the service refused. |

Every function also takes `urlEnv`, the name of another variable for the address. `certificateEnv` and `certificateKeyEnv` do the same for your certificate and its key, except in the management functions. `restEnv` does the same for the web service of `publish` and `get`, and `apiEnv` for the management plugin.

`blasto test` stays offline.
