# blasto:usps

Call USPS from a Blasto program.

Example: `track("123")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## track

`track(id: string): string`

Track items on USPS and return the reply as text.

Example: `track("123")`

## rate

`rate(json: string): string`

Get rates for items on USPS and return the reply as text.

Example: `rate("{}")`

## createLabel

`createLabel(json: string): string`

Create label on USPS and return the reply as text.

Example: `createLabel("{}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of USPS with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of USPS with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
