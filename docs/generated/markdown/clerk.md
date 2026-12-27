# blasto:clerk

Look up and create users through the Clerk API.

Example: `getUser("user_1")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getUser

`getUser(id: string): string`

Read one user by ID.

Example: `getUser("user_1")`

## listUsers

`listUsers(query: string): string`

List users with a query string.

Example: `listUsers("limit=10")`

## createUser

`createUser(body: string): string`

Create a user from JSON.

Example: `createUser("{\"email_address\":[\"sam@example.com\"]}")`

## updateUser

`updateUser(id: string, body: string): string`

Change the fields of one user.

Example: `updateUser("user_1", "{\"first_name\":\"Sam\"}")`

## deleteUser

`deleteUser(id: string): string`

Delete one user for good.

Example: `deleteUser("user_1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Clerk with your token and return the reply as text.

Example: `request("GET", "/v1/organizations", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Clerk with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/v1/organizations", "")`
