# blasto:anthropic

Ask Anthropic for a message reply.

Example: `messages("{\"model\":\"claude-3-5-haiku-latest\",\"max_tokens\":32,\"messages\":[]}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## messages

`messages(bodyJson: string): string`

Send a message request to Anthropic as JSON.

Example: `messages("{\"model\":\"claude-3-5-haiku-latest\",\"max_tokens\":32,\"messages\":[]}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Anthropic with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Anthropic with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
