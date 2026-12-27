# blasto:youtube

Search videos and list playlists on YouTube.

Example: `search("tea")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## search

`search(query: string): string`

Search videos.

Example: `search("tea")`

## getVideo

`getVideo(id: string): string`

Read one video by ID.

Example: `getVideo("video-1")`

## listPlaylists

`listPlaylists(query: string): string`

List the playlists of one channel, or your own when the text is empty.

Example: `listPlaylists("")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of YouTube with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of YouTube with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
