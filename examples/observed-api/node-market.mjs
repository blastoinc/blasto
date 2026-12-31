// Loopback comparison for the eight market requests in benchmark.mjs.
import { createServer } from 'node:http'

const server = createServer((req, res) => {
  const match = req.method === 'GET' && /^\/apples\?bags=(\d)$/.exec(req.url)
  const bags = match ? Number(match[1]) : 0
  const valid = bags >= 1 && bags <= 6
  const reply = valid ? { cents: bags * 125 } : { error: 'invalid_request' }
  res.statusCode = valid ? 200 : 400
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Connection', 'close')
  res.end(JSON.stringify(reply) + '\n')
})

server.listen(0, '127.0.0.1', () => {
  console.log('Listening on http://127.0.0.1:' + server.address().port)
})
