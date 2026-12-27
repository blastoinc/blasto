# blasto:calendly

List Calendly events and cancel a booking.

Example: `getUser()`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getUser

`getUser(): string`

Read the signed-in user.

Example: `getUser()`

## listEvents

`listEvents(query: string): string`

List events. Name a user or an organization in the fields.

Example: `listEvents("user=https://api.calendly.com/users/ME")`

## getEvent

`getEvent(id: string): string`

Read one event by ID.

Example: `getEvent("event-1")`

## listInvitees

`listInvitees(id: string): string`

List invitees for an event.

Example: `listInvitees("event-1")`

## cancelEvent

`cancelEvent(id: string, json: string): string`

Cancel an event.

Example: `cancelEvent("event-1", "{\"reason\":\"Closed\"}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Calendly with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Calendly with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
