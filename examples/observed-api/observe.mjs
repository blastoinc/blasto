import { exchange, listen, market } from './local.mjs'
import { exporter, recorder, trace } from './traces.mjs'

export async function gateway(marketPort, collectorPort, log, { exportLogs = false } = {}) {
  const output = exporter(collectorPort)
  const logs = exportLogs ? exporter(collectorPort, 'logs') : null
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
    logs?.send(event.logPayload())
  })
  return {
    port: server.port,
    async close() {
      await server.close()
      const counts = { ...await output.flush(), skippedLogs }
      if (logs) counts.logs = await logs.flush()
      return counts
    },
  }
}

async function main(args) {
  if (new Set(args).size !== args.length || args.some(arg => !['--once', '--logs'].includes(arg))) {
    throw new Error('Use node observe.mjs [--once] [--logs]')
  }
  const once = args.includes('--once')
  const exportLogs = args.includes('--logs')
  const api = await market(1)
  try {
    const collector = await recorder()
    try {
      const gatewayLog = record => {
        if (process.stdout.writableNeedDrain) return false
        process.stdout.write(JSON.stringify(record) + '\n')
        return true
      }
      const app = await gateway(api.port, collector.port, gatewayLog, { exportLogs })
      try {
        if (once) {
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
        if (once && (counts.accepted !== 2 || counts.dropped || counts.skippedLogs ||
            (exportLogs && (counts.logs.accepted !== 2 || counts.logs.dropped)))) {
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
