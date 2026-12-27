# blasto:cloudkit

Call CloudKit from a Blasto program.

Example: `queryRecords("123", "{}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## queryRecords

`queryRecords(id: string, json: string): string`

Call queryRecords on CloudKit and return the reply as text.

Example: `queryRecords("123", "{}")`

## lookupRecords

`lookupRecords(id: string, json: string): string`

Look up records on CloudKit and return the reply as text.

Example: `lookupRecords("123", "{}")`

## modifyRecords

`modifyRecords(id: string, json: string): string`

Change records on CloudKit and return the reply as text.

Example: `modifyRecords("123", "{}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of CloudKit with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of CloudKit with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
