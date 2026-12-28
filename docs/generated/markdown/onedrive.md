# blasto:onedrive

Save a menu file in OneDrive and read it back.

Example: `listFiles("menu")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listFiles

`listFiles(query: string): string`

Find files by name, or list the top folder when the text is empty.

Example: `listFiles("menu")`

## download

`download(id: string): string`

Read a text file by its ID.

Example: `download("01MENU")`

## downloadBytes

`downloadBytes(id: string): string`

Read any file from OneDrive as base64. Fail if there is none.

Example: `downloadBytes("01MENU")`

## upload

`upload(name: string, body: string): string`

Save a file. Replace an older file with the same name.

Example: `upload("menu.txt", "Tea")`

## deleteFile

`deleteFile(id: string): string`

Delete a file by its ID.

Example: `deleteFile("01MENU")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of OneDrive with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of OneDrive with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
