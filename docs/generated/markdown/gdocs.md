# blasto:gdocs

Create a menu document and read its text back.

Example: `getDocument("doc-1")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getDocument

`getDocument(id: string): string`

Read a document by ID.

Example: `getDocument("doc-1")`

## createDocument

`createDocument(json: string): string`

Create a document from JSON.

Example: `createDocument("{\"title\":\"Menu\"}")`

## updateDocument

`updateDocument(id: string, json: string): string`

Update a document from JSON.

Example: `updateDocument("doc-1", "{\"title\":\"Menu\"}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Docs with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Docs with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
