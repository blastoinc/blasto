import assert from 'node:assert/strict'
import { channel } from 'node:diagnostics_channel'
import { test } from 'node:test'
import { compare, settings, summary, verify } from './benchmark.mjs'
import { exchange, listen, market } from './local.mjs'
import { gateway } from './observe.mjs'
import { exporter, recorder, trace } from './traces.mjs'

function getSpans(record) {
  const [resource] = record.resourceSpans
  assert.equal(resource.resource.attributes[0].key, 'service.name')
  assert.equal(resource.resource.attributes[0].value.stringValue, 'market-gateway')
  return resource.scopeSpans[0].spans
}

function attribute(span, key) {
  return span.attributes.find(a => a.key === key)?.value
}

test('privacy and trace links across the gateway, log and OTLP recorder', async t => {
  const received = []
  const api = await listen(async (req, res) => {
    received.push({ path: req.url, headers: req.headers })
    res.end('{"cents":375}\n')
  })
  t.after(api.close)
  const collector = await recorder()
  t.after(collector.close)
  const logs = []
  const app = await gateway(api.port, collector.port, record => logs.push(record))
  const headers = {
    cookie: 'test=sample-private', 'x-demo': 'sample-private',
    traceparent: '00-12345678901234567890123456789012-1234567890123456-01',
  }
  try {
    const valid = await exchange(app.port, '/apples?bags=3', { headers })
    assert.equal(valid.body, '{"cents":375}\n')
    assert.equal((await exchange(app.port, '/apples?bags=sample-private')).status, 400)
    assert.equal((await exchange(app.port, '/sample-private')).status, 404)
    assert.equal((await exchange(app.port, '/apples', { method: 'POST', body: 'sample-private' })).status, 405)
  } finally {
    assert.deepEqual(await app.close(), { accepted: 4, dropped: 0, skippedLogs: 0 })
  }
  assert.equal(received.length, 1)
  assert.equal(received[0].path, '/apples?bags=3')
  assert.equal(collector.records.length, 4)
  assert.deepEqual(collector.logs, [])
  assert.deepEqual(logs.map(l => l.status), [200, 400, 404, 405])
  assert.equal(new Set(logs.map(l => l.trace_id)).size, 4)
  assert.doesNotMatch(JSON.stringify([logs, collector.records]), /sample-private|bags=|cookie|1234567890123456/)
  assert.doesNotMatch(JSON.stringify(received), /sample-private|cookie|1234567890123456/)
  for (const record of collector.records) {
    const [root, child] = getSpans(record)
    const log = logs.find(l => l.trace_id === root.traceId)
    assert.match(root.traceId, /^[0-9a-f]{32}$/)
    assert.match(root.spanId, /^[0-9a-f]{16}$/)
    assert.equal(root.kind, 2)
    assert.equal(root.flags, 1)
    assert.equal(log.span_id, root.spanId)
    assert.equal(log.time_unix_nano, root.startTimeUnixNano)
    assert.equal(root.status.code, 0)
    assert.equal(attribute(root, 'http.response.status_code').intValue, String(log.status))
    assert.ok(BigInt(root.endTimeUnixNano) >= BigInt(root.startTimeUnixNano))
    if (log.status !== 200) {
      assert.equal(child, undefined)
      continue
    }
    assert.equal(root.name, 'GET /apples')
    assert.equal(child.kind, 3)
    assert.equal(child.parentSpanId, root.spanId)
    assert.equal(child.traceId, root.traceId)
    assert.notEqual(child.spanId, root.spanId)
    assert.equal(received[0].headers.traceparent, '00-' + child.traceId + '-' + child.spanId + '-01')
    assert.ok(BigInt(child.startTimeUnixNano) >= BigInt(root.startTimeUnixNano))
    assert.ok(BigInt(child.endTimeUnixNano) <= BigInt(root.endTimeUnixNano))
  }
})

test('recorder rejects oversized and malformed data and keeps only 32 recent reports', async t => {
  const collector = await recorder()
  t.after(collector.close)
  const post = body => exchange(collector.port, '/v1/traces', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
  })
  assert.equal((await post('x'.repeat(8193))).status, 413)
  assert.equal((await post('{}')).status, 400)
  assert.equal((await post('{')).status, 400)
  assert.equal((await exchange(collector.port, '/v1/traces')).status, 404)
  const output = exporter(collector.port)
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 12; j++) output.send(trace('GET', true).finish(200).payload)
    await output.flush()
  }
  assert.equal(collector.records.length, 32)
  assert.deepEqual(await output.flush(), { accepted: 36, dropped: 0 })
})

test('send one private log per request even when stdout is busy', async t => {
  const api = await listen(async (req, res) => res.destroy())
  t.after(api.close)
  const collector = await recorder()
  t.after(collector.close)
  const app = await gateway(api.port, collector.port, () => false, { exportLogs: true })
  try {
    assert.equal((await exchange(app.port, '/apples?bags=2')).status, 502)
    assert.equal((await exchange(app.port, '/sample-private', {
      headers: { cookie: 'sample-private' },
    })).status, 404)
  } finally {
    assert.deepEqual(await app.close(), {
      accepted: 2, dropped: 0, skippedLogs: 2, logs: { accepted: 2, dropped: 0 },
    })
  }
  assert.equal(collector.logs.length, 2)
  assert.doesNotMatch(JSON.stringify(collector.logs), /sample-private|bags=|cookie/)
  for (const data of collector.logs) {
    const [resource] = data.resourceLogs
    assert.equal(attribute(resource.resource, 'service.name').stringValue, 'market-gateway')
    const [scope] = resource.scopeLogs
    assert.equal(scope.scope.name, 'market.http')
    assert.equal(scope.logRecords.length, 1)
    const [entry] = scope.logRecords
    const root = collector.records.map(record => getSpans(record)[0]).find(s => s.traceId === entry.traceId)
    assert.equal(entry.spanId, root.spanId)
    assert.equal(entry.timeUnixNano, root.endTimeUnixNano)
    assert.equal(entry.body.stringValue, 'request')
    assert.equal(entry.flags, 1)
    const status = attribute(entry, 'http.response.status_code').intValue
    assert.equal(status, attribute(root, 'http.response.status_code').intValue)
    assert.deepEqual([entry.severityNumber, entry.severityText], status === '502' ? [17, 'ERROR'] : [13, 'WARN'])
    assert.deepEqual(attribute(entry, 'http.route'), attribute(root, 'http.route'))
  }
})

test('rejected log records do not count as rejected traces', async t => {
  const collector = await listen(async (req, res) => {
    req.resume()
    res.end(req.url === '/v1/logs' ? '{"partialSuccess":{"rejectedLogRecords":"1"}}' : '{}')
  })
  t.after(collector.close)
  const app = await gateway(collector.port, collector.port, () => true, { exportLogs: true })
  try {
    assert.equal((await exchange(app.port, '/wrong')).status, 404)
  } finally {
    assert.deepEqual(await app.close(), {
      accepted: 1, dropped: 0, skippedLogs: 0, logs: { accepted: 0, dropped: 1 },
    })
  }
})

for (const [signal, field] of [['traces', 'rejectedSpans'], ['logs', 'rejectedLogRecords']]) {
  test(`check partial success before counting accepted ${signal}`, async t => {
    let reply
    const collector = await listen(async (req, res) => {
      req.resume()
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(reply))
    })
    t.after(collector.close)
    const output = exporter(collector.port, signal)
    const event = trace('GET', true).finish(200)
    const payload = signal === 'logs' ? event.logPayload() : event.payload
    const partial = value => ({ partialSuccess: value })
    const valid = [
      {}, { futureField: true }, partial({}), partial(null), partial({ [field]: null }),
      partial({ [field]: 0 }), partial({ [field]: '0', errorMessage: 'warning' }),
      partial({ errorMessage: 'warning' }),
    ]
    const dropped = [
      partial(false), partial('failed'), partial([]), partial({ errorMessage: 1 }),
      ...[1, '1', false, '', ' ', '0x0', [], [0], {}].map(value => partial({ [field]: value })),
    ]
    async function deliver(body, expected) {
      reply = body
      output.send(payload)
      assert.deepEqual(await output.flush(), expected, JSON.stringify(body))
    }
    for (const [i, body] of valid.entries()) {
      await deliver(body, { accepted: i + 1, dropped: 0 })
    }
    for (const [i, body] of dropped.entries()) {
      await deliver(body, { accepted: valid.length, dropped: i + 1 })
    }
    await deliver({}, { accepted: valid.length + 1, dropped: dropped.length })
  })
}

test('a full log exporter leaves room for traces', async t => {
  const collector = await recorder()
  t.after(collector.close)
  const logs = exporter(collector.port, 'logs')
  const traces = exporter(collector.port)
  for (let i = 0; i < 3; i++) {
    const event = trace('GET', true).finish(200)
    for (let j = 0; j < 17; j++) logs.send(event.logPayload())
    traces.send(event.payload)
    await Promise.all([logs.flush(), traces.flush()])
  }
  assert.deepEqual(await logs.flush(), { accepted: 48, dropped: 3 })
  assert.deepEqual(await traces.flush(), { accepted: 3, dropped: 0 })
  assert.equal(collector.logs.length, 32)
  assert.equal(collector.records.length, 3)
})

test('delivery bounds, redirect refusal and partial failures', async t => {
  let attempts = 0
  const server = await listen(async (req, res) => {
    attempts++
    if (attempts % 2) res.writeHead(307, { Location: '/unused' }).end()
    else res.end('{"partialSuccess":{"rejectedSpans":"1"}}')
  })
  t.after(server.close)
  const output = exporter(server.port)
  for (let i = 0; i < 20; i++) output.send(trace('GET', true).finish(200).payload)
  assert.deepEqual(await output.flush(), { accepted: 0, dropped: 20 })
  assert.equal(attempts, 16)
})

test('a stalled collector times out without blocking the market reply', { timeout: 15000 }, async t => {
  const api = await listen(async (req, res) => res.end('{"cents":375}\n'))
  t.after(api.close)
  const stalled = await listen(async req => req.resume())
  t.after(stalled.close)
  const app = await gateway(api.port, stalled.port, () => true, { exportLogs: true })
  try {
    const reply = await exchange(app.port, '/apples?bags=3')
    assert.equal(reply.status, 200)
    assert.equal(reply.body, '{"cents":375}\n')
  } finally {
    assert.deepEqual(await app.close(), {
      accepted: 0, dropped: 1, skippedLogs: 0, logs: { accepted: 0, dropped: 1 },
    })
  }
})

test('a failed upstream records an error span and an explicit gateway response', async t => {
  const api = await listen(async (req, res) => res.destroy())
  t.after(api.close)
  const collector = await recorder()
  t.after(collector.close)
  const app = await gateway(api.port, collector.port, () => false)
  try {
    assert.equal((await exchange(app.port, '/apples?bags=2')).status, 502)
  } finally {
    assert.deepEqual(await app.close(), { accepted: 1, dropped: 0, skippedLogs: 1 })
  }
  const [root, child] = getSpans(collector.records[0])
  assert.equal(root.status.code, 2)
  assert.equal(child.status.code, 2)
  assert.equal(attribute(root, 'http.response.status_code').intValue, '502')
  assert.equal(attribute(child, 'http.response.status_code'), undefined)
  assert.equal(attribute(child, 'error.type').stringValue, 'network')
})

test('benchmark refuses wrong results, bounds the load and uses nearest ranks', async t => {
  const wrong = await listen(async (req, res) => {
    const headers = { 'Content-Type': 'application/json; charset=utf-8' }
    if (req.url === '/apples?bags=0') res.writeHead(400, headers).end('{"error":"invalid_request"}\n')
    else res.writeHead(200, headers).end('{"cents":0}\n')
  })
  t.after(wrong.close)
  await assert.rejects(verify(wrong.port), /Unexpected market response for .*bags=1/)
  for (const args of [['0'], ['6', '65'], ['8', '1', '3'], ['20000', '4', '20'], ['6.5']]) {
    assert.throws(() => settings(args))
  }
  assert.deepEqual(summary([10, 9, 11, 2], 20), {
    count: 4, elapsedMs: 20, requestsPerSecond: 200, p50Ms: 9, p95Ms: 11, p99Ms: 11,
  })
})

test('native market responses match with a failed collector', async t => {
  const api = await market(1)
  t.after(api.close)
  const broken = await listen(async (req, res) => res.writeHead(503).end())
  t.after(broken.close)
  const app = await gateway(api.port, broken.port, () => true)
  try {
    await verify(app.port)
  } finally {
    assert.deepEqual(await app.close(), { accepted: 0, dropped: 8, skippedLogs: 0 })
  }
})

test('native one and four thread trials alternate and verify every answer', async () => {
  const report = await compare(['24', '4', '2'])
  assert.deepEqual(report.trials.map(x => x.threads), [1, 4, 4, 1])
  assert.deepEqual(report.totals.map(x => x.count), [48, 48])
  assert.ok([...report.trials, ...report.totals].every(s => !('byStatus' in s)))
  assert.match(report.executableSha256, /^[a-f0-9]{64}$/)
  for (const sample of [...report.trials, ...report.totals]) {
    assert.ok(sample.p50Ms <= sample.p95Ms && sample.p95Ms <= sample.p99Ms)
    assert.ok(sample.requestsPerSecond > 0)
  }
})

test('compare the same prices on one Blasto worker and a separate Node server', async () => {
  await assert.rejects(compare(['--node', '0']), /Use 6/)
  await assert.rejects(compare(['--unknown']), /Use 6/)
  const report = await compare(['--node', '24', '4', '2'])
  assert.deepEqual(report.trials.map(x => x.server), ['blasto', 'node', 'node', 'blasto'])
  assert.deepEqual(report.trials.map(x => x.threads), [1, undefined, undefined, 1])
  assert.deepEqual(report.totals.map(x => [x.server, x.count]), [['blasto', 48], ['node', 48]])
  assert.deepEqual(report.options, {
    requests: 24, concurrency: 4, pairs: 2, warmup: 8, keepAlive: false, gateway: false,
  })
  assert.match(report.nodeSourceSha256, /^[a-f0-9]{64}$/)
  assert.match(report.executableSha256, /^[a-f0-9]{64}$/)
})

test('mixed trials keep the two latency distributions separate', () => {
  const options = { requests: 1000, concurrency: 16, pairs: 4, mixed: true }
  assert.deepEqual(settings(['--mixed']), options)
  assert.deepEqual(settings(['--mixed', '20000', '64', '4']),
    { ...options, requests: 20000, concurrency: 64 })
  for (const args of [['6', '1'], ['9', '2'], ['20000', '1', '6'], ['--mixed'], ['8', '--node']]) {
    assert.throws(() => settings(['--mixed', ...args]))
  }
  // The invalid quantities bookend each group of eight, even across trials.
  const times = [104, 6, 5, 4, 3, 2, 1, 102, 101, 7, 8, 9, 10, 11, 12, 103]
  const result = summary(times, 200, true)
  assert.deepEqual(result.byStatus, {
    200: { count: 12, p50Ms: 6, p95Ms: 12, p99Ms: 12 },
    400: { count: 4, p50Ms: 102, p95Ms: 104, p99Ms: 104 },
  })
  assert.equal(result.requestsPerSecond, 80)
  assert.equal(result.p50Ms, 8)
  assert.equal(times[0], 104)
})

test('time accepted and rejected orders on native workers and Node', async () => {
  for (const args of [['--mixed'], ['--node', '--mixed'], ['--mixed', '--node']]) {
    const replies = channel('http.client.response.finish')
    const counts = new Map()
    const countReply = ({ response }) => {
      const status = response.statusCode
      counts.set(status, (counts.get(status) ?? 0) + 1)
    }
    replies.subscribe(countReply)
    let report
    try {
      report = await compare([...args, '24', '3', '2'])
    } finally {
      replies.unsubscribe(countReply)
    }
    // Two preflights (6 + 2 each), four warmups (5 + 1 each) and
    // four measured trials (18 + 6 each). Count actual HTTP replies.
    assert.deepEqual(Object.fromEntries(counts), { 200: 104, 400: 32 })
    assert.equal(report.options.mixed, true)
    assert.equal(report.options.warmup, 6)
    assert.deepEqual(report.trials.map(x => x.server ?? x.threads),
      args.includes('--node') ? ['blasto', 'node', 'node', 'blasto'] : [1, 4, 4, 1])
    for (const sample of [...report.trials, ...report.totals]) {
      const { count, byStatus } = sample
      assert.equal(count, sample.pair ? 24 : 48)
      assert.equal(byStatus[200].count, count * 3 / 4)
      assert.equal(byStatus[400].count, count / 4)
      for (const group of Object.values(byStatus)) {
        assert.ok(group.p50Ms > 0 && group.p50Ms <= group.p95Ms && group.p95Ms <= group.p99Ms)
      }
    }
  }
  await assert.rejects(compare(['--node', '--node']), /Use 6/)
})
