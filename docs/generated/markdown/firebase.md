# blasto:firebase

Read and change documents through the Firebase REST API.

Example: `get("menus/today")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## get

`get(path: string): string`

Read the JSON saved at a path.

Example: `get("menus/today")`

## set

`set(path: string, document: string): string`

Save JSON at a path. Replace any older value.

Example: `set("menus/today", "{\"item\":\"Tea\"}")`

## remove

`remove(path: string): string`

Delete the value at a path.

Example: `remove("menus/today")`

## update

`update(path: string, fields: string): string`

Change some fields at a path and keep the others.

Example: `update("menus/today", "{\"price\":3}")`

## push

`push(path: string, value: string): string`

Add a value under a path and return its new name.

Example: `push("orders", "{\"item\":\"Tea\"}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Firebase with your token and return the reply as text.

Example: `request("GET", "/menus.json?shallow=true", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Firebase with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menus.json?shallow=true", "")`
