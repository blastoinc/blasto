# blasto:jira

Search and update issues in Jira.

Example: `searchIssues("project = CAFE")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## searchIssues

`searchIssues(query: string): string`

Search issues with a JQL question that names a limit, such as a project.

Example: `searchIssues("project = CAFE")`

## getIssue

`getIssue(id: string): string`

Read one issue by ID.

Example: `getIssue("CAFE-1")`

## createIssue

`createIssue(json: string): string`

Create an issue from JSON.

Example: `createIssue("{\"fields\":{\"project\":{\"key\":\"CAFE\"},\"issuetype\":{\"name\":\"Task\"},\"summary\":\"Order tea\"}}")`

## updateIssue

`updateIssue(id: string, json: string): string`

Update an issue from JSON.

Example: `updateIssue("CAFE-1", "{\"fields\":{\"summary\":\"Order tea\"}}")`

## commentIssue

`commentIssue(id: string, json: string): string`

Add a comment to an issue.

Example: `commentIssue("CAFE-1", "{\"body\":\"Done\"}")`

## deleteIssue

`deleteIssue(id: string): string`

Delete an issue.

Example: `deleteIssue("CAFE-1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Jira with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Jira with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
