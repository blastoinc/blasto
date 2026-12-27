# blasto:datadog

Send metrics, logs and events to Datadog.

Example: `metric("cafe.cups", "3")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## metric

`metric(name: string, value: string): string`

Send one metric value.

Example: `metric("cafe.cups", "3")`

## log

`log(message: string): string`

Send one log message.

Example: `log("menu missing")`

## event

`event(title: string, text: string): string`

Send one event with a title and text.

Example: `event("Oven", "The oven is down")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Datadog with your token and return the reply as text.

Example: `request("GET", "/api/v1/monitor", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Datadog with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/api/v1/monitor", "")`
