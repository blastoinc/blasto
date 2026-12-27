# blasto:plaid

Call Plaid from a Blasto program.

Example: `createLinkToken("{}")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## createLinkToken

`createLinkToken(json: string): string`

Create link token on Plaid and return the reply as text.

Example: `createLinkToken("{}")`

## exchangePublicToken

`exchangePublicToken(json: string): string`

Exchange public token on Plaid and return the reply as text.

Example: `exchangePublicToken("{}")`

## getAccounts

`getAccounts(json: string): string`

Read accounts on Plaid and return the reply as text.

Example: `getAccounts("{}")`

## getTransactions

`getTransactions(json: string): string`

Read transactions on Plaid and return the reply as text.

Example: `getTransactions("{}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Plaid with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Plaid with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
