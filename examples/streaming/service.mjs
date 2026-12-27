// A pretend AI service for the example. It sends fixed text, one part at a
// time, and runs only on this computer.
import { createServer } from 'node:http'

const parts = ['Tea takes ', 'about three ', 'minutes.']
createServer(async (request, response) => {
  if (request.url !== '/chat') return response.writeHead(404).end()
  response.writeHead(200, { 'Content-Type': 'text/event-stream' })
  for (const text of parts) {
    response.write(`data: ${JSON.stringify({ text })}\n\n`)
    await new Promise(ready => setTimeout(ready, 1000))
  }
  response.end()
}).listen(8901, '127.0.0.1', () => console.log('Service ready on http://127.0.0.1:8901/chat'))
