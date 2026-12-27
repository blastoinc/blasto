# blasto:auth0

Look up and create users through the Auth0 API.

Example: `getUser("auth0|1")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getUser

`getUser(id: string): string`

Read one user by ID.

Example: `getUser("auth0|1")`

## createUser

`createUser(body: string): string`

Create a user from JSON.

Example: `createUser("{\"email\":\"sam@example.com\"}")`

## listUsers

`listUsers(query: string): string`

List users with a query string.

Example: `listUsers("q=email:sam@example.com")`

## updateUser

`updateUser(id: string, body: string): string`

Change the fields of one user.

Example: `updateUser("auth0|1", "{\"name\":\"Sam\"}")`

## deleteUser

`deleteUser(id: string): string`

Delete one user for good.

Example: `deleteUser("auth0|1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Auth0 with your token and return the reply as text.

Example: `request("GET", "/api/v2/roles", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Auth0 with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/api/v2/roles", "")`
