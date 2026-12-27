# blasto:quickbooks

Call QuickBooks from a Blasto program.

Example: `getCompany("123")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getCompany

`getCompany(id: string): string`

Read company on QuickBooks and return the reply as text.

Example: `getCompany("123")`

## getInvoice

`getInvoice(companyId: string, id: string): string`

Read invoice on QuickBooks and return the reply as text.

Example: `getInvoice("c1", "123")`

## createInvoice

`createInvoice(id: string, json: string): string`

Create invoice on QuickBooks and return the reply as text.

Example: `createInvoice("123", "{}")`

## query

`query(id: string, query: string): string`

Run a query on QuickBooks and return the reply as text.

Example: `query("123", "tea")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of QuickBooks with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of QuickBooks with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
