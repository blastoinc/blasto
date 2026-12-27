# blasto:salesforce

Query Salesforce and read, create or update a record.

Example: `query("SELECT Id FROM Account")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## query

`query(soql: string): string`

Run a Salesforce SOQL query.

Example: `query("SELECT Id FROM Account")`

## getRecord

`getRecord(sobject: string, id: string): string`

Read a Salesforce record by type and ID.

Example: `getRecord("Account", "001")`

## createRecord

`createRecord(sobject: string, bodyJson: string): string`

Create a Salesforce record from a JSON body.

Example: `createRecord("Account", "{\"Name\":\"Tea\"}")`

## updateRecord

`updateRecord(sobject: string, id: string, bodyJson: string): string`

Update a Salesforce record from a JSON body.

Example: `updateRecord("Account", "001", "{\"Name\":\"Tea\"}")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Salesforce with your key and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Salesforce with your key and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
