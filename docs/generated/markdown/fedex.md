# blasto:fedex

Call FedEx from a Blasto program.

Example: `track("{}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## track

`track(json: string): string`

Track items on FedEx and return the reply as text.

Example: `track("{}")`

## rate

`rate(json: string): string`

Get rates for items on FedEx and return the reply as text.

Example: `rate("{}")`

## ship

`ship(json: string): string`

Ship items on FedEx and return the reply as text.

Example: `ship("{}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of FedEx with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of FedEx with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
