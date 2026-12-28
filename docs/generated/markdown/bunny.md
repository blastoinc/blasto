# blasto:bunny

Save text files in Bunny Storage and clear the delivery cache.

Example: `getFile("menu.txt")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getFile

`getFile(path: string): string`

Read a text file from Bunny Storage. Fail if there is none.

Example: `getFile("menu.txt")`

## getFileBytes

`getFileBytes(path: string): string`

Read any file from Bunny Storage as base64. Fail if there is none.

Example: `getFileBytes("menu.pdf")`

## putFile

`putFile(path: string, body: string): string`

Save a text file. Replace an older file and create missing folders.

Example: `putFile("menu.txt", "Tea")`

## deleteFile

`deleteFile(path: string): string`

Delete a file. If the path is a folder, delete everything in it.

Example: `deleteFile("menu.txt")`

## listFiles

`listFiles(folderPath: string): string`

List a folder as JSON with the name and type of each entry.

Example: `listFiles("/")`

## purgeCache

`purgeCache(url: string): string`

Drop saved copies of one web address from the CDN.

Example: `purgeCache("https://example.com/menu.txt")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of bunny.net with your token and return the reply as text.

Example: `request("GET", "/pullzone", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of bunny.net with your token and return a file as base64.

Example: `requestBytes("GET", "/videolibrary", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/pullzone", "")`
