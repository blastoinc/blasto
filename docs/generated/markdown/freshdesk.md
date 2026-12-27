# blasto:freshdesk

Call Freshdesk from a Blasto program.

Example: `getTicket("123")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getTicket

`getTicket(id: string): string`

Read ticket on Freshdesk and return the reply as text.

Example: `getTicket("123")`

## createTicket

`createTicket(json: string): string`

Create ticket on Freshdesk and return the reply as text.

Example: `createTicket("{}")`

## listTickets

`listTickets(): string`

List tickets on Freshdesk and return the reply as text.

Example: `listTickets()`

## updateTicket

`updateTicket(id: string, json: string): string`

Change ticket on Freshdesk and return the reply as text.

Example: `updateTicket("123", "{}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Freshdesk with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Freshdesk with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
