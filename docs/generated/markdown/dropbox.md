# blasto:dropbox

Save, read and list text files in Dropbox.

Example: `download("/menu.txt")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## download

`download(path: string): string`

Read a text file from Dropbox. Fail if there is none.

Example: `download("/menu.txt")`

## downloadBytes

`downloadBytes(path: string): string`

Read any file from Dropbox as base64. Fail if there is none.

Example: `downloadBytes("/menu.pdf")`

## upload

`upload(path: string, body: string): string`

Save a text file. Replace an older file and create missing folders.

Example: `upload("/menu.txt", "Tea")`

## deleteFile

`deleteFile(path: string): string`

Delete a file. If the path is a folder, delete everything in it.

Example: `deleteFile("/menu.txt")`

## listFolder

`listFolder(path: string): string`

List a folder as JSON with the name, path and type of each entry.

Example: `listFolder("/")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Dropbox with your token and return the reply as text.

Example: `request("POST", "/2/sharing/create_shared_link_with_settings", "{\"path\":\"/menu.txt\"}")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Dropbox with your token and return a file as base64.

Example: `requestBytes("POST", "/2/files/download", "{\"path\":\"/menu.pdf\"}")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("POST", "/2/sharing/create_shared_link_with_settings", "{\"path\":\"/menu.txt\"}")`
