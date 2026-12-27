# blasto:sendgrid

Send an email with SendGrid.

Example: `sendEmail("{\"personalizations\":[]}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## sendEmail

`sendEmail(mailJson: string): string`

Send an email with SendGrid from a JSON body.

Example: `sendEmail("{\"personalizations\":[]}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of SendGrid with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of SendGrid with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
