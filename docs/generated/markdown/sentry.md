# blasto:sentry

Send error reports to Sentry.

Example: `capture("menu missing")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## capture

`capture(message: string): string`

Send one error message.

Example: `capture("menu missing")`

## event

`event(body: string): string`

Send one JSON event.

Example: `event("{\"message\":\"menu missing\"}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Sentry with your token and return the reply as text.

Example: `request("GET", "/api/0/organizations/", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Sentry with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/api/0/organizations/", "")`
