# MongoDB

**Source preview.** Your café takes orders, and each order looks a little different. MongoDB saves each one as a document, which is a small bundle of named values. This program saves an order and finds it again.

These functions are not in a published release yet. [Build Blasto from source](https://github.com/blastoinc/blasto#install-from-source) and use `target/release/blasto`.

## Save an order

You need a MongoDB database. You can [install one on your computer](https://www.mongodb.com/docs/manual/installation/). Save this program as `orders.blasto`.

```text
import { findOne, insertOne } from "blasto:mongodb";

function main(): void {
    const id = insertOne("orders", `{"_id":"order-1","item":"Tea","count":2}`);
    console.log(id);
    console.log(findOne("orders", `{"item":"Tea"}`));
}
```

Build it. Then tell it where the database is and run it.

```sh
target/release/blasto build orders.blasto -o orders
export MONGODB_URI='mongodb://127.0.0.1:27017'
export MONGODB_DATABASE='cafe'
./orders
```

On an empty database, it prints the ID and the order.

```text
order-1
{"_id":"order-1","item":"Tea","count":2}
```

`orders` is a collection, which is a group of documents. MongoDB creates it when you save the first one. Run the program again and it stops, because `order-1` is already taken. Leave out `_id` and MongoDB picks a new ID each time.

The first build downloads Rust packages and can take a few minutes. No AI is involved.

## Keep the address out of the code

A MongoDB address often holds a password. Blasto reads it from the `MONGODB_URI` environment variable. To use another variable, give its name.

```text
find("orders", { uriEnv: "CAFE_MONGODB_URI", database: "cafe" })
```

The compiler rejects an address in that spot and does not repeat it in the error. The name of the database is not a secret. Put it in `MONGODB_DATABASE`, name another variable with `databaseEnv` or write it in the code with `database`.

## Search for a customer's text

A filter says which documents you want. `{"item":"Tea"}` matches orders for tea. Use `JSON.stringify` for any text that comes from someone else, so it stays one value.

```text
function orders(item: string): string {
    return find("orders", `{"item":${JSON.stringify(item)}}`) ?? "[]";
}
```

Do not let a visitor write the whole filter. They could read or change other documents.

An ID that MongoDB picked needs a longer form. Put the ID text inside `$oid`.

```text
findOne("orders", `{"_id":{"$oid":"65f0c0ffee65f0c0ffee65f0"}}`)
```

Replies use the same form for these IDs. Dates look like `{"$date":"2026-01-31T09:00:00Z"}`.

## Change or remove an order

`updateOne` changes the first document that matches. `$set` names the values to change.

```text
const changed = updateOne("orders", `{"_id":"order-1"}`, `{"$set":{"count":3}}`);
const removed = deleteOne("orders", `{"_id":"order-1"}`);
```

Each returns a count as text. It is `1` when a document changed and `0` when nothing did. An empty filter, `{}`, matches any document. Name the one you mean.

`updateMany` and `deleteMany` do the same to every match. `replaceOne` puts a whole new document in place of the old one.

## Count something

Count how often each drink sells. `findOneAndUpdate` changes a document and returns the new version. With `upsert`, it adds the document the first time.

```text
import { findOneAndUpdate } from "blasto:mongodb";

function main(): void {
    console.log(findOneAndUpdate("sales", `{"_id":"tea"}`, `{"$inc":{"cups":1}}`, { upsert: true }));
}
```

The first run prints this. The number grows by one each time.

```text
{"_id":"tea","cups":1}
```

## Sort and shorten a list

Show the three newest orders and leave out the ID. Use `1` for the lowest first and `-1` for the highest first.

```text
find("orders", "{}", { sort: `{"date":-1}`, limit: 3, projection: `{"_id":0}` })
```

`aggregate` goes further. It runs a list of steps, and each step works on the result of the one before. This adds up the cups of each drink.

```text
aggregate("orders", `[{"$group":{"_id":"$item","cups":{"$sum":"$count"}}}]`)
```

## Use any MongoDB command

`command` sends any [database command](https://www.mongodb.com/docs/manual/reference/command/) and returns the whole reply. Use it for everything without a function of its own, such as an index that makes a search faster.

```text
command(`{"createIndexes":"orders","indexes":[{"key":{"item":1},"name":"item_1"}]}`)
```

A command can also delete a whole database. Write it yourself. Never build it from a visitor's text.

## Change two things together

Move a cup from one order to another. If the second change fails, the first must not stay. `transaction` runs a list of commands that all succeed or all fail.

```text
transaction(`[
    {"update":"orders","updates":[{"q":{"_id":"order-1"},"u":{"$inc":{"count":-1}}}]},
    {"update":"orders","updates":[{"q":{"_id":"order-2"},"u":{"$inc":{"count":1}}}]}
]`)
```

It returns the replies as a JSON list. MongoDB allows this only on a replica set, which is a group of servers with the same data. MongoDB Atlas always has one. A server on your own computer needs [one more step](https://www.mongodb.com/docs/manual/tutorial/convert-standalone-to-replica-set/).

## Plan for a failure

A call by itself stops the program when it fails. Add a backup after `??` or read the reason in an `else` block.

```text
if (const order = findOne("orders", `{"item":"Tea"}`)) {
    console.log(order);
} else (const reason) {
    console.log(reason);
}
```

With no match, the reason is `no document matched`. `find` returns `[]` instead, which is not a failure.

`blasto test` never opens a database. Every call fails with `the network is off in tests`, so you can test your backup.

## Where it runs

Use this module in a native program, a native server or a Cloudflare Worker. A native program uses `mongodb`, the official Rust package.

A Worker speaks to the same database with a small client that is part of Blasto. Save the address as a secret named `MONGODB_URI`. The database must accept connections from the internet. A Worker always uses the server that accepts changes. It signs in with a user name and password, not with a certificate or an AWS account.

If you set `MONGODB_REST_URL`, both kinds of program call that REST gateway instead. It also needs `MONGODB_API_KEY`. A gateway has only `find`, `findOne`, `insertOne`, `updateOne` and `deleteOne`, without options such as `sort`. For a local test, the gateway may use `http://127.0.0.1`.

Browser, CGI, assembly and non-desktop `--target` builds do not support these calls either. See [where modules work](stdlib.md#where-modules-work).

## Function reference

| Function | Result |
| --- | --- |
| `find(collection, filter)` | Every match, as a JSON list. |
| `findOne(collection, filter)` | The first match, as a JSON object. It fails if there is none. |
| `findOneAndUpdate(collection, filter, update)` | The first match after the change. It fails if there is none. |
| `findOneAndDelete(collection, filter)` | The first match, which is now gone. It fails if there is none. |
| `insertOne(collection, document)` | The ID of the new document. |
| `insertMany(collection, documents)` | The IDs of the new documents, as a JSON list. |
| `updateOne(collection, filter, update)` | How many documents changed or were added, `0` or `1`. |
| `updateMany(collection, filter, update)` | How many documents changed or were added. |
| `replaceOne(collection, filter, document)` | How many documents changed or were added, `0` or `1`. |
| `deleteOne(collection, filter)` | How many documents were removed, `0` or `1`. |
| `deleteMany(collection, filter)` | How many documents were removed. |
| `countDocuments(collection, filter)` | How many documents match. |
| `distinct(collection, field, filter)` | Each different value of one field, as a JSON list. |
| `aggregate(collection, pipeline)` | The result of a list of steps, as a JSON list. |
| `command(command)` | The whole reply, as a JSON object. |
| `transaction(commands)` | The replies, as a JSON list. |

Every input is a string. The filter, document, update and command hold a JSON object. The documents, pipeline and commands hold a JSON list. You can leave the filter out of `find`, `findOne`, `countDocuments` and `distinct` to match everything. Every function returns a `string` and accepts options in braces at the end.

| Option | Default | Use |
| --- | --- | --- |
| `uriEnv` | `"MONGODB_URI"` | The variable with the address. |
| `databaseEnv` | `"MONGODB_DATABASE"` | The variable with the name of the database. |
| `database` | None | The name itself, in quotes. Use it instead of `databaseEnv`. |
| `restEnv` | `"MONGODB_REST_URL"` | The variable with the REST gateway address. |
| `sort` | None | The order, as JSON. For `find` and the functions that start with `findOne`. |
| `projection` | None | The fields to return, as JSON. For `find` and `findOne`. |
| `limit` | None | The most documents to return, as a `u32`. For `find`. |
| `skip` | `0` | How many documents to pass over first, as a `u32`. For `find`. |
| `upsert` | `false` | Add a document when none matches. For `updateOne`, `updateMany`, `replaceOne` and `findOneAndUpdate`. |

## Limits

- A filter and document together can hold up to 1 MiB. So can a reply. Use a narrower filter if a search finds too much.
- An update needs operators such as `$set` or `$inc`. Use `replaceOne` for a whole new document.
- If `insertMany` fails, the documents before the bad one stay. Put them in a `transaction` if that matters.
- `command` and `transaction` return only the first part of a long search. Use `find` or `aggregate` for those.
- In a native program, a user name with a comma works only with SCRAM-SHA-256. MongoDB sets that up for new users unless you choose otherwise.
- A call stops after 30 seconds in a program and after 4 seconds in a native server.
- Check before you save an order again after a failure. The first try may have worked.

| Reason | What to check |
| --- | --- |
| `missing environment variable NAME` | The variable is set where the program runs. |
| `environment variable NAME is not a valid MongoDB address` | The address starts with `mongodb://` or `mongodb+srv://`. Encode special characters in the password. |
| `could not connect to the database` | The database is running and accepts connections from this computer. |
| `the database refused the user name or password` | The user name and password in the address. |
| `a document with the same unique value already exists` | The `_id` or another value that must be unique. |
| `a filter or document is not valid JSON` | Quotes and commas. Use `JSON.stringify` for text. |
| `the database does not understand a part of this request` | The spelling of operators and steps, such as `$group`. |
| `the database cannot do this here. A transaction needs a replica set` | See [Change two things together](#change-two-things-together). |
| `the database has no server that accepts changes right now` | Wait a moment and try again. A group may be choosing a new main server. |
| `the database rejected the request with code ...` | Look up the code in the [MongoDB list](https://www.mongodb.com/docs/manual/reference/error-codes/). |

Reasons never include the address, a filter or a document.
