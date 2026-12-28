# blasto:websocket

Keep a connection open and exchange messages, such as in a chat.

Example: `connect("wss://example.com/orders")`

Native: yes. Workers: yes. WASI: no. Browser: no.

## connect

`connect(url: string): string`

Open a WebSocket and return a value for sending and reading messages.

Example: `connect("wss://example.com/orders")`

## send

`send(socket: string, text: string): string`

Send a text message over an open connection. Returns OK.

Example: `send(socket, "Tea")`

## sendBytes

`sendBytes(socket: string, base64: string): string`

Send a file or other bytes written as base64. Returns OK.

Example: `sendBytes(socket, "VGVh")`

## next

`next(socket: string): string`

Wait for the next text message. Empty text means the connection has closed.

Example: `next(socket)`

## nextFull

`nextFull(socket: string): string`

Wait for the next message of any kind and return it as JSON.

Example: `nextFull(socket)`

## close

`close(socket: string): string`

Close the connection. Returns OK.

Example: `close(socket)`

## closeWith

`closeWith(socket: string, code: u32, reason: string): string`

Close the connection with a code from 3000 to 4999 and a reason.

Example: `closeWith(socket, 4000, "All done")`
