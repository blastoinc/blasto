# Kafka

**Source preview.** Your café sends each order to Kafka, a program that keeps messages in line until another program is ready for them. The kitchen can then read the orders at its own speed.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

The same program runs on your computer and in a [Cloudflare Worker](#use-it-in-a-cloudflare-worker).

## Send an order and read it

Kafka keeps messages in **topics**. A topic is a named list, such as `orders`. Save this program as `order.blasto`.

```text
import { produce, consume } from "blasto:kafka";

function main(): void {
    if (const sent = produce("orders", "Tea")) {
        console.log(sent);
    } else (const reason) {
        console.log(`Not sent: ${reason}`);
    }
    console.log(consume("orders") ?? "[]");
}
```

```sh
target/release/blasto build order.blasto -o order
export KAFKA_BROKERS='127.0.0.1:9092'
./order
```

With a new topic, it prints `OK` and then `["Tea"]`. No AI is involved.

`KAFKA_BROKERS` can name several servers with commas between them. Blasto asks the first one that answers where everything is.

## Read each message once

Reading does not remove a message. Run the program again and `consume` returns every order from the start. Name a **group** so Kafka remembers how far you got.

```text
consume("orders", { group: "kitchen", limit: 10, waitMs: 2000 })
```

This returns up to 10 new orders and saves the place of `kitchen` for next time. If there are none, it waits up to two seconds. The place is saved before your program does anything with the orders. If it stops halfway, move the group back with `saveOffset`.

Let one program at a time use `consume` for a group. Two that read at once can get the same messages. To share the work, use `joinGroup`.

## Share the work between programs

**Source preview.** On a busy day, one kitchen screen is not enough. Start the same program twice, and Kafka gives each one its own part of the orders.

```text
const reader = joinGroup("kitchen", ["orders"], { limit: 10, waitMs: 2000 });
console.log(next(reader));
console.log(done(reader));
close(reader);
```

`next` returns up to 10 new orders as a JSON list, such as `["Tea","Pie"]`. An empty list, `[]`, means that nothing new came in time. Call `done` once your program has dealt with them. If it stops before that, the orders come again, here or in another program. So an order is never lost, but it can come twice.

When a program joins, leaves or stops, Kafka shares the orders out again. `next` takes care of that. If another program got your orders in the meantime, `done` says so and saves nothing.

- Kafka gives out whole partitions. A topic with three partitions can keep three programs busy. A fourth one waits.
- Ask for more within 45 seconds. A program that takes longer loses its share. Allow more time with `workMs`.
- Call `close` at the end. Without it, the others wait until that time has passed.
- `nextFull` returns each message with its topic, partition, offset, time, key and headers. Use it for messages that are not text.

Programs in other languages can join the same group if they share by `range`. Kafka's own Java program does that by itself.

This works in native programs and Workers. It suits a program that keeps running. A Worker joins and leaves again with each visit, so `consume` is simpler there. If a visit fails, its place in the group is free again after `workMs`.

## See where a message is

A topic is split into numbered parts, called **partitions**. Within one partition, each message has a number, its **offset**, that counts up from 0. `readMessages` shows both, and never saves a place.

```text
readMessages("orders", { partition: 0, offset: "42", limit: 5 })
```

```json
[{"partition":0,"offset":42,"timestamp":1767225600000,"key":null,"value":"Tea","headers":{}}]
```

Write an offset in quotes, because it can grow larger than a Blasto number. A key or value that is not text comes back as `keyBase64` or `valueBase64`. `consume` gives a reason for such a message instead.

One call returns at most 1 MiB. Read the rest with another call and the same group, or with a higher offset.

## Keep orders from one person in line

Kafka keeps the order of messages inside one partition. Messages with the same `key` always go to the same partition, the one that Kafka's own Java program would pick.

```text
produce("orders", "Tea", { key: "table-4", headers: "{\"shop\":\"north\"}" })
```

Send several at once with `produceMany`. Each one is text, or an object with `value`, `key`, `headers`, `partition` or `timestamp`.

```text
produceMany("orders", ["Tea", "Pie"])
produceMany("orders", "[{\"key\":\"table-4\",\"value\":\"Cake\"}]")
```

The answer tells where each one was saved, such as `[{"partition":0,"offset":1},{"partition":0,"offset":2}]`.

Long orders with words that repeat can be made smaller. They then travel faster and take less room on Kafka's disk.

```text
produceMany("orders", ["Tea", "Pie"], { compress: true })
```

You read them as usual. Any Kafka program can open them, because this is the common gzip form. Messages that would not get smaller are sent as they are.

If other programs on your server expect another form, name it with `compressAs`. It can be `gzip`, `snappy`, `lz4` or `zstd`.

```text
produceMany("orders", ["Tea", "Pie"], { compressAs: "zstd" })
```

If a call runs out of time, Kafka may still have saved the message. The reason says so. Send it again only if a second copy does no harm.

## Set up topics and groups

```text
createTopic("orders", { partitions: 3, copies: 2 })
setSetting("orders", "retention.ms", "86400000")
saveOffset("kitchen", "orders", "0", { partition: 0 })
```

The first line makes a topic in three partitions, each kept on two servers. The second keeps orders for one day. The third lets the kitchen read partition 0 from the start again. Kafka can need a moment before a new partition answers. Blasto asks again for about two seconds.

## Sign in

Put the user name and password in `KAFKA_USER` and `KAFKA_PASSWORD`. Without them, Blasto does not sign in.

| Your server | What to write |
| --- | --- |
| On your own computer, without encryption | `127.0.0.1:9092` |
| Away from your computer, with a password | `kafka.example.com:9092`. Blasto turns on encryption by itself. |
| Encrypted, without a password | `kafka+ssl://kafka.example.com:9093` |

Blasto never sends a password or token to another computer without encryption. It uses SCRAM if the server offers it, which proves the password without sending it. The other choice is PLAIN, which many hosted services use. If your company signs its own certificates, put the path to its certificate file in `SSL_CERT_FILE`.

Some services want an access token. Name its variable with `accessTokenEnv`. Blasto does not renew a token.

```text
consume("orders", { accessTokenEnv: "KAFKA_TOKEN" })
```

Some servers let in only programs that they know by a **client certificate**. That is a file that says who your program is. Put the paths to the certificate and its private key in two variables. No password is needed.

```sh
export KAFKA_CERTIFICATE='/keys/kitchen.pem'
export KAFKA_CERTIFICATE_KEY='/keys/kitchen.key'
```

Each variable can hold the text of the file instead. If one PEM file holds both, `KAFKA_CERTIFICATE` is enough. The key must not have a password. Blasto always encrypts such a connection.

This works in native programs. Cloudflare does not let a Worker show a certificate here, so a Worker returns a reason.

### Use an AWS key

**Source preview.** Amazon runs Kafka for you under the name **Amazon MSK**. It can let in programs by their AWS key, so there is no extra password to keep. Name the variable that holds your region with `awsRegionEnv`.

```sh
export KAFKA_BROKERS='b-1.cafe.example.kafka.us-east-1.amazonaws.com:9098'
export AWS_REGION='us-east-1'
export AWS_ACCESS_KEY_ID='your key ID'
export AWS_SECRET_ACCESS_KEY='your secret key'
```

```text
consume("orders", { awsRegionEnv: "AWS_REGION" })
```

Use port 9098 inside AWS and 9198 from the internet. Add `AWS_SESSION_TOKEN` for a short-lived key. Blasto signs in again for each call and never sends the secret key. It reads the key only from these variables, not from the role of an AWS server. This works in native programs and Workers.

## Send any other request

Kafka knows more requests than this page lists. `command` sends any of them by its name, with its fields as JSON, and returns the whole reply.

```text
command("DescribeCluster", "{}")
command("DeleteRecords", "{\"timeoutMs\":5000,\"topics\":[{\"name\":\"orders\",\"partitions\":[{\"partitionIndex\":0,\"offset\":10}]}]}")
```

The second line removes the first ten orders from partition 0. Names and fields are the ones in the [Kafka protocol guide](https://kafka.apache.org/protocol.html), with a small first letter for fields. Blasto picks the newest version that your server knows and finds the server that must answer. Choose one yourself with `server`.

The reply can hold an `errorCode`. A code of 0 means that it worked. `command` returns the other codes as part of the reply, so check them.

## Use it in a Cloudflare Worker

Save the variables in your Worker, with `wrangler secret put KAFKA_PASSWORD` for the password. A Worker that [runs your own program](worker.md#let-your-own-program-make-calls) must also pass them in `env`.

One visit can make up to 20 calls. Each function counts as one, no matter how many Kafka servers it asks.

Kafka answers with the addresses of its servers, so the Worker must be able to reach each of those. A Worker trusts only certificates from a public authority. `SSL_CERT_FILE` has no effect there.

You can also set `KAFKA_REST_URL` to a small web service of your own that passes messages on. Blasto then sends `POST /produce` and `POST /consume` with a JSON `topic` and `message`. Only `produce` and `consume` without options work this way.

## Function reference

| Function | Result |
| --- | --- |
| `produce(topic, message)` | `OK` when Kafka has saved the message. |
| `produceMany(topic, messages)` | The partition and offset of each message as a JSON list. |
| `consume(topic)` | The text of the messages as a JSON list. Leaves out messages without a value. |
| `readMessages(topic)` | Messages with their partition, offset, time, key and headers as a JSON list. |
| `listTopics()` | The names of the topics as a JSON list. |
| `describeTopic(topic)` | Each partition with its first and next offset, its leading server and the servers with a copy. |
| `createTopic(topic)` | `OK` when the topic exists. |
| `deleteTopic(topic)` | `OK` when the topic and its messages are deleted. |
| `setPartitions(topic, count)` | `OK` when the topic has that many partitions. The number can only grow. |
| `getSettings(topic)` | The settings of a topic as a JSON object. |
| `setSetting(topic, name, value)` | `OK` when the setting has changed. An empty value goes back to the usual one. |
| `listGroups()` | The names of the groups as a JSON list. |
| `getOffsets(group)` | The next offset of a group in each partition as a JSON list. |
| `saveOffset(group, topic, offset)` | `OK` when the group starts there next time. It uses partition 0 unless you add `partition`. |
| `deleteGroup(group)` | `OK` when Kafka has forgotten the group. |
| `joinGroup(group, topics)` | A reader for `next`, `nextFull`, `done` and `close`. |
| `next(reader)` | The text of the next messages as a JSON list. |
| `nextFull(reader)` | The next messages with their topic, partition, offset, time, key and headers. |
| `done(reader)` | `OK` when Kafka has saved that the messages up to here are done. |
| `close(reader)` | `OK`. The other programs of the group take over. |
| `command(name, fields)` | The whole reply to any request as JSON. |

`produce` and `produceMany` also take `compress: true` or `compressAs`. For the `Produce` request of `command`, write `records` as `{"compress":true,"messages":["Tea"]}`, or name the form as in `{"compress":"lz4","messages":["Tea"]}`.

Every function also takes these options.

| Option | Use |
| --- | --- |
| `urlEnv` | Another variable for the servers, in place of `KAFKA_BROKERS`. |
| `userEnv` and `passwordEnv` | Other variables for the user name and password. |
| `accessTokenEnv` | The variable with an access token. |
| `awsRegionEnv` | The variable with the AWS region, to sign in to Amazon MSK with your AWS key. |
| `certificateEnv` and `certificateKeyEnv` | Other variables for your own certificate and its key. |
| `restEnv` | Another variable for the web service, in place of `KAFKA_REST_URL`. |

`blasto test` stays offline.
