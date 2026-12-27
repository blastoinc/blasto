# blasto:resend

Send an email with Resend and read the saved message.

Example: `sendEmail("{\"from\":\"cafe@example.com\",\"to\":[\"guest@example.com\"],\"subject\":\"Tea\",\"text\":\"Ready\"}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## sendEmail

`sendEmail(mailJson: string): string`

Send an email with Resend from a JSON body.

Example: `sendEmail("{\"from\":\"cafe@example.com\",\"to\":[\"guest@example.com\"],\"subject\":\"Tea\",\"text\":\"Ready\"}")`

## getEmail

`getEmail(id: string): string`

Read a Resend email by ID.

Example: `getEmail("email_tea")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Resend with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Resend with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
