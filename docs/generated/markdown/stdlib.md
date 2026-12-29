# Standard library

Generated from `blasto 0.8.0` with `blasto doc --stdlib`.

## blasto:http

Send requests to web services and return the reply as text.

Example: `get("https://example.com/menu.txt")`

Guide: `docs/language/http.md`

| Function | Result | What it does |
| --- | --- | --- |
| `get(url: string): string` | `string` | Fetch a URL with GET and return the reply as text. |
| `post(url: string, body: string): string` | `string` | Send a POST body and return the reply as text. |
| `put(url: string, body: string): string` | `string` | Send a PUT body and return the reply as text. |
| `patch(url: string, body: string): string` | `string` | Send a PATCH body and return the reply as text. |
| `del(url: string): string` | `string` | Send DELETE. JavaScript reserves the word delete. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE \| HEAD \| OPTIONS, url: string, body: string): string` | `string` | Send a named method. Choose GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS. |
| `getFull(url: string): string` | `string` | Fetch a URL with GET and return the whole reply as JSON, whatever the status is. |
| `postFull(url: string, body: string): string` | `string` | Send a POST body and return the whole reply as JSON, whatever the status is. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE \| HEAD \| OPTIONS, url: string, body: string): string` | `string` | Send a named method and return the whole reply as JSON, whatever the status is. |
| `getBytes(url: string): string` | `string` | Fetch a URL with GET and return the body as base64. |
| `postBytes(url: string, bodyBase64: string): string` | `string` | Send POST bytes written as base64 and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE \| HEAD \| OPTIONS, url: string, bodyBase64: string): string` | `string` | Send bytes with a named method and return the whole reply as JSON. |
| `postJson(url: string, json: string): string` | `string` | POST JSON text. Check that the body and the reply are JSON. |
| `requestJson(method: GET \| POST \| PUT \| PATCH \| DELETE \| HEAD \| OPTIONS, url: string, json: string): string` | `string` | Send JSON with a named method. Leave json empty for GET. |
| `postForm(url: string, fields: string): string` | `string` | POST a JSON object of form fields. Spaces and accents are encoded. |
| `postMultipart(url: string, parts: string): string` | `string` | POST a JSON list of text or file parts. |
| `getStream(url: string): string` | `string` | Start a GET request and return a value for reading the reply while it arrives. |
| `postStream(url: string, body: string): string` | `string` | POST a string body and return a value for reading the reply while it arrives. |
| `requestStream(method: GET \| POST \| PUT \| PATCH \| DELETE \| HEAD \| OPTIONS, url: string, body: string): string` | `string` | Send a named method and return a value for reading the reply while it arrives. |
| `next(reply: string): string` | `string` | Wait for more text of an open reply and return all of it that has arrived. Empty text means the reply has ended. |
| `nextEvent(reply: string): string` | `string` | Wait for the next message in a reply of server-sent events and return its data. Empty text means the reply has ended. |
| `close(reply: string): string` | `string` | Stop reading an open reply before its end. Returns OK. |

## blasto:websocket

Keep a connection open and exchange messages, such as in a chat.

Example: `connect("wss://example.com/orders")`

Guide: `docs/language/websocket.md`

| Function | Result | What it does |
| --- | --- | --- |
| `connect(url: string): string` | `string` | Open a WebSocket and return a value for sending and reading messages. |
| `send(socket: string, text: string): string` | `string` | Send a text message over an open connection. Returns OK. |
| `sendBytes(socket: string, base64: string): string` | `string` | Send a file or other bytes written as base64. Returns OK. |
| `next(socket: string): string` | `string` | Wait for the next text message. Empty text means the connection has closed. |
| `nextFull(socket: string): string` | `string` | Wait for the next message of any kind and return it as JSON. |
| `close(socket: string): string` | `string` | Close the connection. Returns OK. |
| `closeWith(socket: string, code: u32, reason: string): string` | `string` | Close the connection with a code from 3000 to 4999 and a reason. |

## blasto:sql

Read and change rows in PostgreSQL, MySQL, SQLite or Cloudflare D1.

Example: `query("SELECT name FROM drinks", "[]")`

Guide: `docs/language/sql.md`

| Function | Result | What it does |
| --- | --- | --- |
| `query(sql: string, params?: list \| string): string` | `string` | Run a statement and return every row as a JSON list of objects. |
| `queryOne(sql: string, params?: list \| string): string` | `string` | Return the first row as a JSON object. Fail if there is none. |
| `execute(sql: string, params?: list \| string): string` | `string` | Run a change and return how many rows changed, as text. |
| `transaction(statements: string): string` | `string` | Run a list of statements together. Return how many rows each one changed. |

## blasto:postgres

Read and change rows in PostgreSQL, or through a REST gateway.

Example: `query("SELECT name FROM drinks")`

Guide: `docs/language/postgres.md`

| Function | Result | What it does |
| --- | --- | --- |
| `query(sql: string, params?: list \| string): string` | `string` | Run a statement and return every row as a JSON list of objects. |
| `queryOne(sql: string, params?: list \| string): string` | `string` | Return the first row as a JSON object. Fail if there is none. |
| `execute(sql: string, params?: list \| string): string` | `string` | Run a change and return how many rows changed, as text. |

## blasto:mysql

Read and change rows in MySQL, from your computer or a Worker.

Example: `query("SELECT name FROM drinks")`

Guide: `docs/language/mysql.md`

| Function | Result | What it does |
| --- | --- | --- |
| `query(sql: string, params?: list \| string): string` | `string` | Run a statement and return every row as a JSON list of objects. |
| `queryOne(sql: string, params?: list \| string): string` | `string` | Return the first row as a JSON object. Fail if there is none. |
| `execute(sql: string, params?: list \| string): string` | `string` | Run a change and return how many rows changed, as text. |
| `transaction(statements: string): string` | `string` | Run a list of statements together. All of them take effect or none does. |

## blasto:mongodb

Read and change documents in MongoDB.

Example: `find("drinks")`

Guide: `docs/language/mongodb.md`

| Function | Result | What it does |
| --- | --- | --- |
| `find(collection: string, filter?: string): string` | `string` | Return every matching document as a JSON list. |
| `findOne(collection: string, filter?: string): string` | `string` | Return the first matching document as JSON. Fail if there is none. |
| `findOneAndUpdate(collection: string, filter: string, update: string): string` | `string` | Change the first match and return the new version. |
| `findOneAndDelete(collection: string, filter: string): string` | `string` | Remove the first match and return it. |
| `insertOne(collection: string, document: string): string` | `string` | Insert one document and return its ID. |
| `insertMany(collection: string, documents: string): string` | `string` | Insert several documents and return their IDs as a JSON list. |
| `updateOne(collection: string, filter: string, update: string): string` | `string` | Update the first match and return how many documents changed. |
| `updateMany(collection: string, filter: string, update: string): string` | `string` | Update every match and return how many documents changed. |
| `replaceOne(collection: string, filter: string, document: string): string` | `string` | Replace the first match with a new document and return how many changed. |
| `deleteOne(collection: string, filter: string): string` | `string` | Delete the first match and return how many documents were removed. |
| `deleteMany(collection: string, filter: string): string` | `string` | Delete every match and return how many documents were removed. |
| `countDocuments(collection: string, filter?: string): string` | `string` | Return how many documents match. |
| `distinct(collection: string, field: string, filter?: string): string` | `string` | Return each different value of one field as a JSON list. |
| `aggregate(collection: string, pipeline: string): string` | `string` | Run a list of steps, such as grouping and adding up. Return a JSON list. |
| `command(command: string): string` | `string` | Run any database command and return its whole reply as JSON. |
| `transaction(commands: string): string` | `string` | Run commands that all succeed or all fail. Return their replies as a JSON list. |
| `uploadFile(name: string, bytes: string): string` | `string` | Save a file from base64 bytes and return its ID. |
| `downloadFile(id: string): string` | `string` | Return the bytes of a saved file as base64. |
| `deleteFile(id: string): string` | `string` | Delete a saved file and return how many were removed. |
| `watch(collection?: string): string` | `string` | Follow the changes of a collection. Return a value for next and close. |
| `next(watch: string): string` | `string` | Wait for the next change and return it as JSON. |
| `close(watch: string): string` | `string` | Stop following the changes. |

## blasto:redis

Save text or files under a name, wait for messages, or send any Redis command.

Example: `get("drink")`

Guide: `docs/language/redis.md`

| Function | Result | What it does |
| --- | --- | --- |
| `get(key: string): string` | `string` | Read the text saved under a key. Fail if there is none. |
| `set(key: string, value: string): string` | `string` | Save text under a key. Replace any older value. |
| `del(key: string): string` | `string` | Remove a key and return how many keys were removed. |
| `exists(key: string): string` | `string` | Return 1 if the key has a value and 0 if not. |
| `incr(key: string): string` | `string` | Add one to a stored number and return the new value. A Worker needs a Redis address. |
| `command(name: string, values?: list \| string): string` | `string` | Send any Redis command and return its reply. A list comes back as JSON. |
| `transaction(commands: string): string` | `string` | Run several commands together and return their replies as a JSON list. |
| `getBytes(key: string): string` | `string` | Read a saved file, such as a photo, as base64 text. |
| `setBytes(key: string, valueBase64: string): string` | `string` | Save a file that comes as base64 text. |
| `subscribe(channels?: list \| string): string` | `string` | Listen to channels and return a value for reading messages. |
| `next(subscription: string): string` | `string` | Wait for the next message and return its text. |
| `nextFull(subscription: string): string` | `string` | Wait for the next message and return it as JSON with its channel. |
| `close(subscription: string): string` | `string` | Stop listening. Returns OK. |

## blasto:memcached

Keep text for a short time so a program can reuse it.

Example: `get("drink")`

Guide: `docs/language/memcached.md`

| Function | Result | What it does |
| --- | --- | --- |
| `get(key: string): string` | `string` | Read the text saved under a key. Fail if there is none. |
| `set(key: string, value: string): string` | `string` | Save text under a key. Replace any older value. |
| `add(key: string, value: string): string` | `string` | Save text only if the key has no value yet. |
| `replace(key: string, value: string): string` | `string` | Save text only if the key already has a value. |
| `append(key: string, value: string): string` | `string` | Put text after the saved value. |
| `prepend(key: string, value: string): string` | `string` | Put text before the saved value. |
| `del(key: string): string` | `string` | Remove a key and return how many keys were removed. |
| `incr(key: string): string` | `string` | Add one to a stored number and return the new value. |
| `decr(key: string): string` | `string` | Take one from a stored number and return the new value. It stops at 0. |
| `touch(key: string): string` | `string` | Give a saved value a new time limit. |
| `getAndTouch(key: string): string` | `string` | Read a value and give it a new time limit. |
| `getMany(keys?: list \| string): string` | `string` | Read several keys at once as a JSON object. Leave out keys without a value. |
| `gets(key: string): string` | `string` | Read a value and its version as a JSON object. |
| `cas(key: string, value: string, version: string): string` | `string` | Save text only if nobody changed it since gets read this version. |
| `flush(): string` | `string` | Forget every value on this server. |
| `stats(group?: string): string` | `string` | Read facts about the server as a JSON object, such as how many values it holds. |
| `version(): string` | `string` | Read the version of the server. |
| `getBytes(key: string): string` | `string` | Read a saved file, such as a photo, as base64 text. |
| `setBytes(key: string, valueBase64: string): string` | `string` | Save a file that comes as base64 text. |
| `command(name: string, words?: list \| string, value?: string): string` | `string` | Send any Memcached command and return its reply as JSON. |

## blasto:kafka

Send and read messages with Kafka, and manage topics and groups.

Example: `produce("orders", "Tea")`

Guide: `docs/language/kafka.md`

| Function | Result | What it does |
| --- | --- | --- |
| `produce(topic: string, message: string): string` | `string` | Send a message to a topic and return OK. |
| `produceMany(topic: string, messages?: list \| string): string` | `string` | Send several messages and return where each one was saved, as a JSON list. |
| `consume(topic: string): string` | `string` | Read the text of the messages in a topic as a JSON list. |
| `readMessages(topic: string): string` | `string` | Read messages with their place, key, time and headers as a JSON list. |
| `listTopics(): string` | `string` | Read the name of every topic as a JSON list. |
| `describeTopic(topic: string): string` | `string` | Read the first and next offset of each partition as a JSON list. |
| `createTopic(topic: string): string` | `string` | Create a topic and return OK. |
| `deleteTopic(topic: string): string` | `string` | Delete a topic and all its messages. |
| `setPartitions(topic: string, count: u32): string` | `string` | Give a topic more partitions. |
| `getSettings(topic: string): string` | `string` | Read the settings of a topic as a JSON object. |
| `setSetting(topic: string, name: string, value: string): string` | `string` | Change one setting of a topic. An empty value goes back to the usual one. |
| `listGroups(): string` | `string` | Read the name of every group as a JSON list. |
| `getOffsets(group: string): string` | `string` | Read the place of a group in each topic as a JSON list. |
| `saveOffset(group: string, topic: string, offset: string): string` | `string` | Move a group to another place in a topic. |
| `deleteGroup(group: string): string` | `string` | Forget a group and its places. |
| `joinGroup(group: string, topics?: list \| string): string` | `string` | Share the messages of topics with other programs in a group, and return a reader. |
| `next(reader: string): string` | `string` | Read the text of the next messages in this program's share as a JSON list. |
| `nextFull(reader: string): string` | `string` | Read the next messages with their topic, place, key, time and headers as a JSON list. |
| `done(reader: string): string` | `string` | Save that the messages up to here are done. Returns OK. |
| `close(reader: string): string` | `string` | Leave the group, so that others take over at once. Returns OK. |
| `command(name: string, fields: string): string` | `string` | Send any Kafka request and return its whole reply as JSON. |

## blasto:rabbitmq

Send and read messages with RabbitMQ, and manage queues.

Example: `publish("orders", "Tea")`

Guide: `docs/language/rabbitmq.md`

| Function | Result | What it does |
| --- | --- | --- |
| `publish(queue: string, message: string): string` | `string` | Send a message to a queue and return OK. |
| `publishTo(exchange: string, key: string, message: string): string` | `string` | Send a message to an exchange, which passes it on to its queues. |
| `publishMany(queue: string, messages?: list \| string): string` | `string` | Send several messages to a queue and return OK. |
| `get(queue: string): string` | `string` | Read one waiting message and remove it from the queue. |
| `getMessages(queue: string): string` | `string` | Read messages with their details as a JSON list and remove them. |
| `readMessages(queue: string): string` | `string` | Read messages with their details as a JSON list and leave them in the queue. |
| `take(queue: string): string` | `string` | Read one message as JSON and keep it until ack, reject or requeue. |
| `ack(id: string): string` | `string` | Remove a message from take, because its work is done. |
| `reject(id: string): string` | `string` | Give up on a message from take. RabbitMQ drops it or sends it to its dead letter exchange. |
| `requeue(id: string): string` | `string` | Put a message from take back in the queue. |
| `ask(queue: string, message: string): string` | `string` | Send a question to a queue and wait for the answer. |
| `createQueue(queue: string): string` | `string` | Create a queue that survives a restart. |
| `describeQueue(queue: string): string` | `string` | Count the messages and readers of a queue, as JSON. |
| `emptyQueue(queue: string): string` | `string` | Remove every waiting message from a queue. |
| `deleteQueue(queue: string): string` | `string` | Delete a queue and its messages. |
| `createExchange(exchange: string, kind: string): string` | `string` | Create an exchange, such as a fanout one that copies messages to every queue. |
| `deleteExchange(exchange: string): string` | `string` | Delete an exchange. |
| `bindQueue(queue: string, exchange: string, key: string): string` | `string` | Send messages of an exchange with this key to a queue. |
| `unbindQueue(queue: string, exchange: string, key: string): string` | `string` | Stop sending messages of an exchange to a queue. |
| `command(name: string, fields: string): string` | `string` | Send any RabbitMQ command and return its answer as JSON. |
| `commands(steps?: list \| string): string` | `string` | Send several commands in one channel and return every answer as a JSON list. |
| `listQueues(): string` | `string` | Read every queue from the management API as a JSON list. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of the management API and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of the management API and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:sqs

Send, receive and delete messages on Amazon SQS.

Example: `send("https://sqs.example/queue", "Tea")`

Guide: `docs/language/sqs.md`

| Function | Result | What it does |
| --- | --- | --- |
| `send(queueUrl: string, message: string): string` | `string` | Send a message to SQS and return the reply. |
| `receive(queueUrl: string): string` | `string` | Read waiting messages from a queue. |
| `delete(queueUrl: string, receipt: string): string` | `string` | Delete a received message with its receipt handle. |
| `run(action: string, input: string): string` | `string` | Run any SQS action with a JSON object and return the reply. |

## blasto:aws

Save files in S3, send messages with SQS and read secrets on AWS.

Example: `s3Get("cafe", "menu.txt")`

Guide: `docs/language/aws.md`

| Function | Result | What it does |
| --- | --- | --- |
| `s3Get(bucket: string, key: string): string` | `string` | Read a text file from S3. Fail if there is none. |
| `s3GetBytes(bucket: string, key: string): string` | `string` | Read any file from S3 as base64. Fail if there is none. |
| `s3Put(bucket: string, key: string, body: string): string` | `string` | Save text in S3. Replace an older file with the same key. |
| `s3Delete(bucket: string, key: string): string` | `string` | Delete an S3 object. Succeed even if it was already gone. |
| `sqsSend(queueUrl: string, message: string): string` | `string` | Send a message to SQS and return the message ID. |
| `getSecret(secretId: string): string` | `string` | Read the current value of an AWS secret. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, url: string, body: string): string` | `string` | Call any AWS service with a signed request and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, url: string, body: string): string` | `string` | Call any AWS service with a signed request and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, url: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:gcp

Save files, send messages and read secrets on Google Cloud.

Example: `storageGet("cafe", "menu.txt")`

Guide: `docs/language/gcp.md`

| Function | Result | What it does |
| --- | --- | --- |
| `storageGet(bucket: string, object: string): string` | `string` | Read a text object from Cloud Storage. Fail if there is none. |
| `storageGetBytes(bucket: string, object: string): string` | `string` | Read any file from Cloud Storage as base64. Fail if there is none. |
| `storagePut(bucket: string, object: string, body: string): string` | `string` | Save text in Cloud Storage. Replace an older object with the same name. |
| `storageDelete(bucket: string, object: string): string` | `string` | Delete a Cloud Storage object. Fail if there is none. |
| `pubsubPublish(topic: string, message: string): string` | `string` | Publish a message and return its ID. |
| `getSecret(name: string): string` | `string` | Read the latest value of a Google Cloud secret. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, url: string, body: string): string` | `string` | Call any Google Cloud service with your sign-in and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, url: string, body: string): string` | `string` | Call any Google Cloud service with your sign-in and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, url: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:azure

Save files, send messages and read secrets on Azure.

Example: `blobGet("cafe", "menu.txt")`

Guide: `docs/language/azure.md`

| Function | Result | What it does |
| --- | --- | --- |
| `blobGet(container: string, blob: string): string` | `string` | Read a text blob. Fail if there is none. |
| `blobGetBytes(container: string, blob: string): string` | `string` | Read any file from Blob Storage as base64. Fail if there is none. |
| `blobPut(container: string, blob: string, body: string): string` | `string` | Save a text blob. Replace an older file with the same name. |
| `blobDelete(container: string, blob: string): string` | `string` | Delete a blob. Fail if there is none. |
| `queueSend(queue: string, message: string): string` | `string` | Send a queue message and return its ID. |
| `getSecret(secretName: string): string` | `string` | Read the current value of a Key Vault secret. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, url: string, body: string): string` | `string` | Call any Azure service with your sign-in and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, url: string, body: string): string` | `string` | Call any Azure service with your sign-in and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, url: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:digitalocean

Save files in Spaces and call the DigitalOcean API.

Example: `spacesGet("cafe", "menu.txt")`

Guide: `docs/language/digitalocean.md`

| Function | Result | What it does |
| --- | --- | --- |
| `spacesGet(bucket: string, key: string): string` | `string` | Read a text file from Spaces. Fail if there is none. |
| `spacesGetBytes(bucket: string, key: string): string` | `string` | Read any file from Spaces as base64. Fail if there is none. |
| `spacesPut(bucket: string, key: string, body: string): string` | `string` | Save text in Spaces. Replace an older file with the same key. |
| `spacesDelete(bucket: string, key: string): string` | `string` | Delete a Spaces object. Succeed even if it was already gone. |
| `spacesRequest(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Send any method and path to Spaces and return the reply as text. The path starts with the bucket. |
| `spacesRequestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Send any method and path to Spaces and return a file as base64. |
| `spacesRequestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as spacesRequest and return the status, the headers and the body as JSON. |
| `apiGet(path: string): string` | `string` | Call the DigitalOcean API with GET and return the reply as text. |
| `apiPost(path: string, bodyJson: string): string` | `string` | Call the DigitalOcean API with POST. Return OK if the reply is empty. |
| `apiDelete(path: string): string` | `string` | Call the DigitalOcean API with DELETE. Return OK if the reply is empty. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of DigitalOcean with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of DigitalOcean with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:cloudflare

Save files in R2, save text in Workers KV and call the Cloudflare API.

Example: `r2Get("menu.txt")`

Guide: `docs/language/cloudflare.md`

| Function | Result | What it does |
| --- | --- | --- |
| `r2Get(key: string): string` | `string` | Read a text file from R2. Fail if there is none. |
| `r2GetBytes(key: string): string` | `string` | Read any file from R2 as base64. Fail if there is none. |
| `r2Put(key: string, body: string): string` | `string` | Save text in R2. Replace an older file with the same key. |
| `r2Delete(key: string): string` | `string` | Delete an R2 object. Succeed even if it was already gone. |
| `kvGet(key: string): string` | `string` | Read text from Workers KV. Fail if there is none. |
| `kvGetBytes(key: string): string` | `string` | Read any file from Workers KV as base64. Fail if there is none. |
| `kvPut(key: string, value: string): string` | `string` | Save text in Workers KV. Replace any older value. |
| `kvDelete(key: string): string` | `string` | Delete a KV key. Succeed even if nothing was saved. |
| `apiGet(path: string): string` | `string` | Call the Cloudflare API with GET and return the reply as text. |
| `apiPost(path: string, bodyJson: string): string` | `string` | Call the Cloudflare API with POST. Return OK if the reply is empty. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Cloudflare with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Cloudflare with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:bunny

Save text files in Bunny Storage and clear the delivery cache.

Example: `getFile("menu.txt")`

Guide: `docs/language/bunny.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getFile(path: string): string` | `string` | Read a text file from Bunny Storage. Fail if there is none. |
| `getFileBytes(path: string): string` | `string` | Read any file from Bunny Storage as base64. Fail if there is none. |
| `putFile(path: string, body: string): string` | `string` | Save a text file. Replace an older file and create missing folders. |
| `deleteFile(path: string): string` | `string` | Delete a file. If the path is a folder, delete everything in it. |
| `listFiles(folderPath: string): string` | `string` | List a folder as JSON with the name and type of each entry. |
| `purgeCache(url: string): string` | `string` | Drop saved copies of one web address from the CDN. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of bunny.net with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of bunny.net with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:dropbox

Save, read and list text files in Dropbox.

Example: `download("/menu.txt")`

Guide: `docs/language/dropbox.md`

| Function | Result | What it does |
| --- | --- | --- |
| `download(path: string): string` | `string` | Read a text file from Dropbox. Fail if there is none. |
| `downloadBytes(path: string): string` | `string` | Read any file from Dropbox as base64. Fail if there is none. |
| `upload(path: string, body: string): string` | `string` | Save a text file. Replace an older file and create missing folders. |
| `deleteFile(path: string): string` | `string` | Delete a file. If the path is a folder, delete everything in it. |
| `listFolder(path: string): string` | `string` | List a folder as JSON with the name, path and type of each entry. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Dropbox with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Dropbox with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:gdrive

Save, read and find text files in Google Drive.

Example: `download("file-id")`

Guide: `docs/language/gdrive.md`

| Function | Result | What it does |
| --- | --- | --- |
| `download(fileId: string): string` | `string` | Read a text file from Google Drive by ID. |
| `downloadBytes(fileId: string): string` | `string` | Read any file from Google Drive as base64. Fail if there is none. |
| `upload(name: string, body: string): string` | `string` | Create a text file in the top folder and return its ID. |
| `deleteFile(fileId: string): string` | `string` | Delete a file permanently. A folder ID deletes the files in it too. |
| `listFiles(query: string): string` | `string` | Find files and return JSON with the id, name and mimeType of each. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Drive with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Drive with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:gmail

Read the café inbox, save a draft and send a reply from Gmail.

Example: `listMessages("tea")`

Guide: `docs/language/gmail.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listMessages(query: string): string` | `string` | List messages that match a search. |
| `listThreads(query: string): string` | `string` | List threads that match a search. |
| `getMessage(id: string): string` | `string` | Read one message, including its text. |
| `getAttachment(id: string, attachmentId: string): string` | `string` | Read one attachment as JSON with its bytes. |
| `listDrafts(): string` | `string` | List saved drafts. |
| `createDraft(json: string): string` | `string` | Save a draft from JSON with to, subject and body. |
| `updateDraft(id: string, json: string): string` | `string` | Replace a saved draft. |
| `deleteDraft(id: string): string` | `string` | Delete a saved draft. |
| `send(json: string): string` | `string` | Send a message. JSON can include a reply, a forward or attachments. |
| `sendDraft(id: string): string` | `string` | Send a saved draft. |
| `listLabels(): string` | `string` | List labels or folders. |
| `createLabel(name: string): string` | `string` | Create a label or folder. |
| `deleteLabel(id: string): string` | `string` | Delete a label or folder. |
| `addLabel(id: string, labelId: string): string` | `string` | Add a label or folder to a message. |
| `removeLabel(id: string, labelId: string): string` | `string` | Remove a label or folder from a message. |
| `markRead(id: string): string` | `string` | Mark a message as read. |
| `markUnread(id: string): string` | `string` | Mark a message as unread. |
| `archive(id: string): string` | `string` | Archive a message. |
| `trash(id: string): string` | `string` | Move a message to trash. |
| `deleteMessage(id: string): string` | `string` | Delete a message. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Gmail with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Gmail with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:gdocs

Create a menu document and read its text back.

Example: `getDocument("doc-1")`

Guide: `docs/language/gdocs.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getDocument(id: string): string` | `string` | Read a document by ID. |
| `createDocument(json: string): string` | `string` | Create a document from JSON. |
| `updateDocument(id: string, json: string): string` | `string` | Update a document from JSON. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Docs with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Docs with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:gsheets

Read and write the prices on a café spreadsheet.

Example: `getSpreadsheet("sheet-1")`

Guide: `docs/language/gsheets.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getSpreadsheet(id: string): string` | `string` | Read a spreadsheet by ID. |
| `getValues(id: string, range: string): string` | `string` | Read cells from a named range. |
| `updateValues(id: string, range: string, json: string): string` | `string` | Write cells in a named range. |
| `createSpreadsheet(json: string): string` | `string` | Create a spreadsheet from JSON. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Sheets with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Sheets with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:gslides

Create a short slide deck for the daily specials.

Example: `getPresentation("deck-1")`

Guide: `docs/language/gslides.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getPresentation(id: string): string` | `string` | Read a slide deck by ID. |
| `createPresentation(json: string): string` | `string` | Create a slide deck from JSON. |
| `updatePresentation(id: string, json: string): string` | `string` | Update a slide deck from JSON. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Slides with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Slides with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:gcalendar

List today's bookings and add a new one.

Example: `listEvents("today")`

Guide: `docs/language/gcalendar.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listEvents(query: string): string` | `string` | List events that match a search. |
| `getEvent(id: string): string` | `string` | Read one event by ID. |
| `createEvent(json: string): string` | `string` | Create an event from JSON. |
| `updateEvent(id: string, json: string): string` | `string` | Update an event from JSON. |
| `deleteEvent(id: string): string` | `string` | Delete an event. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Calendar with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Calendar with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:gcontacts

Find a customer and save a new contact.

Example: `listContacts("Sam")`

Guide: `docs/language/gcontacts.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listContacts(query: string): string` | `string` | Find contacts by name, or list them when the text is empty. |
| `getContact(id: string): string` | `string` | Read one contact by ID. |
| `createContact(json: string): string` | `string` | Create a contact from JSON. |
| `updateContact(id: string, json: string): string` | `string` | Update a contact from JSON. |
| `deleteContact(id: string): string` | `string` | Delete a contact. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Contacts with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Contacts with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:outlook

Read the café inbox, save a draft and send a reply from Outlook.

Example: `listMessages("tea")`

Guide: `docs/language/outlook.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listMessages(query: string): string` | `string` | List messages that match a search. |
| `listThreads(query: string): string` | `string` | List threads that match a search. |
| `getMessage(id: string): string` | `string` | Read one message, including its text. |
| `getAttachment(id: string, attachmentId: string): string` | `string` | Read one attachment as JSON with its bytes. |
| `listDrafts(): string` | `string` | List saved drafts. |
| `createDraft(json: string): string` | `string` | Save a draft from JSON with to, subject and body. |
| `updateDraft(id: string, json: string): string` | `string` | Replace a saved draft. |
| `deleteDraft(id: string): string` | `string` | Delete a saved draft. |
| `send(json: string): string` | `string` | Send a message. JSON can include a reply, a forward or attachments. |
| `sendDraft(id: string): string` | `string` | Send a saved draft. |
| `listLabels(): string` | `string` | List labels or folders. |
| `createLabel(name: string): string` | `string` | Create a label or folder. |
| `deleteLabel(id: string): string` | `string` | Delete a label or folder. |
| `addLabel(id: string, labelId: string): string` | `string` | Add a label or folder to a message. |
| `removeLabel(id: string, labelId: string): string` | `string` | Remove a label or folder from a message. |
| `markRead(id: string): string` | `string` | Mark a message as read. |
| `markUnread(id: string): string` | `string` | Mark a message as unread. |
| `archive(id: string): string` | `string` | Archive a message. |
| `trash(id: string): string` | `string` | Move a message to trash. |
| `deleteMessage(id: string): string` | `string` | Delete a message. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Outlook with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Outlook with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:onedrive

Save a menu file in OneDrive and read it back.

Example: `listFiles("menu")`

Guide: `docs/language/onedrive.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listFiles(query: string): string` | `string` | Find files by name, or list the top folder when the text is empty. |
| `download(id: string): string` | `string` | Read a text file by its ID. |
| `downloadBytes(id: string): string` | `string` | Read any file from OneDrive as base64. Fail if there is none. |
| `upload(name: string, body: string): string` | `string` | Save a file. Replace an older file with the same name. |
| `deleteFile(id: string): string` | `string` | Delete a file by its ID. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of OneDrive with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of OneDrive with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:teams

List teams and send a short message to a channel.

Example: `listTeams()`

Guide: `docs/language/teams.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listTeams(): string` | `string` | List teams the account can see. |
| `listChannels(teamId: string): string` | `string` | List channels in a team. |
| `listMessages(teamId: string, channelId: string): string` | `string` | List messages in a channel. |
| `sendMessage(teamId: string, channelId: string, json: string): string` | `string` | Send a message to a channel. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Microsoft Teams with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Microsoft Teams with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:mscalendar

List Outlook calendar events and add a booking.

Example: `listEvents("tasting")`

Guide: `docs/language/mscalendar.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listEvents(query: string): string` | `string` | List events with these words in the title. |
| `getEvent(id: string): string` | `string` | Read one event by ID. |
| `createEvent(json: string): string` | `string` | Create an event from JSON. |
| `updateEvent(id: string, json: string): string` | `string` | Update an event from JSON. |
| `deleteEvent(id: string): string` | `string` | Delete an event. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Microsoft Calendar with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Microsoft Calendar with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:imap

Read a mailbox on an IMAP server, save drafts, move messages and send any other command.

Example: `listMessages("tea")`

Guide: `docs/language/imap.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listMessages(query: string): string` | `string` | List messages that match a search. |
| `listThreads(query: string): string` | `string` | List messages that match a search, grouped by conversation if the server can. |
| `getMessage(id: string): string` | `string` | Read one message, including its text. |
| `listAttachments(id: string): string` | `string` | List the files in a message as JSON. |
| `getAttachment(id: string, attachmentId: string): string` | `string` | Read one attachment as base64. |
| `listDrafts(): string` | `string` | List saved drafts. |
| `createDraft(json: string): string` | `string` | Save a draft from JSON with to, subject and body. |
| `updateDraft(id: string, json: string): string` | `string` | Replace a saved draft. |
| `deleteDraft(id: string): string` | `string` | Delete a saved draft. |
| `send(json: string): string` | `string` | Save a message in Sent. Use blasto:smtp to deliver it. |
| `sendDraft(id: string): string` | `string` | Move a draft to Sent. Use blasto:smtp to deliver it. |
| `listLabels(): string` | `string` | List folders. |
| `createLabel(name: string): string` | `string` | Create a folder. |
| `renameLabel(id: string, name: string): string` | `string` | Rename a folder. |
| `deleteLabel(id: string): string` | `string` | Delete a folder. |
| `addLabel(id: string, labelId: string): string` | `string` | Move a message to a folder. |
| `removeLabel(id: string, labelId: string): string` | `string` | Move a message to Trash. |
| `copyMessage(id: string, labelId: string): string` | `string` | Copy a message to a folder. |
| `markRead(id: string): string` | `string` | Mark a message as read. |
| `markUnread(id: string): string` | `string` | Mark a message as unread. |
| `addFlag(id: string, flag: string): string` | `string` | Add a mark, such as a star. |
| `removeFlag(id: string, flag: string): string` | `string` | Take a mark away. |
| `archive(id: string): string` | `string` | Archive a message. |
| `trash(id: string): string` | `string` | Move a message to trash. |
| `deleteMessage(id: string): string` | `string` | Delete a message. |
| `waitForMail(after: string): string` | `string` | Wait for the first message after this one and return its lasting ID. |
| `command(command: string, values?: list \| string): string` | `string` | Send any IMAP command and read the whole reply. |

## blasto:smtp

Send a message, a reply or a forward through an SMTP server.

Example: `send("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")`

Guide: `docs/language/smtp.md`

| Function | Result | What it does |
| --- | --- | --- |
| `send(json: string): string` | `string` | Send a message. JSON needs to, subject and body. |
| `reply(json: string): string` | `string` | Send a reply. JSON also needs inReplyTo. |
| `forward(json: string): string` | `string` | Forward a message. JSON needs to, subject and body. |

## blasto:fastmail

Read the café inbox, save a draft and send a reply from Fastmail.

Example: `listMessages("tea")`

Guide: `docs/language/fastmail.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listMessages(query: string): string` | `string` | List messages that match a search. |
| `listThreads(query: string): string` | `string` | List threads that match a search. |
| `getMessage(id: string): string` | `string` | Read one message, including its text. |
| `getAttachment(id: string, attachmentId: string): string` | `string` | Read one attachment as JSON with its bytes. |
| `listDrafts(): string` | `string` | List saved drafts. |
| `createDraft(json: string): string` | `string` | Save a draft from JSON with to, subject and body. |
| `updateDraft(id: string, json: string): string` | `string` | Replace a saved draft. |
| `deleteDraft(id: string): string` | `string` | Delete a saved draft. |
| `send(json: string): string` | `string` | Send a message. JSON can include a reply, a forward or attachments. |
| `sendDraft(id: string): string` | `string` | Send a saved draft. |
| `listLabels(): string` | `string` | List labels or folders. |
| `createLabel(name: string): string` | `string` | Create a label or folder. |
| `deleteLabel(id: string): string` | `string` | Delete a label or folder. |
| `addLabel(id: string, labelId: string): string` | `string` | Add a label or folder to a message. |
| `removeLabel(id: string, labelId: string): string` | `string` | Remove a label or folder from a message. |
| `markRead(id: string): string` | `string` | Mark a message as read. |
| `markUnread(id: string): string` | `string` | Mark a message as unread. |
| `archive(id: string): string` | `string` | Archive a message. |
| `trash(id: string): string` | `string` | Move a message to trash. |
| `deleteMessage(id: string): string` | `string` | Delete a message. |
| `run(method: string, json: string): string` | `string` | Run any Fastmail method with fields from JSON. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Fastmail with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Fastmail with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:shopify

List products and read an order from a Shopify shop.

Example: `listProducts("tea")`

Guide: `docs/language/shopify.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listProducts(query: string): string` | `string` | List products that match a search. |
| `getProduct(id: string): string` | `string` | Read one product by ID. |
| `createProduct(json: string): string` | `string` | Create a product from JSON. |
| `updateProduct(id: string, json: string): string` | `string` | Update a product from JSON. |
| `deleteProduct(id: string): string` | `string` | Delete a product. |
| `listOrders(query: string): string` | `string` | List orders that match a search. |
| `getOrder(id: string): string` | `string` | Read one order by ID. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Shopify with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Shopify with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:woocommerce

List products and read an order from a WooCommerce shop.

Example: `listProducts("tea")`

Guide: `docs/language/woocommerce.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listProducts(query: string): string` | `string` | List products that match a search. |
| `getProduct(id: string): string` | `string` | Read one product by ID. |
| `createProduct(json: string): string` | `string` | Create a product from JSON. |
| `updateProduct(id: string, json: string): string` | `string` | Update a product from JSON. |
| `deleteProduct(id: string): string` | `string` | Delete a product. |
| `listOrders(query: string): string` | `string` | List orders that match a search. |
| `getOrder(id: string): string` | `string` | Read one order by ID. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of WooCommerce with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of WooCommerce with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:square

List payments and save a customer in Square.

Example: `listPayments("limit=10")`

Guide: `docs/language/square.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listPayments(query: string): string` | `string` | List payments that match the fields. |
| `getPayment(id: string): string` | `string` | Read one payment by ID. |
| `listCustomers(query: string): string` | `string` | List customers that match the fields. |
| `createCustomer(json: string): string` | `string` | Create a customer from JSON. |
| `listCatalog(query: string): string` | `string` | List catalog items. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Square with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Square with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:paypal

Create a PayPal order and capture the payment.

Example: `createOrder("{\"intent\":\"CAPTURE\",\"purchase_units\":[{\"amount\":{\"currency_code\":\"USD\",\"value\":\"3.00\"}}]}")`

Guide: `docs/language/paypal.md`

| Function | Result | What it does |
| --- | --- | --- |
| `createOrder(json: string): string` | `string` | Create an order from JSON. |
| `getOrder(id: string): string` | `string` | Read one order by ID. |
| `captureOrder(id: string): string` | `string` | Capture payment for an order. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of PayPal with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of PayPal with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:amazon

List Amazon orders and look up a catalog item.

Example: `listOrders("createdAfter=2026-12-01T00:00:00Z")`

Guide: `docs/language/amazon.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listOrders(query: string): string` | `string` | List orders. Name a start time in the fields. |
| `getOrder(id: string): string` | `string` | Read one order by ID. |
| `listCatalog(query: string): string` | `string` | Find catalog items by words. |
| `getCatalogItem(id: string): string` | `string` | Read one catalog item by its Amazon ID. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Amazon Selling Partner with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Amazon Selling Partner with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:x

Search posts and publish a short update on X.

Example: `searchPosts("tea")`

Guide: `docs/language/x.md`

| Function | Result | What it does |
| --- | --- | --- |
| `searchPosts(query: string): string` | `string` | Search posts. |
| `getPost(id: string): string` | `string` | Read one post by ID. |
| `createPost(json: string): string` | `string` | Publish a post from JSON. |
| `deletePost(id: string): string` | `string` | Delete a post. |
| `getUser(id: string): string` | `string` | Read the signed-in user or a named user. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of X with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of X with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:meta

List posts and publish an update on a Meta page.

Example: `listPosts("page-1")`

Guide: `docs/language/meta.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listPosts(id: string): string` | `string` | List posts on a page. |
| `getPost(id: string): string` | `string` | Read one post by ID. |
| `createPost(id: string, json: string): string` | `string` | Publish a post from JSON. |
| `deletePost(id: string): string` | `string` | Delete a post. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Meta with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Meta with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:linkedin

Read a LinkedIn profile and publish a post.

Example: `getProfile()`

Guide: `docs/language/linkedin.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getProfile(): string` | `string` | Read the signed-in profile. |
| `createPost(json: string): string` | `string` | Publish a post from JSON. The reply holds the ID. |
| `getPost(id: string): string` | `string` | Read one post by its LinkedIn name. |
| `deletePost(id: string): string` | `string` | Delete a post by its LinkedIn name. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of LinkedIn with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of LinkedIn with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:youtube

Search videos and list playlists on YouTube.

Example: `search("tea")`

Guide: `docs/language/youtube.md`

| Function | Result | What it does |
| --- | --- | --- |
| `search(query: string): string` | `string` | Search videos. |
| `getVideo(id: string): string` | `string` | Read one video by ID. |
| `listPlaylists(query: string): string` | `string` | List the playlists of one channel, or your own when the text is empty. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of YouTube with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of YouTube with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:tiktok

List videos on a TikTok account.

Example: `listVideos("")`

Guide: `docs/language/tiktok.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listVideos(query: string): string` | `string` | List your videos. Leave the text empty for the newest 20. |
| `getVideo(id: string): string` | `string` | Read one video by ID. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of TikTok with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of TikTok with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:reddit

List posts and submit a post on Reddit.

Example: `listPosts("tea")`

Guide: `docs/language/reddit.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listPosts(query: string): string` | `string` | List the hot posts of one community. |
| `getPost(id: string): string` | `string` | Read one post by ID. |
| `submitPost(json: string): string` | `string` | Submit a post from JSON. |
| `comment(json: string): string` | `string` | Add a comment from JSON. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Reddit with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Reddit with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:airtable

List and update rows in a café base.

Example: `listRecords("base-1", "Menu")`

Guide: `docs/language/airtable.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listRecords(base: string, table: string): string` | `string` | List records in a table. |
| `getRecord(base: string, table: string, id: string): string` | `string` | Read one record by ID. |
| `createRecord(base: string, table: string, json: string): string` | `string` | Create a record from JSON. |
| `updateRecord(base: string, table: string, id: string, json: string): string` | `string` | Update a record from JSON. |
| `deleteRecord(base: string, table: string, id: string): string` | `string` | Delete a record. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Airtable with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Airtable with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:asana

List and update tasks in an Asana project.

Example: `listTasks("project=123")`

Guide: `docs/language/asana.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listTasks(query: string): string` | `string` | List tasks. Name a project, section or assignee in the fields. |
| `getTask(id: string): string` | `string` | Read one task by ID. |
| `createTask(json: string): string` | `string` | Create a task from JSON. |
| `updateTask(id: string, json: string): string` | `string` | Update a task from JSON. |
| `deleteTask(id: string): string` | `string` | Delete a task. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Asana with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Asana with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:jira

Search and update issues in Jira.

Example: `searchIssues("project = CAFE")`

Guide: `docs/language/jira.md`

| Function | Result | What it does |
| --- | --- | --- |
| `searchIssues(query: string): string` | `string` | Search issues with a JQL question that names a limit, such as a project. |
| `getIssue(id: string): string` | `string` | Read one issue by ID. |
| `createIssue(json: string): string` | `string` | Create an issue from JSON. |
| `updateIssue(id: string, json: string): string` | `string` | Update an issue from JSON. |
| `commentIssue(id: string, json: string): string` | `string` | Add a comment to an issue. |
| `deleteIssue(id: string): string` | `string` | Delete an issue. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Jira with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Jira with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:clickup

List and update tasks in ClickUp.

Example: `listTasks("list-1")`

Guide: `docs/language/clickup.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listTasks(id: string): string` | `string` | List tasks in a list. |
| `getTask(id: string): string` | `string` | Read one task by ID. |
| `createTask(id: string, json: string): string` | `string` | Create a task from JSON. |
| `updateTask(id: string, json: string): string` | `string` | Update a task from JSON. |
| `deleteTask(id: string): string` | `string` | Delete a task. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of ClickUp with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of ClickUp with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:trello

List boards and update cards in Trello.

Example: `listBoards()`

Guide: `docs/language/trello.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listBoards(): string` | `string` | List boards. |
| `listCards(id: string): string` | `string` | List cards on a board. |
| `getCard(id: string): string` | `string` | Read one card by ID. |
| `createCard(json: string): string` | `string` | Create a card from JSON. |
| `updateCard(id: string, json: string): string` | `string` | Update a card from JSON. |
| `deleteCard(id: string): string` | `string` | Delete a card. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Trello with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Trello with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:calendly

List Calendly events and cancel a booking.

Example: `getUser()`

Guide: `docs/language/calendly.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getUser(): string` | `string` | Read the signed-in user. |
| `listEvents(query: string): string` | `string` | List events. Name a user or an organization in the fields. |
| `getEvent(id: string): string` | `string` | Read one event by ID. |
| `listInvitees(id: string): string` | `string` | List invitees for an event. |
| `cancelEvent(id: string, json: string): string` | `string` | Cancel an event. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Calendly with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Calendly with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:docusign

List envelopes and send a document for signature.

Example: `listEnvelopes("from_date=2026-12-01")`

Guide: `docs/language/docusign.md`

| Function | Result | What it does |
| --- | --- | --- |
| `listEnvelopes(query: string): string` | `string` | List envelopes. Name a start date in the fields. |
| `getEnvelope(id: string): string` | `string` | Read one envelope by ID. |
| `createEnvelope(json: string): string` | `string` | Create an envelope from JSON. |
| `updateEnvelope(id: string, json: string): string` | `string` | Update an envelope from JSON. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of DocuSign with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of DocuSign with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:supabase

Read and change tables through the Supabase REST API.

Example: `select("menu", "select=name")`

Guide: `docs/language/supabase.md`

| Function | Result | What it does |
| --- | --- | --- |
| `select(table: string, query: string): string` | `string` | Read rows from a table with a PostgREST query. |
| `insert(table: string, row: string): string` | `string` | Insert one JSON row into a table. |
| `update(table: string, query: string, row: string): string` | `string` | Change matching rows with a JSON object. |
| `remove(table: string, query: string): string` | `string` | Delete matching rows from a table. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Supabase with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Supabase with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:firebase

Read and change documents through the Firebase REST API.

Example: `get("menus/today")`

Guide: `docs/language/firebase.md`

| Function | Result | What it does |
| --- | --- | --- |
| `get(path: string): string` | `string` | Read the JSON saved at a path. |
| `set(path: string, document: string): string` | `string` | Save JSON at a path. Replace any older value. |
| `remove(path: string): string` | `string` | Delete the value at a path. |
| `update(path: string, fields: string): string` | `string` | Change some fields at a path and keep the others. |
| `push(path: string, value: string): string` | `string` | Add a value under a path and return its new name. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Firebase with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Firebase with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:auth0

Look up and create users through the Auth0 API.

Example: `getUser("auth0|1")`

Guide: `docs/language/auth0.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getUser(id: string): string` | `string` | Read one user by ID. |
| `createUser(body: string): string` | `string` | Create a user from JSON. |
| `listUsers(query: string): string` | `string` | List users with a query string. |
| `updateUser(id: string, body: string): string` | `string` | Change the fields of one user. |
| `deleteUser(id: string): string` | `string` | Delete one user for good. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Auth0 with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Auth0 with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:clerk

Look up and create users through the Clerk API.

Example: `getUser("user_1")`

Guide: `docs/language/clerk.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getUser(id: string): string` | `string` | Read one user by ID. |
| `listUsers(query: string): string` | `string` | List users with a query string. |
| `createUser(body: string): string` | `string` | Create a user from JSON. |
| `updateUser(id: string, body: string): string` | `string` | Change the fields of one user. |
| `deleteUser(id: string): string` | `string` | Delete one user for good. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Clerk with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Clerk with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:s3

Save, read and delete files in Amazon S3.

Example: `get("cafe", "menu.txt")`

Guide: `docs/language/s3.md`

| Function | Result | What it does |
| --- | --- | --- |
| `get(bucket: string, key: string): string` | `string` | Read a text file from S3. Fail if there is none. |
| `getBytes(bucket: string, key: string): string` | `string` | Read any file from S3 as base64. Fail if there is none. |
| `put(bucket: string, key: string, body: string): string` | `string` | Save text in S3. Replace an older file with the same key. |
| `delete(bucket: string, key: string): string` | `string` | Delete an S3 object. Succeed even if it was already gone. |
| `link(method: GET \| PUT, bucket: string, key: string): string` | `string` | Sign an address that anyone can use to read or save one file of any size until it expires. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any part of S3 with a signed request and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any part of S3 with a signed request and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:r2

Save, read and delete files in Cloudflare R2.

Example: `get("menu.txt")`

Guide: `docs/language/r2.md`

| Function | Result | What it does |
| --- | --- | --- |
| `get(key: string): string` | `string` | Read a text file from R2. Fail if there is none. |
| `getBytes(key: string): string` | `string` | Read any file from R2 as base64. Fail if there is none. |
| `put(key: string, body: string): string` | `string` | Save text in R2. Replace an older file with the same key. |
| `delete(key: string): string` | `string` | Delete an R2 object. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any part of R2 with a signed request and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any part of R2 with a signed request and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:datadog

Send metrics, logs and events to Datadog.

Example: `metric("cafe.cups", "3")`

Guide: `docs/language/datadog.md`

| Function | Result | What it does |
| --- | --- | --- |
| `metric(name: string, value: string): string` | `string` | Send one metric value. |
| `log(message: string): string` | `string` | Send one log message. |
| `event(title: string, text: string): string` | `string` | Send one event with a title and text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Datadog with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Datadog with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:sentry

Send error reports to Sentry.

Example: `capture("menu missing")`

Guide: `docs/language/sentry.md`

| Function | Result | What it does |
| --- | --- | --- |
| `capture(message: string): string` | `string` | Send one error message. |
| `event(body: string): string` | `string` | Send one JSON event. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Sentry with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Sentry with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:pagerduty

Open, acknowledge and resolve PagerDuty alerts.

Example: `trigger("oven down")`

Guide: `docs/language/pagerduty.md`

| Function | Result | What it does |
| --- | --- | --- |
| `trigger(summary: string): string` | `string` | Open an alert with a short summary. |
| `resolve(dedupKey: string): string` | `string` | Resolve an alert with its dedup key. |
| `acknowledge(dedupKey: string): string` | `string` | Acknowledge an alert with its dedup key. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of PagerDuty with your token and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of PagerDuty with your token and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:appstore

Call the App Store from a Blasto program.

Example: `getTransaction("123")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getTransaction(id: string): string` | `string` | Read transaction on the App Store and return the reply as text. |
| `getTransactionHistory(id: string): string` | `string` | Read transaction history on the App Store and return the reply as text. |
| `getSubscriptionStatuses(id: string): string` | `string` | Read subscription statuses on the App Store and return the reply as text. |
| `lookupOrder(id: string): string` | `string` | Look up order on the App Store and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of the App Store with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of the App Store with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:apns

Call Apple Push Notification service from a Blasto program.

Example: `send("123", "{}")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `send(id: string, json: string): string` | `string` | Send items on Apple Push Notification service and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Apple Push Notification service with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Apple Push Notification service with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:applepay

Call Apple Pay from a Blasto program.

Example: `startSession("{}")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `startSession(json: string): string` | `string` | Start session on Apple Pay and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Apple Pay with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Apple Pay with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:cloudkit

Call CloudKit from a Blasto program.

Example: `queryRecords("123", "{}")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `queryRecords(id: string, json: string): string` | `string` | Call queryRecords on CloudKit and return the reply as text. |
| `lookupRecords(id: string, json: string): string` | `string` | Look up records on CloudKit and return the reply as text. |
| `modifyRecords(id: string, json: string): string` | `string` | Change records on CloudKit and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of CloudKit with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of CloudKit with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:quickbooks

Call QuickBooks from a Blasto program.

Example: `getCompany("123")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getCompany(id: string): string` | `string` | Read company on QuickBooks and return the reply as text. |
| `getInvoice(companyId: string, id: string): string` | `string` | Read invoice on QuickBooks and return the reply as text. |
| `createInvoice(id: string, json: string): string` | `string` | Create invoice on QuickBooks and return the reply as text. |
| `query(id: string, query: string): string` | `string` | Run a query on QuickBooks and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of QuickBooks with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of QuickBooks with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:xero

Call Xero from a Blasto program.

Example: `getOrganisation()`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getOrganisation(): string` | `string` | Read organisation on Xero and return the reply as text. |
| `getInvoices(): string` | `string` | Read invoices on Xero and return the reply as text. |
| `createInvoice(json: string): string` | `string` | Create invoice on Xero and return the reply as text. |
| `getContacts(): string` | `string` | Read contacts on Xero and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Xero with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Xero with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:plaid

Call Plaid from a Blasto program.

Example: `createLinkToken("{}")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `createLinkToken(json: string): string` | `string` | Create link token on Plaid and return the reply as text. |
| `exchangePublicToken(json: string): string` | `string` | Exchange public token on Plaid and return the reply as text. |
| `getAccounts(json: string): string` | `string` | Read accounts on Plaid and return the reply as text. |
| `getTransactions(json: string): string` | `string` | Read transactions on Plaid and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Plaid with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Plaid with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:coinbase

Call Coinbase from a Blasto program.

Example: `getAccounts()`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getAccounts(): string` | `string` | Read accounts on Coinbase and return the reply as text. |
| `getAccount(id: string): string` | `string` | Read account on Coinbase and return the reply as text. |
| `sendMoney(id: string, json: string): string` | `string` | Send money on Coinbase and return the reply as text. |
| `getExchangeRates(): string` | `string` | Read exchange rates on Coinbase and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Coinbase with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Coinbase with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:zendesk

Call Zendesk from a Blasto program.

Example: `getTicket("123")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getTicket(id: string): string` | `string` | Read ticket on Zendesk and return the reply as text. |
| `createTicket(json: string): string` | `string` | Create ticket on Zendesk and return the reply as text. |
| `listTickets(): string` | `string` | List tickets on Zendesk and return the reply as text. |
| `updateTicket(id: string, json: string): string` | `string` | Change ticket on Zendesk and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Zendesk with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Zendesk with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:intercom

Call Intercom from a Blasto program.

Example: `getContact("123")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getContact(id: string): string` | `string` | Read contact on Intercom and return the reply as text. |
| `createContact(json: string): string` | `string` | Create contact on Intercom and return the reply as text. |
| `listConversations(): string` | `string` | List conversations on Intercom and return the reply as text. |
| `reply(id: string, json: string): string` | `string` | Reply with items on Intercom and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Intercom with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Intercom with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:freshdesk

Call Freshdesk from a Blasto program.

Example: `getTicket("123")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getTicket(id: string): string` | `string` | Read ticket on Freshdesk and return the reply as text. |
| `createTicket(json: string): string` | `string` | Create ticket on Freshdesk and return the reply as text. |
| `listTickets(): string` | `string` | List tickets on Freshdesk and return the reply as text. |
| `updateTicket(id: string, json: string): string` | `string` | Change ticket on Freshdesk and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Freshdesk with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Freshdesk with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:shippo

Call Shippo from a Blasto program.

Example: `createShipment("{}")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `createShipment(json: string): string` | `string` | Create shipment on Shippo and return the reply as text. |
| `getRates(id: string): string` | `string` | Read rates on Shippo and return the reply as text. |
| `createTransaction(json: string): string` | `string` | Create transaction on Shippo and return the reply as text. |
| `getTracking(id: string, id2: string): string` | `string` | Read tracking on Shippo and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Shippo with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Shippo with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:easypost

Call EasyPost from a Blasto program.

Example: `createShipment("{}")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `createShipment(json: string): string` | `string` | Create shipment on EasyPost and return the reply as text. |
| `buyShipment(id: string, json: string): string` | `string` | Buy shipment on EasyPost and return the reply as text. |
| `getTracker(id: string): string` | `string` | Read tracker on EasyPost and return the reply as text. |
| `createTracker(json: string): string` | `string` | Create tracker on EasyPost and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of EasyPost with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of EasyPost with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:ups

Call UPS from a Blasto program.

Example: `track("123")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `track(id: string): string` | `string` | Track items on UPS and return the reply as text. |
| `rate(json: string): string` | `string` | Get rates for items on UPS and return the reply as text. |
| `ship(json: string): string` | `string` | Ship items on UPS and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of UPS with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of UPS with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:fedex

Call FedEx from a Blasto program.

Example: `track("{}")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `track(json: string): string` | `string` | Track items on FedEx and return the reply as text. |
| `rate(json: string): string` | `string` | Get rates for items on FedEx and return the reply as text. |
| `ship(json: string): string` | `string` | Ship items on FedEx and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of FedEx with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of FedEx with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:usps

Call USPS from a Blasto program.

Example: `track("123")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `track(id: string): string` | `string` | Track items on USPS and return the reply as text. |
| `rate(json: string): string` | `string` | Get rates for items on USPS and return the reply as text. |
| `createLabel(json: string): string` | `string` | Create label on USPS and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of USPS with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of USPS with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:mux

Call Mux from a Blasto program.

Example: `createAsset("{}")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `createAsset(json: string): string` | `string` | Create asset on Mux and return the reply as text. |
| `getAsset(id: string): string` | `string` | Read asset on Mux and return the reply as text. |
| `createLiveStream(json: string): string` | `string` | Create live stream on Mux and return the reply as text. |
| `getLiveStream(id: string): string` | `string` | Read live stream on Mux and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Mux with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Mux with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:cloudinary

Call Cloudinary from a Blasto program.

Example: `upload("123", "{}")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `upload(id: string, json: string): string` | `string` | Upload items on Cloudinary and return the reply as text. |
| `getResource(id: string, id2: string): string` | `string` | Read resource on Cloudinary and return the reply as text. |
| `deleteResource(id: string, id2: string): string` | `string` | Delete one image by its public ID and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Cloudinary with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Cloudinary with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:elevenlabs

Call ElevenLabs from a Blasto program.

Example: `textToSpeech("123", "{}")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `textToSpeech(id: string, json: string): string` | `string` | Turn text into speech with ElevenLabs and return the audio as base64. |
| `listVoices(): string` | `string` | List voices on ElevenLabs and return the reply as text. |
| `getVoice(id: string): string` | `string` | Read voice on ElevenLabs and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of ElevenLabs with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of ElevenLabs with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:spotify

Call Spotify from a Blasto program.

Example: `getTrack("123")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getTrack(id: string): string` | `string` | Read track on Spotify and return the reply as text. |
| `search(q: string): string` | `string` | Search Spotify and return the reply as text. |
| `getPlaylist(id: string): string` | `string` | Read playlist on Spotify and return the reply as text. |
| `getMe(): string` | `string` | Read the signed-in Spotify account. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Spotify with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Spotify with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:figma

Call Figma from a Blasto program.

Example: `getFile("123")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getFile(id: string): string` | `string` | Read file on Figma and return the reply as text. |
| `getFileNodes(id: string, ids: string): string` | `string` | Read file nodes on Figma and return the reply as text. |
| `getComments(id: string): string` | `string` | Read comments on Figma and return the reply as text. |
| `postComment(id: string, json: string): string` | `string` | Post comment on Figma and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Figma with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Figma with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:gmaps

Call Google Maps from a Blasto program.

Example: `geocode("1 Main St")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `geocode(address: string): string` | `string` | Look up items on Google Maps and return the reply as text. |
| `reverseGeocode(latlng: string): string` | `string` | Look up the address of a map point with Google Maps and return the reply as text. |
| `directions(origin: string, destination: string): string` | `string` | Ask the older Directions service for a route and return the reply as text. New Google projects should use computeRoutes. |
| `distanceMatrix(origins: string, destinations: string): string` | `string` | Ask the older Distance Matrix service for travel times and return the reply as text. New Google projects should use computeRouteMatrix. |
| `computeRoutes(json: string): string` | `string` | Find a route between two places. The reply holds the time, distance and line to draw. |
| `computeRouteMatrix(json: string): string` | `string` | Compare travel times between several places and return the reply as text. |
| `searchPlaces(text: string): string` | `string` | Find places that match a few words. The reply holds each ID, name and address. |
| `getPlace(id: string): string` | `string` | Read the name and address of a place by its ID. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Maps with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Google Maps with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:mapbox

Call Mapbox from a Blasto program.

Example: `geocode("123")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `geocode(id: string): string` | `string` | Look up items on Mapbox and return the reply as text. |
| `reverseGeocode(id: string): string` | `string` | Look up the address of a map point with Mapbox and return the reply as text. |
| `directions(id: string): string` | `string` | Call directions on Mapbox and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Mapbox with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Mapbox with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:openweather

Call OpenWeather from a Blasto program.

Example: `current("tea")`

Guide: `docs/language/sdks.md`

| Function | Result | What it does |
| --- | --- | --- |
| `current(q: string): string` | `string` | Read the current weather from OpenWeather and return the reply as text. |
| `forecast(q: string): string` | `string` | Read the weather forecast from OpenWeather and return the reply as text. |
| `geocode(q: string): string` | `string` | Look up items on OpenWeather and return the reply as text. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of OpenWeather with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of OpenWeather with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:stripe

Take card payments, run subscriptions and send invoices with Stripe.

Example: `createCustomer("{\"name\":\"Tea\"}")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `createCustomer(fieldsJson: string): string` | `string` | Create a Stripe customer from a JSON object of fields. |
| `getCustomer(id: string): string` | `string` | Read a Stripe customer by ID. |
| `createPaymentIntent(fieldsJson: string): string` | `string` | Create a Stripe payment from a JSON object of fields. |
| `getPaymentIntent(id: string): string` | `string` | Read a Stripe payment by ID. |
| `createRefund(fieldsJson: string): string` | `string` | Refund a Stripe payment from a JSON object of fields. |
| `updateCustomer(id: string, fieldsJson: string): string` | `string` | Change a Stripe customer by ID from a JSON object of fields. |
| `confirmPaymentIntent(id: string, fieldsJson: string): string` | `string` | Confirm a Stripe payment by ID. |
| `capturePaymentIntent(id: string, fieldsJson: string): string` | `string` | Collect money that an earlier Stripe payment set aside. |
| `cancelPaymentIntent(id: string, fieldsJson: string): string` | `string` | Cancel a Stripe payment by ID. |
| `createSetupIntent(fieldsJson: string): string` | `string` | Start saving a card for later from a JSON object of fields. |
| `getSetupIntent(id: string): string` | `string` | Read a Stripe setup intent by ID. |
| `getPaymentMethod(id: string): string` | `string` | Read a saved Stripe payment method by ID. |
| `listPaymentMethods(id: string): string` | `string` | List the payment methods saved for a Stripe customer. |
| `attachPaymentMethod(id: string, fieldsJson: string): string` | `string` | Save a payment method for the customer named in the fields. |
| `detachPaymentMethod(id: string): string` | `string` | Remove a saved payment method from its Stripe customer. |
| `createCheckoutSession(fieldsJson: string): string` | `string` | Create a Stripe Checkout page from a JSON object of fields. |
| `getCheckoutSession(id: string): string` | `string` | Read a Stripe Checkout session by ID. |
| `createPortalSession(fieldsJson: string): string` | `string` | Create a page where a customer manages their billing. |
| `createSubscription(fieldsJson: string): string` | `string` | Start a Stripe subscription from a JSON object of fields. |
| `getSubscription(id: string): string` | `string` | Read a Stripe subscription by ID. |
| `updateSubscription(id: string, fieldsJson: string): string` | `string` | Change a Stripe subscription by ID from a JSON object of fields. |
| `cancelSubscription(id: string): string` | `string` | End a Stripe subscription now. |
| `createInvoiceItem(fieldsJson: string): string` | `string` | Add a line to a customer's next Stripe invoice. |
| `createInvoice(fieldsJson: string): string` | `string` | Create a draft Stripe invoice from a JSON object of fields. |
| `getInvoice(id: string): string` | `string` | Read a Stripe invoice by ID. |
| `finalizeInvoice(id: string): string` | `string` | Finish a draft Stripe invoice so it can be paid. |
| `payInvoice(id: string, fieldsJson: string): string` | `string` | Collect payment for a Stripe invoice. |
| `createTransfer(fieldsJson: string): string` | `string` | Send money to a connected Stripe account. |
| `createConnectionToken(): string` | `string` | Create a short-lived token that a Stripe card reader app needs. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Stripe with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Stripe with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:slack

Post, update and read messages in Slack.

Example: `postMessage("cafe", "Tea is ready")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `postMessage(channel: string, text: string): string` | `string` | Post a message to a Slack channel. |
| `updateMessage(channel: string, ts: string, text: string): string` | `string` | Change a Slack message. |
| `listChannels(): string` | `string` | List Slack channels as JSON. |
| `getUser(id: string): string` | `string` | Read a Slack user by ID. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Slack with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Slack with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:twilio

Send texts, make calls, manage numbers and check sign-in codes.

Example: `sendSms("+15555550100", "+15555550101", "Tea is ready")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `sendSms(to: string, from: string, body: string): string` | `string` | Send a text message with Twilio. |
| `getMessage(sid: string): string` | `string` | Read a Twilio message by SID. |
| `listMessages(): string` | `string` | List recent Twilio messages as JSON. |
| `sendMessage(fieldsJson: string): string` | `string` | Send a text or picture message with the fields you choose. |
| `createCall(fieldsJson: string): string` | `string` | Start a phone call. |
| `getCall(sid: string): string` | `string` | Read a phone call by SID. |
| `updateCall(sid: string, fieldsJson: string): string` | `string` | Change or end a phone call. |
| `searchNumbers(country: string, areaCode: string): string` | `string` | List local phone numbers for sale in a country and area code. |
| `buyNumber(fieldsJson: string): string` | `string` | Buy a phone number. Twilio charges for it. |
| `listNumbers(): string` | `string` | List the phone numbers that you own. |
| `updateNumber(sid: string, fieldsJson: string): string` | `string` | Change the settings of a phone number. |
| `releaseNumber(sid: string): string` | `string` | Give up a phone number. |
| `createMessagingService(fieldsJson: string): string` | `string` | Create a messaging service that sends from a group of numbers. |
| `listMessagingServices(): string` | `string` | List your messaging services. |
| `addServiceNumber(serviceSid: string, fieldsJson: string): string` | `string` | Add a phone number to a messaging service. |
| `startVerification(serviceSid: string, to: string, channel: string): string` | `string` | Send someone a sign-in code with Twilio Verify. |
| `checkVerification(serviceSid: string, to: string, code: string): string` | `string` | Check the code that someone typed. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Twilio with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Twilio with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:sendgrid

Send an email with SendGrid.

Example: `sendEmail("{\"personalizations\":[]}")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `sendEmail(mailJson: string): string` | `string` | Send an email with SendGrid from a JSON body. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of SendGrid with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of SendGrid with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:resend

Send an email with Resend and read the saved message.

Example: `sendEmail("{\"from\":\"cafe@example.com\",\"to\":[\"guest@example.com\"],\"subject\":\"Tea\",\"text\":\"Ready\"}")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `sendEmail(mailJson: string): string` | `string` | Send an email with Resend from a JSON body. |
| `getEmail(id: string): string` | `string` | Read a Resend email by ID. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Resend with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Resend with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:discord

Send, edit and delete messages in Discord.

Example: `sendMessage("123", "Tea is ready")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `sendMessage(channelId: string, content: string): string` | `string` | Post a message to a Discord channel. |
| `getChannel(channelId: string): string` | `string` | Read a Discord channel by ID. |
| `editMessage(channelId: string, messageId: string, content: string): string` | `string` | Change a Discord message. |
| `deleteMessage(channelId: string, messageId: string): string` | `string` | Delete a Discord message. |
| `getMe(): string` | `string` | Read the Discord bot that owns the token. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Discord with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Discord with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:openai

Ask OpenAI for a chat reply, embeddings or the model list.

Example: `chat("{\"model\":\"gpt-4.1-mini\",\"messages\":[]}")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `chat(bodyJson: string): string` | `string` | Send a chat request to OpenAI as JSON. |
| `embeddings(bodyJson: string): string` | `string` | Ask OpenAI for embeddings from a JSON body. |
| `listModels(): string` | `string` | List OpenAI models as JSON. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of OpenAI with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of OpenAI with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:anthropic

Ask Anthropic for a message reply.

Example: `messages("{\"model\":\"claude-3-5-haiku-latest\",\"max_tokens\":32,\"messages\":[]}")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `messages(bodyJson: string): string` | `string` | Send a message request to Anthropic as JSON. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Anthropic with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Anthropic with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:xai

Ask xAI for a chat reply or the model list.

Example: `chat("{\"model\":\"grok-2\",\"messages\":[]}")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `chat(bodyJson: string): string` | `string` | Send a chat request to xAI as JSON. |
| `listModels(): string` | `string` | List xAI models as JSON. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of xAI with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of xAI with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:github

Read a GitHub repository, issues, pull requests and users.

Example: `getRepo("cafe", "menu")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getRepo(owner: string, repo: string): string` | `string` | Read a GitHub repository. |
| `listIssues(owner: string, repo: string): string` | `string` | List issues in a GitHub repository. |
| `createIssue(owner: string, repo: string, issueJson: string): string` | `string` | Create a GitHub issue from a JSON body. |
| `getUser(login: string): string` | `string` | Read a GitHub user by login. |
| `listPulls(owner: string, repo: string): string` | `string` | List pull requests in a GitHub repository. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of GitHub with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of GitHub with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:linear

Query Linear and create or read an issue.

Example: `query("{\"query\":\"{ viewer { id } }\"}")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `query(bodyJson: string): string` | `string` | Send a GraphQL request to Linear as JSON. |
| `createIssue(issueJson: string): string` | `string` | Create a Linear issue from a JSON body. |
| `getIssue(id: string): string` | `string` | Read a Linear issue by ID. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Linear with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Linear with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:notion

Read, search and create Notion pages.

Example: `getPage("page-id")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getPage(id: string): string` | `string` | Read a Notion page by ID. |
| `queryDatabase(id: string, bodyJson: string): string` | `string` | Query a Notion database with a JSON body. |
| `createPage(bodyJson: string): string` | `string` | Create a Notion page from a JSON body. |
| `search(bodyJson: string): string` | `string` | Search Notion with a JSON body. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Notion with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Notion with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:hubspot

Read, create and update HubSpot contacts.

Example: `getContact("123")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `getContact(id: string): string` | `string` | Read a HubSpot contact by ID. |
| `createContact(bodyJson: string): string` | `string` | Create a HubSpot contact from a JSON body. |
| `updateContact(id: string, bodyJson: string): string` | `string` | Update a HubSpot contact from a JSON body. |
| `listContacts(): string` | `string` | List HubSpot contacts as JSON. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of HubSpot with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of HubSpot with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:salesforce

Query Salesforce and read, create or update a record.

Example: `query("SELECT Id FROM Account")`

Guide: `docs/language/services.md`

| Function | Result | What it does |
| --- | --- | --- |
| `query(soql: string): string` | `string` | Run a Salesforce SOQL query. |
| `getRecord(sobject: string, id: string): string` | `string` | Read a Salesforce record by type and ID. |
| `createRecord(sobject: string, bodyJson: string): string` | `string` | Create a Salesforce record from a JSON body. |
| `updateRecord(sobject: string, id: string, bodyJson: string): string` | `string` | Update a Salesforce record from a JSON body. |
| `request(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Salesforce with your key and return the reply as text. |
| `requestBytes(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Call any path of Salesforce with your key and return a file as base64. |
| `requestFull(method: GET \| POST \| PUT \| PATCH \| DELETE, path: string, body: string): string` | `string` | Do the same as request and return the status, the headers and the body as JSON. |

## blasto:cgi

Read a URL-encoded POST form in a native CGI program.

Example: `formField("name")`

Guide: `docs/language/web.md`

| Function | Result | What it does |
| --- | --- | --- |
| `formField(name: string): string` | `string` | Read one field from a POST body of up to 8192 bytes. Reject missing or duplicate fields. |

## blasto:fs

Read and save files on the computer that runs the program.

Example: `readBytes("photo.png")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `readBytes(path: string): bytes` | `bytes` | Read up to 1 MiB, including binary data. |
| `readText(path: string): string` | `string` | Read a UTF-8 file. Fail if it is missing, too large or not text. |
| `writeText(path: string, content: string): string` | `string` | Replace a file or create a new one. Return OK. |
| `appendText(path: string, content: string): string` | `string` | Add text to the end of a file or create a new one. Return OK. |
| `writeBytes(path: string, content: bytes): string` | `string` | Save bytes, such as a photo, in a new or existing file. Return OK. |
| `appendBytes(path: string, content: bytes): string` | `string` | Add bytes to the end of a file or create a new one. Return OK. |
| `readBase64(path: string): string` | `string` | Read any file of up to 16 MiB as base64 text. |
| `writeBase64(path: string, content: string): string` | `string` | Save base64 text of up to 16 MiB as the file it stands for. Return OK. |
| `readPart(path: string, start: u32, size: u32): bytes` | `bytes` | Read some bytes of a large file, from a start and up to a size. |
| `exists(path: string): boolean` | `boolean` | Return true if a file or folder has this path. |
| `fileInfo(path: string): string` | `string` | Return the size, the time of the last change and if it is a folder, as JSON. |
| `copyFile(path: string, newPath: string): string` | `string` | Copy a file. A file at the new path is replaced. Return OK. |
| `moveFile(path: string, newPath: string): string` | `string` | Move or rename a file. A file at the new path is replaced. Return OK. |
| `removeFile(path: string): string` | `string` | Delete a file. Folders stay. Return OK. |
| `createDir(path: string): string` | `string` | Create a folder and any missing parents. An existing folder is fine. |
| `removeDir(path: string): string` | `string` | Delete an empty folder. Return OK. |
| `listDir(path: string): string` | `string` | Return a JSON array of names in a folder, in order. |

## blasto:path

Join, split and tidy file paths as text.

Example: `join("cafe", "menu.txt")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `join(base: string, child: string): string` | `string` | Join a folder and a child path. |
| `dirname(path: string): string` | `string` | Return the folder part of a path. |
| `basename(path: string): string` | `string` | Return the last name in a path. |
| `extension(path: string): string` | `string` | Return the file extension without the dot. |
| `normalize(path: string): string` | `string` | Remove . and .. from a path. |

## blasto:env

Read settings from the environment or a Worker's variables.

Example: `get("CAFE_NAME")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `get(name: string): string` | `string` | Read an environment variable. Fail if it is not set. |
| `has(name: string): boolean` | `boolean` | Return true if the variable is set. |
| `currentDir(): string` | `string` | Return the folder where the program runs. Native programs and servers only. |

## blasto:time

Read the clock, write dates and pause for a short time.

Example: `nowIso()`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `nowIso(): string` | `string` | Return the current UTC time as ISO text. |
| `nowUnixMs(): string` | `string` | Return the current time in milliseconds since 1970, as text. |
| `formatUtc(unixMs: string, pattern: string): string` | `string` | Write a Unix millisecond time with a UTC pattern. |
| `parseIso(isoText: string): string` | `string` | Turn an ISO date or time into milliseconds, as text. |
| `sleepMs(ms: string): string` | `string` | Pause, then return OK. ms is a u32. |

## blasto:json

Find a value in JSON text and tidy the text.

Example: `get("{\"name\":\"Tea\"}", "/name")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `get(jsonText: string, pointer: string): string` | `string` | Read one value from JSON with a pointer such as /items/0/name. |
| `pretty(jsonText: string): string` | `string` | Write JSON on many lines so it is easy to read. |
| `minify(jsonText: string): string` | `string` | Write JSON without extra spaces. |
| `validate(jsonText: string): boolean` | `boolean` | Return true if the text is valid JSON. |

## blasto:regex

Find and replace text with a pattern.

Example: `isMatch("[0-9]+", "Table 12")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `isMatch(pattern: string, text: string): boolean` | `boolean` | Return true if any part of the text matches the pattern. |
| `find(pattern: string, text: string): string` | `string` | Return the first match. Fail if there is none. |
| `replaceAll(pattern: string, text: string, replacement: string): string` | `string` | Replace every match. $1 to $9 stand for groups. |

## blasto:url

Take a web address apart or build one.

Example: `parse("https://example.com/menu?day=fri")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `parse(urlText: string): string` | `string` | Split a web address into a JSON object of parts. |
| `encode(text: string): string` | `string` | Encode text for use in a URL. |
| `decode(text: string): string` | `string` | Decode URL text. |
| `join(base: string, relative: string): string` | `string` | Resolve a relative address against a base URL. |

## blasto:compress

Make long text smaller with gzip.

Example: `gzip("Mint tea")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `gzip(text: string): string` | `string` | Pack text with gzip and return base64. |
| `gunzip(base64Data: string): string` | `string` | Unpack gzip data from base64. |

## blasto:process

Read arguments, run another program and set the exit code.

Example: `args()`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `args(): string` | `string` | Return the program arguments as a JSON array. The program name is omitted. |
| `run(program: string, argsJson: string): string` | `string` | Run another program and return JSON with code, stdout and stderr. |
| `exit(code: string): void` | `void` | End a command-line program with a u32 code from 0 to 255. |

## blasto:sync

Keep values that every part of a running program can share.

Example: `set("drink", "Mint tea")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `set(name: string, value: string): string` | `string` | Save a shared value. Replace an older value. Return OK. |
| `get(name: string): string` | `string` | Read a shared value. Fail if there is none. |
| `has(name: string): boolean` | `boolean` | Return true if a shared value has this name. |
| `remove(name: string): string` | `string` | Remove a shared value. Succeed even if it was already gone. |
| `add(name: string, amount: string): string` | `string` | Add an i64 amount to a stored number and return the new total. |
| `swap(name: string, value: string): string` | `string` | Replace a shared value and return the previous text, or empty text. |

## blasto:crypto

Hash, lock, sign and encode text, and make random values.

Example: `sha256Bytes(Bytes.fromString("Tea"))`

Guide: `docs/language/crypto.md`

| Function | Result | What it does |
| --- | --- | --- |
| `sha256Bytes(data: bytes): string` | `string` | Return the SHA-256 fingerprint of raw bytes as lowercase hex. |
| `sha256(text: string): string` | `string` | Return a SHA-256 fingerprint as 64 lowercase hex digits. |
| `sha512(text: string): string` | `string` | Return a SHA-512 fingerprint as 128 lowercase hex digits. |
| `hmacSha256(text: string): string` | `string` | Return an HMAC-SHA256 code as 64 lowercase hex digits. |
| `verifyHmacSha256(text: string, code: string): boolean` | `boolean` | Return true if the HMAC matches and false if not. |
| `hmacSha1(text: string): string` | `string` | Return an HMAC-SHA1 code as 40 lowercase hex digits, for services that still use it. |
| `verifyHmacSha1(text: string, code: string): boolean` | `boolean` | Return true if the HMAC-SHA1 code matches and false if not. |
| `verifyEd25519(text: string, signature: string, publicKey: string): boolean` | `boolean` | Return true if an Ed25519 signature matches the text and the public key, and false if not. |
| `signJwt(claimsJson: string, keyId: string): string` | `string` | Sign a token with a private key and return it. Add a key ID, or empty text for none. |
| `verifyJwt(token: string, keysJson: string, issuer: string, audience: string): string` | `string` | Check a sign-in token against public keys, an issuer and an audience, and return its claims as JSON. |
| `encrypt(plaintext: string): string` | `string` | Lock text with AES-GCM and return base64. |
| `decrypt(encrypted: string): string` | `string` | Open text locked by encrypt. Fail if the text or key is wrong. |
| `hashPassword(password: string): string` | `string` | Return an Argon2id password hash. Native programs and servers only. |
| `verifyPassword(password: string, hash: string): boolean` | `boolean` | Return true if the password matches the saved hash. Native programs and servers only. |
| `randomBytes(count: u32): string` | `string` | Return random bytes as lowercase hex, two digits for each byte. |
| `randomUuid(): string` | `string` | Return a random version 4 ID. |
| `base64Encode(text: string): string` | `string` | Encode text as base64. |
| `base64Decode(encoded: string): string` | `string` | Decode base64 text. |
| `base64UrlEncode(text: string): string` | `string` | Encode text as web-safe base64. |
| `base64UrlDecode(encoded: string): string` | `string` | Decode web-safe base64 text. |
| `hexEncode(text: string): string` | `string` | Encode text as lowercase hex. |
| `hexDecode(encoded: string): string` | `string` | Decode hex text. |

## blasto:oauth

Let people connect their own accounts, and keep them encrypted.

Example: `start("google", "https://cafe.test/connected", "https://www.googleapis.com/auth/calendar")`

Guide: `docs/language/oauth.md`

| Function | Result | What it does |
| --- | --- | --- |
| `start(service: google \| microsoft \| slack \| github \| dropbox \| hubspot \| notion \| airtable \| x \| shopify \| salesforce \| quickbooks \| linear \| discord \| asana \| calendly \| clickup \| figma \| intercom \| linkedin \| meta \| reddit \| spotify \| square \| tiktok \| zendesk \| jira \| docusign \| xero \| coinbase, returnUrl: string, scopes: string): string` | `string` | Begin a sign-in and return encrypted text to keep with this person's visit. |
| `signInUrl(pending: string): string` | `string` | Return the page where the person signs in. |
| `finish(pending: string, query: string): string` | `string` | Check the values in the return address and return the connected account as encrypted text. |
| `fresh(account: string): string` | `string` | Return the account, renewed if its token ends soon. Save the result. |
| `describe(account: string): string` | `string` | Return the service, scopes, ID and end of an account as JSON, without any token. |
| `signOut(account: string): string` | `string` | Ask the service to end this account's access. |

## blasto:csv

Read and write rows for a spreadsheet.

Example: `parse("name,price
Tea,3")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `parse(csvText: string): string` | `string` | Read CSV text and return a JSON list of rows, where every cell is text. |
| `parseRecords(csvText: string): string` | `string` | Read CSV text whose first row names the columns and return a JSON list of objects. |
| `stringify(jsonText: string): string` | `string` | Turn a JSON list of rows into CSV text. |
| `stringifyRecords(jsonText: string): string` | `string` | Turn a JSON list of objects into CSV text, with their names in the first row. |

## blasto:yaml

Read and write YAML settings as JSON text.

Example: `parse("name: Tea")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `parse(yamlText: string): string` | `string` | Read YAML text and return it as JSON text. |
| `stringify(jsonText: string): string` | `string` | Turn JSON text into YAML text. |

## blasto:toml

Read and write TOML settings as JSON text.

Example: `parse("name = \"Tea\"")`

Guide: `docs/language/core-modules.md`

| Function | Result | What it does |
| --- | --- | --- |
| `parse(tomlText: string): string` | `string` | Read TOML text and return it as JSON text. |
| `stringify(jsonText: string): string` | `string` | Turn JSON text into TOML text. |

