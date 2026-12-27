# blasto:reddit

List posts and submit a post on Reddit.

Example: `listPosts("tea")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listPosts

`listPosts(query: string): string`

List the hot posts of one community.

Example: `listPosts("tea")`

## getPost

`getPost(id: string): string`

Read one post by ID.

Example: `getPost("post-1")`

## submitPost

`submitPost(json: string): string`

Submit a post from JSON.

Example: `submitPost("{\"sr\":\"tea\",\"kind\":\"self\",\"title\":\"Tea\",\"text\":\"Hi\"}")`

## comment

`comment(json: string): string`

Add a comment from JSON.

Example: `comment("{\"thing_id\":\"t3_abc\",\"text\":\"Thanks\"}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Reddit with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Reddit with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
