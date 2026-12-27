# blasto:gcontacts

Find a customer and save a new contact.

Example: `listContacts("Sam")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listContacts

`listContacts(query: string): string`

Find contacts by name, or list them when the text is empty.

Example: `listContacts("Sam")`

## getContact

`getContact(id: string): string`

Read one contact by ID.

Example: `getContact("contact-1")`

## createContact

`createContact(json: string): string`

Create a contact from JSON.

Example: `createContact("{\"name\":\"Sam\"}")`

## updateContact

`updateContact(id: string, json: string): string`

Update a contact from JSON.

Example: `updateContact("contact-1", "{\"name\":\"Sam\"}")`

## deleteContact

`deleteContact(id: string): string`

Delete a contact.

Example: `deleteContact("contact-1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Contacts with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Contacts with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
