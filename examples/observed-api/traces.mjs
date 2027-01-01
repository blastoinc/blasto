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
      const duration = Number(BigInt(root.endTimeUnixNano) - epoch) / 1e6
      const resource = { attributes: [text('service.name', service)] }
      const scope = { name: 'market.http' }
      return {
        log: {
          event: 'request', service, trace_id: traceId, span_id: spanId,
          method: verb, route, status, time_unix_nano: String(epoch),
          duration_ms: duration,
        },
        payload: {
          resourceSpans: [{
            resource, scopeSpans: [{ scope, spans: [root, ...children] }],
          }],
        },
        logPayload() {
          // Reuse the server span's safe attributes. Never copy the raw request.
          const [severityNumber, severityText] = status >= 500 ? [17, 'ERROR']
            : status >= 400 ? [13, 'WARN'] : [9, 'INFO']
          const record = {
            traceId, spanId, flags: 1, timeUnixNano: root.endTimeUnixNano,
            severityNumber, severityText, body: { stringValue: 'request' },
            attributes: [...attributes, { key: 'duration_ms', value: { doubleValue: duration } }],
          }
          return { resourceLogs: [{ resource, scopeLogs: [{ scope, logRecords: [record] }] }] }
        },
      }
    },
  }
}

function accepted(result, rejected) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) return false
  const partial = result.partialSuccess
  // ProtoJSON reads null as an unset field. Unknown fields are ignored.
  if (partial == null) return true
  if (typeof partial !== 'object' || Array.isArray(partial)) return false
  if (partial.errorMessage != null && typeof partial.errorMessage !== 'string') return false
  // A warning can accompany zero rejections. Coercion also turns false and [] into zero.
  const count = partial[rejected]
  return count == null || count === 0 || count === '0'
}

// A slow collector cannot grow a queue or hold a customer's response open.
export function exporter(port, signal = 'traces') {
  if (signal !== 'traces' && signal !== 'logs') throw new Error('Expected traces or logs')
  const rejected = signal === 'logs' ? 'rejectedLogRecords' : 'rejectedSpans'
  const pending = new Set()
  const counts = { accepted: 0, dropped: 0 }
  async function post(payload) {
    try {
      const response = await exchange(port, '/v1/' + signal, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), timeout: 1500,
      })
      const result = response.status === 200 ? JSON.parse(response.body) : null
      if (accepted(result, rejected)) {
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

// A local test double for the OTLP/HTTP JSON traces and logs endpoints.
export async function recorder() {
  const records = []
  const logs = []
  const server = await listen(async (req, res) => {
    const isLog = req.url === '/v1/logs'
    if (req.method !== 'POST' || (!isLog && req.url !== '/v1/traces')) return res.writeHead(404).end()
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
      const entries = isLog ? data.resourceLogs[0].scopeLogs[0].logRecords
        : data.resourceSpans[0].scopeSpans[0].spans
      if (!Array.isArray(entries) || !entries.length) return res.writeHead(400).end()
      const recent = isLog ? logs : records
      if (recent.length >= 32) recent.shift()
      recent.push(data)
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}')
    } catch {
      res.writeHead(400).end()
    }
  })
  return { ...server, records, logs }
}
