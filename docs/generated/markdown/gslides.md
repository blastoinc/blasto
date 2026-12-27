# blasto:gslides

Create a short slide deck for the daily specials.

Example: `getPresentation("deck-1")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getPresentation

`getPresentation(id: string): string`

Read a slide deck by ID.

Example: `getPresentation("deck-1")`

## createPresentation

`createPresentation(json: string): string`

Create a slide deck from JSON.

Example: `createPresentation("{\"title\":\"Specials\"}")`

## updatePresentation

`updatePresentation(id: string, json: string): string`

Update a slide deck from JSON.

Example: `updatePresentation("deck-1", "{\"title\":\"Specials\"}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Slides with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Slides with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
