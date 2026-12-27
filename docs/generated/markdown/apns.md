# blasto:apns

Call Apple Push Notification service from a Blasto program.

Example: `send("123", "{}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## send

`send(id: string, json: string): string`

Send items on Apple Push Notification service and return the reply as text.

Example: `send("123", "{}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Apple Push Notification service with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Apple Push Notification service with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
