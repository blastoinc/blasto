# blasto:paypal

Create a PayPal order and capture the payment.

Example: `createOrder("{\"intent\":\"CAPTURE\",\"purchase_units\":[{\"amount\":{\"currency_code\":\"USD\",\"value\":\"3.00\"}}]}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## createOrder

`createOrder(json: string): string`

Create an order from JSON.

Example: `createOrder("{\"intent\":\"CAPTURE\",\"purchase_units\":[{\"amount\":{\"currency_code\":\"USD\",\"value\":\"3.00\"}}]}")`

## getOrder

`getOrder(id: string): string`

Read one order by ID.

Example: `getOrder("order-1")`

## captureOrder

`captureOrder(id: string): string`

Capture payment for an order.

Example: `captureOrder("order-1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of PayPal with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of PayPal with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
