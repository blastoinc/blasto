# blasto:linear

Query Linear and create or read an issue.

Example: `query("{\"query\":\"{ viewer { id } }\"}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## query

`query(bodyJson: string): string`

Send a GraphQL request to Linear as JSON.

Example: `query("{\"query\":\"{ viewer { id } }\"}")`

## createIssue

`createIssue(issueJson: string): string`

Create a Linear issue from a JSON body.

Example: `createIssue("{\"title\":\"Tea\"}")`

## getIssue

`getIssue(id: string): string`

Read a Linear issue by ID.

Example: `getIssue("issue-id")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Linear with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Linear with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
