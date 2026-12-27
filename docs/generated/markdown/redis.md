# blasto:redis

Save text or files under a name, wait for messages, or send any Redis command.

Example: `get("drink")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## get

`get(key: string): string`

Read the text saved under a key. Fail if there is none.

Example: `get("drink")`

## set

`set(key: string, value: string): string`

Save text under a key. Replace any older value.

Example: `set("drink", "Mint tea")`

## del

`del(key: string): string`

Remove a key and return how many keys were removed.

Example: `del("drink")`

## exists

`exists(key: string): string`

Return 1 if the key has a value and 0 if not.

Example: `exists("drink")`

## incr

`incr(key: string): string`

Add one to a stored number and return the new value. A Worker needs a Redis address.

Example: `incr("visits")`

## command

`command(name: string, values?: list | string): string`

Send any Redis command and return its reply. A list comes back as JSON.

Example: `command("HSET", ["menu", "tea", 3])`

## transaction

`transaction(commands: string): string`

Run several commands together and return their replies as a JSON list.

Example: `transaction("[[\"INCR\", \"visits\"], [\"EXPIRE\", \"visits\", 60]]")`

## getBytes

`getBytes(key: string): string`

Read a saved file, such as a photo, as base64 text.

Example: `getBytes("photo")`

## setBytes

`setBytes(key: string, valueBase64: string): string`

Save a file that comes as base64 text.

Example: `setBytes("photo", "/wA=")`

## subscribe

`subscribe(channels?: list | string): string`

Listen to channels and return a value for reading messages.

Example: `subscribe(["orders"])`

## next

`next(subscription: string): string`

Wait for the next message and return its text.

Example: `next(subscription)`

## nextFull

`nextFull(subscription: string): string`

Wait for the next message and return it as JSON with its channel.

Example: `nextFull(subscription)`

## close

`close(subscription: string): string`

Stop listening. Returns OK.

Example: `close(subscription)`
