# blasto:digitalocean

Save files in Spaces and call the DigitalOcean API.

Example: `spacesGet("cafe", "menu.txt")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## spacesGet

`spacesGet(bucket: string, key: string): string`

Read a text file from Spaces. Fail if there is none.

Example: `spacesGet("cafe", "menu.txt")`

## spacesGetBytes

`spacesGetBytes(bucket: string, key: string): string`

Read any file from Spaces as base64. Fail if there is none.

Example: `spacesGetBytes("cafe", "menu.pdf")`

## spacesPut

`spacesPut(bucket: string, key: string, body: string): string`

Save text in Spaces. Replace an older file with the same key.

Example: `spacesPut("cafe", "menu.txt", "Tea")`

## spacesDelete

`spacesDelete(bucket: string, key: string): string`

Delete a Spaces object. Succeed even if it was already gone.

Example: `spacesDelete("cafe", "menu.txt")`

## spacesRequest

`spacesRequest(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Send any method and path to Spaces and return the reply as text. The path starts with the bucket.

Example: `spacesRequest("GET", "/cafe-menu?list-type=2", "")`

## spacesRequestBytes

`spacesRequestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Send any method and path to Spaces and return a file as base64.

Example: `spacesRequestBytes("GET", "/cafe-menu/menu.pdf", "")`

## spacesRequestFull

`spacesRequestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as spacesRequest and return the status, the headers and the body as JSON.

Example: `spacesRequestFull("GET", "/cafe-menu?list-type=2", "")`

## apiGet

`apiGet(path: string): string`

Call the DigitalOcean API with GET and return the reply as text.

Example: `apiGet("/v2/account")`

## apiPost

`apiPost(path: string, bodyJson: string): string`

Call the DigitalOcean API with POST. Return OK if the reply is empty.

Example: `apiPost("/v2/tags", "{\"name\":\"cafe\"}")`

## apiDelete

`apiDelete(path: string): string`

Call the DigitalOcean API with DELETE. Return OK if the reply is empty.

Example: `apiDelete("/v2/tags/cafe")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of DigitalOcean with your token and return the reply as text.

Example: `request("GET", "/v2/droplets", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of DigitalOcean with your token and return a file as base64.

Example: `requestBytes("GET", "/v2/kubernetes/clusters/id/kubeconfig", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/v2/droplets", "")`
