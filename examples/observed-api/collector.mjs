import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { exchange, listen, market } from './local.mjs'
import { gateway } from './observe.mjs'

// Use the Collector's own OTLP decoder. Write its output to a private file
// so the check can compare both decoded signals with the gateway's JSON logs.
async function start(folder) {
  assert.ok(isAbsolute(process.env.OTELCOL || ''), 'Set OTELCOL to the full path of the Collector executable')
  const probe = await listen(async (_, res) => res.end())
  const port = probe.port
  await probe.close()
  writeFileSync(join(folder, 'config.yaml'), `receivers:
  otlp:
    protocols:
      http:
        endpoint: 127.0.0.1:${port}
exporters:
  file:
    path: traces.jsonl
    format: json
  file/logs:
    path: logs.jsonl
    format: json
service:
  telemetry:
    metrics:
      level: none
  pipelines:
    traces:
      receivers: [otlp]
      exporters: [file]
    logs:
      receivers: [otlp]
      exporters: [file/logs]
`)
  const child = spawn(process.env.OTELCOL, ['--config', 'config.yaml'], {
    cwd: folder, stdio: ['ignore', 'ignore', 'pipe'],
  })
  const closed = new Promise(resolve => child.once('close', resolve))
  const force = () => child.kill('SIGKILL')
  process.once('exit', force)
  const timer = setTimeout(force, 10000)
  try {
    await new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('close', () => reject(new Error('Collector stopped before it was ready')))
      const lines = createInterface({ input: child.stderr })
      lines.on('line', line => {
        if (line.includes('Everything is ready.')) resolve()
      })
    })
  } catch (error) {
    force()
    await closed
    process.off('exit', force)
    throw error
  } finally {
    clearTimeout(timer)
  }
  return {
    port,
    async close() {
      // Graceful shutdown flushes the file exporter.
      child.kill()
      const deadline = setTimeout(force, 5000)
      const code = await closed
      clearTimeout(deadline)
      process.off('exit', force)
      assert.equal(code, 0, 'Expected a clean Collector shutdown')
    },
  }
}

const requests = [
  ['/apples?bags=3', 200], ['/apples?bags=7', 400],
  ['/apples?bags=broken', 400], ['/wrong', 404],
]

test('match four logs and six spans decoded by the OpenTelemetry Collector', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'blasto-market-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const api = await market(1)
  t.after(api.close)
  const logs = []
  let counts
  const collector = await start(folder)
  try {
    const app = await gateway(api.port, collector.port, event => logs.push(event), { exportLogs: true })
    try {
      for (const [path, status] of requests) {
        const response = await exchange(app.port, path)
        assert.equal(response.status, status)
        if (status === 200) assert.deepEqual(JSON.parse(response.body), { cents: 375 })
      }
    } finally {
      counts = await app.close()
    }
  } finally {
    await collector.close()
  }

  assert.deepEqual(counts, { accepted: 4, dropped: 0, skippedLogs: 0, logs: { accepted: 4, dropped: 0 } })
  const raw = readFileSync(join(folder, 'traces.jsonl'), 'utf8')
  const logFile = readFileSync(join(folder, 'logs.jsonl'), 'utf8')
  assert.doesNotMatch(raw + logFile + JSON.stringify(logs), /bags=|broken|\/wrong/)
  const entries = logFile.trim().split('\n').flatMap(line => JSON.parse(line).resourceLogs.flatMap(resource =>
    resource.scopeLogs.flatMap(scope => scope.logRecords)))
  assert.equal(entries.length, 4)
  const envelopes = raw.trim().split('\n').map(line => JSON.parse(line))
  const spans = envelopes.flatMap(data => data.resourceSpans.flatMap(resource =>
    resource.scopeSpans.flatMap(scope => scope.spans)))
  assert.equal(spans.length, 6)
  assert.equal(logs.length, 4)
  assert.equal(new Set(logs.map(log => log.trace_id)).size, 4)
  for (const [i, log] of logs.entries()) {
    const group = spans.filter(span => span.traceId === log.trace_id)
    // The gateway rejects the last two requests before calling Blasto.
    assert.equal(group.length, i < 2 ? 2 : 1)
    const root = group.find(span => span.kind === 2)
    assert.equal(root.spanId, log.span_id)
    assert.equal(log.status, requests[i][1])
    const entry = entries.find(record => record.traceId === log.trace_id)
    assert.equal(entry.spanId, log.span_id)
    assert.equal(entry.timeUnixNano, root.endTimeUnixNano)
    assert.equal(entry.severityText, log.status === 200 ? 'INFO' : 'WARN')
    assert.equal(entry.body.stringValue, log.event)
    const value = key => entry.attributes.find(a => a.key === key)?.value
    assert.equal(value('http.response.status_code').intValue, String(log.status))
    assert.equal(value('http.request.method').stringValue, log.method)
    assert.equal(value('http.route')?.stringValue, log.route)
    assert.equal(value('duration_ms').doubleValue, log.duration_ms)
    if (i < 2) assert.equal(group.find(span => span.kind === 3).parentSpanId, root.spanId)
    for (const span of group) {
      const status = span.attributes.find(a => a.key === 'http.response.status_code')
      assert.equal(status.value.intValue, String(log.status))
      assert.ok(BigInt(span.startTimeUnixNano) <= BigInt(span.endTimeUnixNano))
    }
  }
})
