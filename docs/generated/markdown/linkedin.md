# blasto:linkedin

Read a LinkedIn profile and publish a post.

Example: `getProfile()`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getProfile

`getProfile(): string`

Read the signed-in profile.

Example: `getProfile()`

## createPost

`createPost(json: string): string`

Publish a post from JSON. The reply holds the ID.

Example: `createPost("{\"author\":\"urn:li:person:1\",\"commentary\":\"Tea today\",\"visibility\":\"PUBLIC\",\"lifecycleState\":\"PUBLISHED\",\"distribution\":{\"feedDistribution\":\"MAIN_FEED\"}}")`

## getPost

`getPost(id: string): string`

Read one post by its LinkedIn name.

Example: `getPost("urn:li:share:1")`

## deletePost

`deletePost(id: string): string`

Delete a post by its LinkedIn name.

Example: `deletePost("urn:li:share:1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of LinkedIn with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of LinkedIn with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
