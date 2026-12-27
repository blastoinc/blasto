# blasto:meta

List posts and publish an update on a Meta page.

Example: `listPosts("page-1")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listPosts

`listPosts(id: string): string`

List posts on a page.

Example: `listPosts("page-1")`

## getPost

`getPost(id: string): string`

Read one post by ID.

Example: `getPost("post-1")`

## createPost

`createPost(id: string, json: string): string`

Publish a post from JSON.

Example: `createPost("page-1", "{\"message\":\"Tea today\"}")`

## deletePost

`deletePost(id: string): string`

Delete a post.

Example: `deletePost("post-1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Meta with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Meta with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
