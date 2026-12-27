# blasto:cloudinary

Call Cloudinary from a Blasto program.

Example: `upload("123", "{}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## upload

`upload(id: string, json: string): string`

Upload items on Cloudinary and return the reply as text.

Example: `upload("123", "{}")`

## getResource

`getResource(id: string, id2: string): string`

Read resource on Cloudinary and return the reply as text.

Example: `getResource("123", "abc")`

## deleteResource

`deleteResource(id: string, id2: string): string`

Delete one image by its public ID and return the reply as text.

Example: `deleteResource("cafe", "menu/tea")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Cloudinary with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Cloudinary with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
