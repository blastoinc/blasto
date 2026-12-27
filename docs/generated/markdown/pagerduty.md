# blasto:pagerduty

Open, acknowledge and resolve PagerDuty alerts.

Example: `trigger("oven down")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## trigger

`trigger(summary: string): string`

Open an alert with a short summary.

Example: `trigger("oven down")`

## resolve

`resolve(dedupKey: string): string`

Resolve an alert with its dedup key.

Example: `resolve("oven-1")`

## acknowledge

`acknowledge(dedupKey: string): string`

Acknowledge an alert with its dedup key.

Example: `acknowledge("oven-1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of PagerDuty with your token and return the reply as text.

Example: `request("GET", "/incidents", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of PagerDuty with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/incidents", "")`
