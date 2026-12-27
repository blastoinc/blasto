# blasto:square

List payments and save a customer in Square.

Example: `listPayments("limit=10")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listPayments

`listPayments(query: string): string`

List payments that match the fields.

Example: `listPayments("limit=10")`

## getPayment

`getPayment(id: string): string`

Read one payment by ID.

Example: `getPayment("pay-1")`

## listCustomers

`listCustomers(query: string): string`

List customers that match the fields.

Example: `listCustomers("limit=10")`

## createCustomer

`createCustomer(json: string): string`

Create a customer from JSON.

Example: `createCustomer("{\"given_name\":\"Sam\"}")`

## listCatalog

`listCatalog(query: string): string`

List catalog items.

Example: `listCatalog("")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Square with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Square with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
