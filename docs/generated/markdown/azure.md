# blasto:azure

Save files, send messages and read secrets on Azure.

Example: `blobGet("cafe", "menu.txt")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## blobGet

`blobGet(container: string, blob: string): string`

Read a text blob. Fail if there is none.

Example: `blobGet("cafe", "menu.txt")`

## blobGetBytes

`blobGetBytes(container: string, blob: string): string`

Read any file from Blob Storage as base64. Fail if there is none.

Example: `blobGetBytes("cafe", "menu.pdf")`

## blobPut

`blobPut(container: string, blob: string, body: string): string`

Save a text blob. Replace an older file with the same name.

Example: `blobPut("cafe", "menu.txt", "Tea")`

## blobDelete

`blobDelete(container: string, blob: string): string`

Delete a blob. Fail if there is none.

Example: `blobDelete("cafe", "menu.txt")`

## queueSend

`queueSend(queue: string, message: string): string`

Send a queue message and return its ID.

Example: `queueSend("orders", "Tea")`

## getSecret

`getSecret(secretName: string): string`

Read the current value of a Key Vault secret.

Example: `getSecret("menu-token")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, url: string, body: string): string`

Call any Azure service with your sign-in and return the reply as text.

Example: `request("GET", "https://management.azure.com/subscriptions?api-version=2022-12-01", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, url: string, body: string): string`

Call any Azure service with your sign-in and return a file as base64.

Example: `requestBytes("GET", "https://cafemenu.blob.core.windows.net/cafe/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, url: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "https://management.azure.com/subscriptions?api-version=2022-12-01", "")`
