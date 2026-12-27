# blasto:rabbitmq

Send and read messages with RabbitMQ, and manage queues.

Example: `publish("orders", "Tea")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## publish

`publish(queue: string, message: string): string`

Send a message to a queue and return OK.

Example: `publish("orders", "Tea")`

## publishTo

`publishTo(exchange: string, key: string, message: string): string`

Send a message to an exchange, which passes it on to its queues.

Example: `publishTo("menu", "drinks", "Tea")`

## publishMany

`publishMany(queue: string, messages?: list | string): string`

Send several messages to a queue and return OK.

Example: `publishMany("orders", ["Tea", "Pie"])`

## get

`get(queue: string): string`

Read one waiting message and remove it from the queue.

Example: `get("orders")`

## getMessages

`getMessages(queue: string): string`

Read messages with their details as a JSON list and remove them.

Example: `getMessages("orders", { limit: 10 })`

## readMessages

`readMessages(queue: string): string`

Read messages with their details as a JSON list and leave them in the queue.

Example: `readMessages("orders")`

## take

`take(queue: string): string`

Read one message as JSON and keep it until ack, reject or requeue.

Example: `take("orders")`

## ack

`ack(id: string): string`

Remove a message from take, because its work is done.

Example: `ack("1")`

## reject

`reject(id: string): string`

Give up on a message from take. RabbitMQ drops it or sends it to its dead letter exchange.

Example: `reject("1")`

## requeue

`requeue(id: string): string`

Put a message from take back in the queue.

Example: `requeue("1")`

## ask

`ask(queue: string, message: string): string`

Send a question to a queue and wait for the answer.

Example: `ask("prices", "Tea", { waitMs: 2000 })`

## createQueue

`createQueue(queue: string): string`

Create a queue that survives a restart.

Example: `createQueue("orders")`

## describeQueue

`describeQueue(queue: string): string`

Count the messages and readers of a queue, as JSON.

Example: `describeQueue("orders")`

## emptyQueue

`emptyQueue(queue: string): string`

Remove every waiting message from a queue.

Example: `emptyQueue("orders")`

## deleteQueue

`deleteQueue(queue: string): string`

Delete a queue and its messages.

Example: `deleteQueue("orders")`

## createExchange

`createExchange(exchange: string, kind: string): string`

Create an exchange, such as a fanout one that copies messages to every queue.

Example: `createExchange("menu", "fanout")`

## deleteExchange

`deleteExchange(exchange: string): string`

Delete an exchange.

Example: `deleteExchange("menu")`

## bindQueue

`bindQueue(queue: string, exchange: string, key: string): string`

Send messages of an exchange with this key to a queue.

Example: `bindQueue("orders", "menu", "drinks")`

## unbindQueue

`unbindQueue(queue: string, exchange: string, key: string): string`

Stop sending messages of an exchange to a queue.

Example: `unbindQueue("orders", "menu", "drinks")`

## command

`command(name: string, fields: string): string`

Send any RabbitMQ command and return its answer as JSON.

Example: `command("queue.delete", "{\"queue\":\"orders\",\"ifEmpty\":true}")`

## commands

`commands(steps?: list | string): string`

Send several commands in one channel and return every answer as a JSON list.

Example: `commands("[[\"tx.select\",{}],[\"tx.commit\",{}]]")`

## listQueues

`listQueues(): string`

Read every queue from the management API as a JSON list.

Example: `listQueues()`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of the management API and return the reply as text.

Example: `request("GET", "/api/overview", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of the management API and return a file as base64.

Example: `requestBytes("GET", "/api/definitions", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/api/overview", "")`
