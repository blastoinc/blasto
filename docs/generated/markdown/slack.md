# blasto:slack

Post, update and read messages in Slack.

Example: `postMessage("cafe", "Tea is ready")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## postMessage

`postMessage(channel: string, text: string): string`

Post a message to a Slack channel.

Example: `postMessage("cafe", "Tea is ready")`

## updateMessage

`updateMessage(channel: string, ts: string, text: string): string`

Change a Slack message.

Example: `updateMessage("cafe", "123.456", "Tea is ready")`

## listChannels

`listChannels(): string`

List Slack channels as JSON.

Example: `listChannels()`

## getUser

`getUser(id: string): string`

Read a Slack user by ID.

Example: `getUser("U123")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Slack with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Slack with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
