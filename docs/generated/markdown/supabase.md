# blasto:supabase

Read and change tables through the Supabase REST API.

Example: `select("menu", "select=name")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## select

`select(table: string, query: string): string`

Read rows from a table with a PostgREST query.

Example: `select("menu", "select=name")`

## insert

`insert(table: string, row: string): string`

Insert one JSON row into a table.

Example: `insert("menu", "{\"name\":\"Tea\"}")`

## update

`update(table: string, query: string, row: string): string`

Change matching rows with a JSON object.

Example: `update("menu", "name=eq.Tea", "{\"price\":3}")`

## remove

`remove(table: string, query: string): string`

Delete matching rows from a table.

Example: `remove("menu", "name=eq.Tea")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Supabase with your token and return the reply as text.

Example: `request("GET", "/rest/v1/menu?select=name", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Supabase with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/rest/v1/menu?select=name", "")`
