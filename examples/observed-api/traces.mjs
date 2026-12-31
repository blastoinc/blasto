import { randomBytes } from 'node:crypto'
import { exchange, listen } from './local.mjs'

const service = 'market-gateway'
const id = bytes => randomBytes(bytes).toString('hex')
const text = (key, value) => ({ key, value: { stringValue: value } })
const number = (key, value) => ({ key, value: { intValue: String(value) } })

// Anchor wall time once and measure elapsed time with the monotonic clock.
export function trace(method, matched) {
  const traceId = id(16)
  const spanId = id(8)
  const start = process.hrtime.bigint()
  const epoch = BigInt(Date.now()) * 1000000n
  const now = () => epoch + process.hrtime.bigint() - start
  const verb = method === 'GET' ? 'GET' : '_OTHER'
  const route = matched ? '/apples' : undefined
  const children = []

  function span(kind, key, name, from, status, attributes) {
    const error = !status || status >= (kind === 2 ? 500 : 400)
    if (status) attributes.push(number('http.response.status_code', status))
    if (error) attributes.push(text('error.type', status ? String(status) : 'network'))
    return {
      traceId, spanId: key, name, kind, flags: 1,
      startTimeUnixNano: String(from), endTimeUnixNano: String(now()),
      attributes, status: { code: error ? 2 : 0 },
    }
  }

  return {
    async forward(port, bags) {
      const child = id(8)
      const from = now()
      let reply
      try {
        reply = await exchange(port, '/apples?bags=' + bags, {
          headers: { traceparent: '00-' + traceId + '-' + child + '-01' },
        })
        return reply
      } finally {
        const call = span(3, child, 'GET', from, reply?.status, [
          text('http.request.method', 'GET'), text('server.address', '127.0.0.1'), number('server.port', port),
        ])
        call.parentSpanId = spanId
        children.push(call)
      }
    },
    finish(status) {
      const attributes = [text('http.request.method', verb)]
      if (route) attributes.push(text('http.route', route))
      const name = (verb === 'GET' ? 'GET' : 'HTTP') + (route ? ' ' + route : '')
      const root = span(2, spanId, name, epoch, status, attributes)
      return {
        log: {
          event: 'request', service, trace_id: traceId, span_id: spanId,
          method: verb, route, status, time_unix_nano: String(epoch),
          duration_ms: Number(BigInt(root.endTimeUnixNano) - epoch) / 1e6,
        },
        payload: {
          resourceSpans: [{
            resource: { attributes: [text('service.name', service)] },
            scopeSpans: [{ scope: { name: 'market.http' }, spans: [root, ...children] }],
          }],
        },
      }
    },
  }
}

// A slow collector cannot grow a queue or hold a customer's response open.
export function exporter(port) {
  const pending = new Set()
  const counts = { accepted: 0, dropped: 0 }
  async function post(payload) {
    try {
      const response = await exchange(port, '/v1/traces', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), timeout: 1500,
      })
      const result = response.status === 200 ? JSON.parse(response.body) : null
      if (result && typeof result === 'object' && !Array.isArray(result) &&
          Number(result.partialSuccess?.rejectedSpans ?? 0) === 0) {
        counts.accepted++
        return
      }
    } catch {
      // No request details, stack traces or collector messages in the log.
    }
    counts.dropped++
  }
  return {
    send(payload) {
      if (pending.size >= 16) {
        counts.dropped++
        return
      }
      const task = post(payload)
      pending.add(task)
      task.finally(() => pending.delete(task))
    },
    async flush() {
      await Promise.all(pending)
      return { ...counts }
    },
  }
}

// A local test double for the OTLP/HTTP JSON traces endpoint.
export async function recorder() {
  const records = []
  const server = await listen(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/v1/traces') return res.writeHead(404).end()
    if (req.headers['content-type'] !== 'application/json') return res.writeHead(415).end()
    let size = 0
    const chunks = []
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length
      if (size > 8192) return res.writeHead(413).end()
      chunks.push(chunk)
    }
    try {
      const data = JSON.parse(Buffer.concat(chunks))
      const spans = data.resourceSpans[0].scopeSpans[0].spans
      if (!Array.isArray(spans) || !spans.length) return res.writeHead(400).end()
      if (records.length >= 32) records.shift()
      records.push(data)
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}')
    } catch {
      res.writeHead(400).end()
    }
  })
  return { ...server, records }
}
