# blasto:appstore

Call the App Store from a Blasto program.

Example: `getTransaction("123")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## getTransaction

`getTransaction(id: string): string`

Read transaction on the App Store and return the reply as text.

Example: `getTransaction("123")`

## getTransactionHistory

`getTransactionHistory(id: string): string`

Read transaction history on the App Store and return the reply as text.

Example: `getTransactionHistory("123")`

## getSubscriptionStatuses

`getSubscriptionStatuses(id: string): string`

Read subscription statuses on the App Store and return the reply as text.

Example: `getSubscriptionStatuses("123")`

## lookupOrder

`lookupOrder(id: string): string`

Look up order on the App Store and return the reply as text.

Example: `lookupOrder("123")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of the App Store with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of the App Store with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
