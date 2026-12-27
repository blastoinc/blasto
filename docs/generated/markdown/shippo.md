# blasto:shippo

Call Shippo from a Blasto program.

Example: `createShipment("{}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## createShipment

`createShipment(json: string): string`

Create shipment on Shippo and return the reply as text.

Example: `createShipment("{}")`

## getRates

`getRates(id: string): string`

Read rates on Shippo and return the reply as text.

Example: `getRates("123")`

## createTransaction

`createTransaction(json: string): string`

Create transaction on Shippo and return the reply as text.

Example: `createTransaction("{}")`

## getTracking

`getTracking(id: string, id2: string): string`

Read tracking on Shippo and return the reply as text.

Example: `getTracking("123", "abc")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Shippo with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Shippo with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
