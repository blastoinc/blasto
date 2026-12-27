# blasto:trello

List boards and update cards in Trello.

Example: `listBoards()`

Native: yes. Workers: yes. WASI: no. Browser: no.

## listBoards

`listBoards(): string`

List boards.

Example: `listBoards()`

## listCards

`listCards(id: string): string`

List cards on a board.

Example: `listCards("board-1")`

## getCard

`getCard(id: string): string`

Read one card by ID.

Example: `getCard("card-1")`

## createCard

`createCard(json: string): string`

Create a card from JSON.

Example: `createCard("{\"name\":\"Order tea\"}")`

## updateCard

`updateCard(id: string, json: string): string`

Update a card from JSON.

Example: `updateCard("card-1", "{\"name\":\"Order tea\"}")`

## deleteCard

`deleteCard(id: string): string`

Delete a card.

Example: `deleteCard("card-1")`

## request

`request(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Trello with your token and return the reply as text.

Example: `request("GET", "/menu", "")`

## requestBytes

`requestBytes(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Call any path of Trello with your token and return a file as base64.

Example: `requestBytes("GET", "/menu.pdf", "")`

## requestFull

`requestFull(method: GET | POST | PUT | PATCH | DELETE, path: string, body: string): string`

Do the same as request and return the status, the headers and the body as JSON.

Example: `requestFull("GET", "/menu", "")`
