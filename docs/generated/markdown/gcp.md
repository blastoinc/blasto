# blasto:gcp

Save files, send messages and read secrets on Google Cloud.

Example: `storageGet("cafe", "menu.txt")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## storageGet

`storageGet(bucket: string, object: string): string`

Read a text object from Cloud Storage. Fail if there is none.

Example: `storageGet("cafe", "menu.txt")`

## storageGetBytes

`storageGetBytes(bucket: string, object: string): string`

Read any file from Cloud Storage as base64. Fail if there is none.

Example: `storageGetBytes("cafe", "menu.pdf")`

## storagePut

`storagePut(bucket: string, object: string, body: string): string`

Save text in Cloud Storage. Replace an older object with the same name.

Example: `storagePut("cafe", "menu.txt", "Tea")`

## storageDelete

`storageDelete(bucket: string, object: string): string`

Delete a Cloud Storage object. Fail if there is none.

Example: `storageDelete("cafe", "menu.txt")`

## pubsubPublish

`pubsubPublish(topic: string, message: string): string`

Publish a message and return its ID.

Example: `pubsubPublish("orders", "Tea")`

## getSecret

`getSecret(name: string): string`

Read the latest value of a Google Cloud secret.

Example: `getSecret("menu-token")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, url: string, body: string): string`

Call any Google Cloud service with your sign-in and return the reply as text.

Example: `request("GET", "https://pubsub.googleapis.com/v1/projects/PROJECT/topics", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, url: string, body: string): string`

Call any Google Cloud service with your sign-in and return a file as base64.

Example: `requestBytes("GET", "https://storage.googleapis.com/storage/v1/b/cafe/o/menu.pdf?alt=media", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, url: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "https://pubsub.googleapis.com/v1/projects/PROJECT/topics", "")`
