# blasto:tiktok

List videos on a TikTok account.

Example: `listVideos("")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listVideos

`listVideos(query: string): string`

List your videos. Leave the text empty for the newest 20.

Example: `listVideos("")`

## getVideo

`getVideo(id: string): string`

Read one video by ID.

Example: `getVideo("video-1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of TikTok with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of TikTok with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
