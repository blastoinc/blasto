# blasto:mux

Call Mux from a Blasto program.

Example: `createAsset("{}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## createAsset

`createAsset(json: string): string`

Create asset on Mux and return the reply as text.

Example: `createAsset("{}")`

## getAsset

`getAsset(id: string): string`

Read asset on Mux and return the reply as text.

Example: `getAsset("123")`

## createLiveStream

`createLiveStream(json: string): string`

Create live stream on Mux and return the reply as text.

Example: `createLiveStream("{}")`

## getLiveStream

`getLiveStream(id: string): string`

Read live stream on Mux and return the reply as text.

Example: `getLiveStream("123")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Mux with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Mux with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
