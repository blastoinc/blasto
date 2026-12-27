// A pretend kitchen for the example. It speaks just enough of the WebSocket
// format for short text and runs only on this computer.
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'

const wait = seconds => new Promise(ready => setTimeout(ready, seconds * 1000))
const server = createServer((request, response) => response.writeHead(404).end())
server.on('upgrade', (request, socket) => {
  const key = request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
  const answer = createHash('sha1').update(key).digest('base64')
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${answer}\r\n\r\n`)
  const say = text => socket.write(Buffer.concat([Buffer.from([0x81, Buffer.byteLength(text)]), Buffer.from(text)]))
  socket.on('error', () => {})
  socket.once('data', async data => {
    // A client mixes four bytes into its text. Take them out again.
    const size = Math.min(data[1] & 127, 50)
    const drink = String(data.subarray(6, 6 + size).map((byte, i) => byte ^ data[2 + (i % 4)]))
    say(`${drink} is on the stove`)
    await wait(1)
    say(`${drink} is ready`)
    // Close the connection with the code for "all done".
    socket.end(Buffer.from([0x88, 2, 0x03, 0xe8]))
  })
})
server.listen(8902, '127.0.0.1', () => console.log('Kitchen ready on ws://127.0.0.1:8902'))
