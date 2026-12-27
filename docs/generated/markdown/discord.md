# blasto:discord

Send, edit and delete messages in Discord.

Example: `sendMessage("123", "Tea is ready")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## sendMessage

`sendMessage(channelId: string, content: string): string`

Post a message to a Discord channel.

Example: `sendMessage("123", "Tea is ready")`

## getChannel

`getChannel(channelId: string): string`

Read a Discord channel by ID.

Example: `getChannel("123")`

## editMessage

`editMessage(channelId: string, messageId: string, content: string): string`

Change a Discord message.

Example: `editMessage("123", "456", "Tea is ready")`

## deleteMessage

`deleteMessage(channelId: string, messageId: string): string`

Delete a Discord message.

Example: `deleteMessage("123", "456")`

## getMe

`getMe(): string`

Read the Discord bot that owns the token.

Example: `getMe()`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Discord with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Discord with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
