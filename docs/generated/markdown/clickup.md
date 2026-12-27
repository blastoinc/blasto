# blasto:clickup

List and update tasks in ClickUp.

Example: `listTasks("list-1")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listTasks

`listTasks(id: string): string`

List tasks in a list.

Example: `listTasks("list-1")`

## getTask

`getTask(id: string): string`

Read one task by ID.

Example: `getTask("task-1")`

## createTask

`createTask(id: string, json: string): string`

Create a task from JSON.

Example: `createTask("list-1", "{\"name\":\"Order tea\"}")`

## updateTask

`updateTask(id: string, json: string): string`

Update a task from JSON.

Example: `updateTask("task-1", "{\"name\":\"Order tea\"}")`

## deleteTask

`deleteTask(id: string): string`

Delete a task.

Example: `deleteTask("task-1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of ClickUp with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of ClickUp with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
