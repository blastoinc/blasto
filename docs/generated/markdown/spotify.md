# blasto:spotify

Call Spotify from a Blasto program.

Example: `getTrack("123")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getTrack

`getTrack(id: string): string`

Read track on Spotify and return the reply as text.

Example: `getTrack("123")`

## search

`search(q: string): string`

Search Spotify and return the reply as text.

Example: `search("tea")`

## getPlaylist

`getPlaylist(id: string): string`

Read playlist on Spotify and return the reply as text.

Example: `getPlaylist("123")`

## getMe

`getMe(): string`

Read the signed-in Spotify account.

Example: `getMe()`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Spotify with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Spotify with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
