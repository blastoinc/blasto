# blasto:openai

Ask OpenAI for a chat reply, embeddings or the model list.

Example: `chat("{\"model\":\"gpt-4.1-mini\",\"messages\":[]}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## chat

`chat(bodyJson: string): string`

Send a chat request to OpenAI as JSON.

Example: `chat("{\"model\":\"gpt-4.1-mini\",\"messages\":[]}")`

## embeddings

`embeddings(bodyJson: string): string`

Ask OpenAI for embeddings from a JSON body.

Example: `embeddings("{\"model\":\"text-embedding-3-small\",\"input\":\"Tea\"}")`

## listModels

`listModels(): string`

List OpenAI models as JSON.

Example: `listModels()`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of OpenAI with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of OpenAI with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
