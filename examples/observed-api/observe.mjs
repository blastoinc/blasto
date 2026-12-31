import { exchange, listen, market } from './local.mjs'
import { exporter, recorder, trace } from './traces.mjs'

export async function gateway(marketPort, collectorPort, log) {
  const output = exporter(collectorPort)
  let skippedLogs = 0
  const server = await listen(async (req, res) => {
    const matched = req.url.split('?', 1)[0] === '/apples'
    const request = trace(req.method, matched)
    // Only forward one bounded numeric parameter. Never forward inbound headers.
    const bags = /^\/apples\?bags=([0-9]{1,2})$/.exec(req.url)?.[1]
    let status = 400
    let body = '{"error":"invalid_request"}\n'
    if (!matched) {
      status = 404
      body = '{"error":"not_found"}\n'
    } else if (req.method !== 'GET') {
      status = 405
      res.setHeader('Allow', 'GET')
      body = '{"error":"method_not_allowed"}\n'
    } else if (bags && !req.headers['transfer-encoding'] && !Number(req.headers['content-length'])) {
      try {
        const reply = await request.forward(marketPort, bags)
        status = reply.status
        body = reply.body
      } catch {
        status = 502
        body = '{"error":"unavailable"}\n'
      }
    }
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(body)
    const event = request.finish(status)
    if (!log(event.log)) skippedLogs++
    output.send(event.payload)
  })
  return {
    port: server.port,
    async close() {
      await server.close()
      return { ...await output.flush(), skippedLogs }
    },
  }
}

async function main(args) {
  if (args.length && (args.length !== 1 || args[0] !== '--once')) throw new Error('Use node observe.mjs [--once]')
  const api = await market(1)
  try {
    const collector = await recorder()
    try {
      const gatewayLog = record => {
        if (process.stdout.writableNeedDrain) return false
        process.stdout.write(JSON.stringify(record) + '\n')
        return true
      }
      const app = await gateway(api.port, collector.port, gatewayLog)
      try {
        if (args.length) {
          for (const bags of [3, 7]) {
            const response = await exchange(app.port, '/apples?bags=' + bags)
            console.error(response.status, response.body.trim())
          }
        } else {
          console.error('Try http://127.0.0.1:' + app.port + '/apples?bags=3 and stop with Ctrl+C.')
          await new Promise(resolve => {
            process.once('SIGINT', resolve)
            process.once('SIGTERM', resolve)
          })
        }
      } finally {
        const counts = await app.close()
        console.error('Trace delivery and log counts', counts)
        if (args.length && (counts.accepted !== 2 || counts.dropped || counts.skippedLogs)) {
          throw new Error('Incomplete local demo')
        }
      }
    } finally {
      await collector.close()
    }
  } finally {
    await api.close()
  }
}

if (import.meta.main) await main(process.argv.slice(2))
