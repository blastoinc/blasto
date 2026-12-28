# blasto:gdrive

Save, read and find text files in Google Drive.

Example: `download("file-id")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## download

`download(fileId: string): string`

Read a text file from Google Drive by ID.

Example: `download("file-id")`

## downloadBytes

`downloadBytes(fileId: string): string`

Read any file from Google Drive as base64. Fail if there is none.

Example: `downloadBytes("file-id")`

## upload

`upload(name: string, body: string): string`

Create a text file in the top folder and return its ID.

Example: `upload("menu.txt", "Tea")`

## deleteFile

`deleteFile(fileId: string): string`

Delete a file permanently. A folder ID deletes the files in it too.

Example: `deleteFile("file-id")`

## listFiles

`listFiles(query: string): string`

Find files and return JSON with the id, name and mimeType of each.

Example: `listFiles("name = 'menu.txt'")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Drive with your token and return the reply as text.

Example: `request("GET", "/drive/v3/about?fields=user", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Google Drive with your token and return a file as base64.

Example: `requestBytes("GET", "/drive/v3/files/file-id?alt=media", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/drive/v3/about?fields=user", "")`
