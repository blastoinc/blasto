# blasto:xero

Call Xero from a Blasto program.

Example: `getOrganisation()`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getOrganisation

`getOrganisation(): string`

Read organisation on Xero and return the reply as text.

Example: `getOrganisation()`

## getInvoices

`getInvoices(): string`

Read invoices on Xero and return the reply as text.

Example: `getInvoices()`

## createInvoice

`createInvoice(json: string): string`

Create invoice on Xero and return the reply as text.

Example: `createInvoice("{}")`

## getContacts

`getContacts(): string`

Read contacts on Xero and return the reply as text.

Example: `getContacts()`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Xero with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Xero with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
