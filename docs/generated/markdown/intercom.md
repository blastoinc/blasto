# blasto:intercom

Call Intercom from a Blasto program.

Example: `getContact("123")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getContact

`getContact(id: string): string`

Read contact on Intercom and return the reply as text.

Example: `getContact("123")`

## createContact

`createContact(json: string): string`

Create contact on Intercom and return the reply as text.

Example: `createContact("{}")`

## listConversations

`listConversations(): string`

List conversations on Intercom and return the reply as text.

Example: `listConversations()`

## reply

`reply(id: string, json: string): string`

Reply with items on Intercom and return the reply as text.

Example: `reply("123", "{}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Intercom with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Intercom with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
