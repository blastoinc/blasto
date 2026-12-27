// A pretend café website for the examples. It runs only on this computer.
import { createServer } from 'node:http'

createServer(async (request, response) => {
  let body = ''
  for await (const chunk of request) body += chunk
  const route = `${request.method} ${request.url}`
  if (route === 'GET /drink') return response.end('Mint tea')
  if (route === 'GET /slow') return setTimeout(() => response.end('Mint tea'), 2000)
  if (route !== 'POST /orders') return response.writeHead(404).end()
  if (request.headers.authorization !== 'Bearer practice-token') return response.writeHead(401).end()
  response.end(JSON.stringify({ received: JSON.parse(body) }))
}).listen(8900, '127.0.0.1', () => console.log('Café ready on http://127.0.0.1:8900'))
