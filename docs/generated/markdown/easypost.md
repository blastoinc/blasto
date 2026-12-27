# blasto:easypost

Call EasyPost from a Blasto program.

Example: `createShipment("{}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## createShipment

`createShipment(json: string): string`

Create shipment on EasyPost and return the reply as text.

Example: `createShipment("{}")`

## buyShipment

`buyShipment(id: string, json: string): string`

Buy shipment on EasyPost and return the reply as text.

Example: `buyShipment("123", "{}")`

## getTracker

`getTracker(id: string): string`

Read tracker on EasyPost and return the reply as text.

Example: `getTracker("123")`

## createTracker

`createTracker(json: string): string`

Create tracker on EasyPost and return the reply as text.

Example: `createTracker("{}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of EasyPost with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of EasyPost with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
