# blasto:mongodb

Read and change documents in MongoDB.

Example: `find("drinks")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## find

`find(collection: string, filter?: string): string`

Return every matching document as a JSON list.

Example: `find("drinks")`

## findOne

`findOne(collection: string, filter?: string): string`

Return the first matching document as JSON. Fail if there is none.

Example: `findOne("drinks", "{\"name\":\"Tea\"}")`

## findOneAndUpdate

`findOneAndUpdate(collection: string, filter: string, update: string): string`

Change the first match and return the new version.

Example: `findOneAndUpdate("drinks", "{}", "{\"$inc\":{\"sold\":1}}")`

## findOneAndDelete

`findOneAndDelete(collection: string, filter: string): string`

Remove the first match and return it.

Example: `findOneAndDelete("drinks", "{}")`

## insertOne

`insertOne(collection: string, document: string): string`

Insert one document and return its ID.

Example: `insertOne("drinks", "{\"name\":\"Tea\"}")`

## insertMany

`insertMany(collection: string, documents: string): string`

Insert several documents and return their IDs as a JSON list.

Example: `insertMany("drinks", "[{\"name\":\"Tea\"}]")`

## updateOne

`updateOne(collection: string, filter: string, update: string): string`

Update the first match and return how many documents changed.

Example: `updateOne("drinks", "{}", "{\"$set\":{\"price\":4}}")`

## updateMany

`updateMany(collection: string, filter: string, update: string): string`

Update every match and return how many documents changed.

Example: `updateMany("drinks", "{}", "{\"$inc\":{\"price\":1}}")`

## replaceOne

`replaceOne(collection: string, filter: string, document: string): string`

Replace the first match with a new document and return how many changed.

Example: `replaceOne("drinks", "{}", "{\"name\":\"Tea\"}")`

## deleteOne

`deleteOne(collection: string, filter: string): string`

Delete the first match and return how many documents were removed.

Example: `deleteOne("drinks", "{\"name\":\"Tea\"}")`

## deleteMany

`deleteMany(collection: string, filter: string): string`

Delete every match and return how many documents were removed.

Example: `deleteMany("drinks", "{\"sold\":0}")`

## countDocuments

`countDocuments(collection: string, filter?: string): string`

Return how many documents match.

Example: `countDocuments("drinks")`

## distinct

`distinct(collection: string, field: string, filter?: string): string`

Return each different value of one field as a JSON list.

Example: `distinct("drinks", "name")`

## aggregate

`aggregate(collection: string, pipeline: string): string`

Run a list of steps, such as grouping and adding up. Return a JSON list.

Example: `aggregate("drinks", "[{\"$sort\":{\"price\":1}}]")`

## command

`command(command: string): string`

Run any database command and return its whole reply as JSON.

Example: `command("{\"ping\":1}")`

## transaction

`transaction(commands: string): string`

Run commands that all succeed or all fail. Return their replies as a JSON list.

Example: `transaction("[{\"delete\":\"drinks\",\"deletes\":[]}]")`
