# blasto:mscalendar

List Outlook calendar events and add a booking.

Example: `listEvents("tasting")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listEvents

`listEvents(query: string): string`

List events with these words in the title.

Example: `listEvents("tasting")`

## getEvent

`getEvent(id: string): string`

Read one event by ID.

Example: `getEvent("event-1")`

## createEvent

`createEvent(json: string): string`

Create an event from JSON.

Example: `createEvent("{\"subject\":\"Tasting\"}")`

## updateEvent

`updateEvent(id: string, json: string): string`

Update an event from JSON.

Example: `updateEvent("event-1", "{\"subject\":\"Tasting\"}")`

## deleteEvent

`deleteEvent(id: string): string`

Delete an event.

Example: `deleteEvent("event-1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Microsoft Calendar with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Microsoft Calendar with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
