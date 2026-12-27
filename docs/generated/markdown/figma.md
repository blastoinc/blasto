# blasto:figma

Call Figma from a Blasto program.

Example: `getFile("123")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getFile

`getFile(id: string): string`

Read file on Figma and return the reply as text.

Example: `getFile("123")`

## getFileNodes

`getFileNodes(id: string, ids: string): string`

Read file nodes on Figma and return the reply as text.

Example: `getFileNodes("123", "1,2")`

## getComments

`getComments(id: string): string`

Read comments on Figma and return the reply as text.

Example: `getComments("123")`

## postComment

`postComment(id: string, json: string): string`

Post comment on Figma and return the reply as text.

Example: `postComment("123", "{}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Figma with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Figma with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
