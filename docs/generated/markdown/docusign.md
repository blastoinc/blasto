# blasto:docusign

List envelopes and send a document for signature.

Example: `listEnvelopes("from_date=2026-12-01")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listEnvelopes

`listEnvelopes(query: string): string`

List envelopes. Name a start date in the fields.

Example: `listEnvelopes("from_date=2026-12-01")`

## getEnvelope

`getEnvelope(id: string): string`

Read one envelope by ID.

Example: `getEnvelope("env-1")`

## createEnvelope

`createEnvelope(json: string): string`

Create an envelope from JSON.

Example: `createEnvelope("{\"emailSubject\":\"Menu\",\"status\":\"created\"}")`

## updateEnvelope

`updateEnvelope(id: string, json: string): string`

Update an envelope from JSON.

Example: `updateEnvelope("env-1", "{\"status\":\"sent\"}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of DocuSign with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of DocuSign with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
