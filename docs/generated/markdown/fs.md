# blasto:fs

Read and save files on the computer that runs the program.

Example: `readBytes("photo.png")`

Native: yes. Workers: no. WASI: no. Browser: no.

## readBytes

`readBytes(path: string): bytes`

Read up to 1 MiB, including binary data.

Example: `readBytes("photo.png")`

## readText

`readText(path: string): string`

Read a UTF-8 file. Fail if it is missing, too large or not text.

Example: `readText("menu.txt")`

## writeText

`writeText(path: string, content: string): string`

Replace a file or create a new one. Return OK.

Example: `writeText("menu.txt", "Tea")`

## appendText

`appendText(path: string, content: string): string`

Add text to the end of a file or create a new one. Return OK.

Example: `appendText("orders.txt", "Tea\n")`

## writeBytes

`writeBytes(path: string, content: bytes): string`

Save bytes, such as a photo, in a new or existing file. Return OK.

Example: `writeBytes("photo.png", photo)`

## appendBytes

`appendBytes(path: string, content: bytes): string`

Add bytes to the end of a file or create a new one. Return OK.

Example: `appendBytes("photo.png", more)`

## readBase64

`readBase64(path: string): string`

Read any file of up to 16 MiB as base64 text.

Example: `readBase64("film.mp4")`

## writeBase64

`writeBase64(path: string, content: string): string`

Save base64 text of up to 16 MiB as the file it stands for. Return OK.

Example: `writeBase64("film.mp4", film)`

## readPart

`readPart(path: string, start: u32, size: u32): bytes`

Read some bytes of a large file, from a start and up to a size.

Example: `readPart("film.mp4", 0, 65536)`

## exists

`exists(path: string): boolean`

Return true if a file or folder has this path.

Example: `exists("menu.txt")`

## fileInfo

`fileInfo(path: string): string`

Return the size, the time of the last change and if it is a folder, as JSON.

Example: `fileInfo("menu.txt")`

## copyFile

`copyFile(path: string, newPath: string): string`

Copy a file. A file at the new path is replaced. Return OK.

Example: `copyFile("menu.txt", "backup.txt")`

## moveFile

`moveFile(path: string, newPath: string): string`

Move or rename a file. A file at the new path is replaced. Return OK.

Example: `moveFile("menu.txt", "old.txt")`

## removeFile

`removeFile(path: string): string`

Delete a file. Folders stay. Return OK.

Example: `removeFile("menu.txt")`

## createDir

`createDir(path: string): string`

Create a folder and any missing parents. An existing folder is fine.

Example: `createDir("orders")`

## removeDir

`removeDir(path: string): string`

Delete an empty folder. Return OK.

Example: `removeDir("orders")`

## listDir

`listDir(path: string): string`

Return a JSON array of names in a folder, in order.

Example: `listDir("orders")`
