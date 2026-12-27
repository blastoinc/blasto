# blasto:http

Send requests to web services and return the reply as text.

Example: `get("https://example.com/menu.txt")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## get

`get(url: string): string`

Fetch a URL with GET and return the reply as text.

Example: `get("https://example.com/menu.txt")`

## post

`post(url: string, body: string): string`

Send a POST body and return the reply as text.

Example: `post("https://example.com/orders", "Tea")`

## put

`put(url: string, body: string): string`

Send a PUT body and return the reply as text.

Example: `put("https://example.com/menu", "Tea")`

## patch

`patch(url: string, body: string): string`

Send a PATCH body and return the reply as text.

Example: `patch("https://example.com/menu", "Tea")`

## del

`del(url: string): string`

Send DELETE. JavaScript reserves the word delete.

Example: `del("https://example.com/orders/1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE | HEAD | OPTIONS, url: string, body: string): string`

Send a named method. Choose GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS.

Example: `request("HEAD", "https://example.com/menu", "")`

## getFull

`getFull(url: string): string`

Fetch a URL with GET and return the whole reply as JSON, whatever the status is.

Example: `getFull("https://example.com/menu.txt")`

## postFull

`postFull(url: string, body: string): string`

Send a POST body and return the whole reply as JSON, whatever the status is.

Example: `postFull("https://example.com/orders", "Tea")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE | HEAD | OPTIONS, url: string, body: string): string`

Send a named method and return the whole reply as JSON, whatever the status is.

Example: `requestFull("PUT", "https://example.com/menu", "Tea")`

## getBytes

`getBytes(url: string): string`

Fetch a URL with GET and return the body as base64.

Example: `getBytes("https://example.com/tea.png")`

## postBytes

`postBytes(url: string, bodyBase64: string): string`

Send POST bytes written as base64 and return the reply as text.

Example: `postBytes("https://example.com/photos", "VGVh")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE | HEAD | OPTIONS, url: string, bodyBase64: string): string`

Send bytes with a named method and return the whole reply as JSON.

Example: `requestBytes("PUT", "https://example.com/photos", "VGVh")`

## postJson

`postJson(url: string, json: string): string`

POST JSON text. Check that the body and the reply are JSON.

Example: `postJson("https://example.com/orders", "{\"item\":\"Tea\"}")`

## requestJson

`requestJson(method: GET | POST | PUT | PATCH | DELETE | HEAD | OPTIONS, url: string, json: string): string`

Send JSON with a named method. Leave json empty for GET.

Example: `requestJson("PUT", "https://example.com/menu", "{\"item\":\"Tea\"}")`

## postForm

`postForm(url: string, fields: string): string`

POST a JSON object of form fields. Spaces and accents are encoded.

Example: `postForm("https://example.com/orders", "{\"item\":\"Mint tea\"}")`

## postMultipart

`postMultipart(url: string, parts: string): string`

POST a JSON list of text or file parts.

Example: `postMultipart("https://example.com/photos", "[{\"name\":\"note\",\"text\":\"Tea\"}]")`

## getStream

`getStream(url: string): string`

Start a GET request and return a value for reading the reply while it arrives.

Example: `getStream("https://example.com/news")`

## postStream

`postStream(url: string, body: string): string`

POST a string body and return a value for reading the reply while it arrives.

Example: `postStream("https://example.com/chat", "{}")`

## requestStream

`requestStream(method: GET | POST | PUT | PATCH | DELETE | HEAD | OPTIONS, url: string, body: string): string`

Send a named method and return a value for reading the reply while it arrives.

Example: `requestStream("PUT", "https://example.com/menu", "Tea")`

## next

`next(reply: string): string`

Wait for more text of an open reply and return all of it that has arrived. Empty text means the reply has ended.

Example: `next(reply)`

## nextEvent

`nextEvent(reply: string): string`

Wait for the next message in a reply of server-sent events and return its data. Empty text means the reply has ended.

Example: `nextEvent(reply)`

## close

`close(reply: string): string`

Stop reading an open reply before its end. Returns OK.

Example: `close(reply)`
