# blasto:amazon

List Amazon orders and look up a catalog item.

Example: `listOrders("createdAfter=2026-12-01T00:00:00Z")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listOrders

`listOrders(query: string): string`

List orders. Name a start time in the fields.

Example: `listOrders("createdAfter=2026-12-01T00:00:00Z")`

## getOrder

`getOrder(id: string): string`

Read one order by ID.

Example: `getOrder("order-1")`

## listCatalog

`listCatalog(query: string): string`

Find catalog items by words.

Example: `listCatalog("green tea")`

## getCatalogItem

`getCatalogItem(id: string): string`

Read one catalog item by its Amazon ID.

Example: `getCatalogItem("B000000000")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Amazon Selling Partner with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Amazon Selling Partner with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
