# blasto:kafka

Send and read messages with Kafka, and manage topics and groups.

Example: `produce("orders", "Tea")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## produce

`produce(topic: string, message: string): string`

Send a message to a topic and return OK.

Example: `produce("orders", "Tea")`

## produceMany

`produceMany(topic: string, messages?: list | string): string`

Send several messages and return where each one was saved, as a JSON list.

Example: `produceMany("orders", ["Tea", "Pie"])`

## consume

`consume(topic: string): string`

Read the text of the messages in a topic as a JSON list.

Example: `consume("orders", { group: "kitchen" })`

## readMessages

`readMessages(topic: string): string`

Read messages with their place, key, time and headers as a JSON list.

Example: `readMessages("orders", { limit: 10 })`

## listTopics

`listTopics(): string`

Read the name of every topic as a JSON list.

Example: `listTopics()`

## describeTopic

`describeTopic(topic: string): string`

Read the first and next offset of each partition as a JSON list.

Example: `describeTopic("orders")`

## createTopic

`createTopic(topic: string): string`

Create a topic and return OK.

Example: `createTopic("orders", { partitions: 3 })`

## deleteTopic

`deleteTopic(topic: string): string`

Delete a topic and all its messages.

Example: `deleteTopic("orders")`

## setPartitions

`setPartitions(topic: string, count: u32): string`

Give a topic more partitions.

Example: `setPartitions("orders", 6)`

## getSettings

`getSettings(topic: string): string`

Read the settings of a topic as a JSON object.

Example: `getSettings("orders")`

## setSetting

`setSetting(topic: string, name: string, value: string): string`

Change one setting of a topic. An empty value goes back to the usual one.

Example: `setSetting("orders", "retention.ms", "86400000")`

## listGroups

`listGroups(): string`

Read the name of every group as a JSON list.

Example: `listGroups()`

## getOffsets

`getOffsets(group: string): string`

Read the place of a group in each topic as a JSON list.

Example: `getOffsets("kitchen")`

## saveOffset

`saveOffset(group: string, topic: string, offset: string): string`

Move a group to another place in a topic.

Example: `saveOffset("kitchen", "orders", "0")`

## deleteGroup

`deleteGroup(group: string): string`

Forget a group and its places.

Example: `deleteGroup("kitchen")`

## joinGroup

`joinGroup(group: string, topics?: list | string): string`

Share the messages of topics with other programs in a group, and return a reader.

Example: `joinGroup("kitchen", ["orders"])`

## next

`next(reader: string): string`

Read the text of the next messages in this program's share as a JSON list.

Example: `next(reader)`

## nextFull

`nextFull(reader: string): string`

Read the next messages with their topic, place, key, time and headers as a JSON list.

Example: `nextFull(reader)`

## done

`done(reader: string): string`

Save that the messages up to here are done. Returns OK.

Example: `done(reader)`

## close

`close(reader: string): string`

Leave the group, so that others take over at once. Returns OK.

Example: `close(reader)`

## command

`command(name: string, fields: string): string`

Send any Kafka request and return its whole reply as JSON.

Example: `command("DescribeCluster", "{}")`
