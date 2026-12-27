# blasto:memcached

Keep text for a short time so a program can reuse it.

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

## add

`add(key: string, value: string): string`

Save text only if the key has no value yet.

Example: `add("drink", "Mint tea")`

## replace

`replace(key: string, value: string): string`

Save text only if the key already has a value.

Example: `replace("drink", "Hot tea")`

## append

`append(key: string, value: string): string`

Put text after the saved value.

Example: `append("list", ", Cake")`

## prepend

`prepend(key: string, value: string): string`

Put text before the saved value.

Example: `prepend("list", "Tea, ")`

## del

`del(key: string): string`

Remove a key and return how many keys were removed.

Example: `del("drink")`

## incr

`incr(key: string): string`

Add one to a stored number and return the new value.

Example: `incr("visits")`

## decr

`decr(key: string): string`

Take one from a stored number and return the new value. It stops at 0.

Example: `decr("cups")`

## touch

`touch(key: string): string`

Give a saved value a new time limit.

Example: `touch("drink", { ttlSeconds: 60 })`

## getAndTouch

`getAndTouch(key: string): string`

Read a value and give it a new time limit.

Example: `getAndTouch("drink", { ttlSeconds: 60 })`

## getMany

`getMany(keys?: list | string): string`

Read several keys at once as a JSON object. Leave out keys without a value.

Example: `getMany(["tea", "cake"])`

## gets

`gets(key: string): string`

Read a value and its version as a JSON object.

Example: `gets("drink")`

## cas

`cas(key: string, value: string, version: string): string`

Save text only if nobody changed it since gets read this version.

Example: `cas("drink", "Hot tea", "7")`

## flush

`flush(): string`

Forget every value on this server.

Example: `flush()`

## stats

`stats(group?: string): string`

Read facts about the server as a JSON object, such as how many values it holds.

Example: `stats()`

## version

`version(): string`

Read the version of the server.

Example: `version()`

## getBytes

`getBytes(key: string): string`

Read a saved file, such as a photo, as base64 text.

Example: `getBytes("photo")`

## setBytes

`setBytes(key: string, valueBase64: string): string`

Save a file that comes as base64 text.

Example: `setBytes("photo", "/wA=")`

## command

`command(name: string, words?: list | string, value?: string): string`

Send any Memcached command and return its reply as JSON.

Example: `command("mg", ["drink", "v", "t"])`
