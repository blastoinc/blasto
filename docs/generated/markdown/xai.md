# blasto:xai

Ask xAI for a chat reply or the model list.

Example: `chat("{\"model\":\"grok-2\",\"messages\":[]}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## chat

`chat(bodyJson: string): string`

Send a chat request to xAI as JSON.

Example: `chat("{\"model\":\"grok-2\",\"messages\":[]}")`

## listModels

`listModels(): string`

List xAI models as JSON.

Example: `listModels()`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of xAI with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of xAI with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
