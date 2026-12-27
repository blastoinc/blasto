# blasto:hubspot

Read, create and update HubSpot contacts.

Example: `getContact("123")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getContact

`getContact(id: string): string`

Read a HubSpot contact by ID.

Example: `getContact("123")`

## createContact

`createContact(bodyJson: string): string`

Create a HubSpot contact from a JSON body.

Example: `createContact("{\"properties\":{}}")`

## updateContact

`updateContact(id: string, bodyJson: string): string`

Update a HubSpot contact from a JSON body.

Example: `updateContact("123", "{\"properties\":{}}")`

## listContacts

`listContacts(): string`

List HubSpot contacts as JSON.

Example: `listContacts()`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of HubSpot with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of HubSpot with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
