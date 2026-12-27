# blasto:applepay

Call Apple Pay from a Blasto program.

Example: `startSession("{}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## startSession

`startSession(json: string): string`

Start session on Apple Pay and return the reply as text.

Example: `startSession("{}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Apple Pay with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Apple Pay with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
