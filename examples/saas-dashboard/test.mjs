import assert from 'node:assert/strict'
import { execFileSync, fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { cli, rules, source } from './rules.mjs'
import { validReport } from './report.mjs'
import { openDashboard } from './server.mjs'

const run = (bin, ...args) => execFileSync(bin, args, { encoding: 'utf8', timeout: 120000 })

test('the same six overage rules pass on native, WASI and the loaded module', t => {
  const dir = mkdtempSync(join(tmpdir(), 'usage-check-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const spec = fileURLToPath(new URL('usage.blastospec', import.meta.url))
  const { version, operation, revision, inputs, output, examples } = JSON.parse(readFileSync(spec))
  const wasi = fileURLToPath(new URL('../../tests/wasi.mjs', import.meta.url))
  run(cli, 'spec', 'check', spec)
  for (const target of ['blasto-native', 'blasto-wasi']) {
    const wasm = target === 'blasto-wasi'
    const flags = wasm ? ['--target', 'wasm32-wasip1'] : []
    const binary = join(dir, wasm ? 'usage.wasm' : process.platform === 'win32' ? 'usage.exe' : 'usage')
    run(cli, 'test', source, ...flags)
    run(cli, 'build', source, ...flags, '-o', binary)
    const results = examples.map(({ id, inputs, expected }) => {
      const { used, included } = inputs
      const args = [String(used), String(included)]
      const text = wasm ? run(process.execPath, '--no-warnings', wasi, binary, ...args) : run(binary, ...args)
      assert.equal(text.trim(), String(expected), target + ' ' + id)
      assert.equal(rules.overage(used, included), expected)
      return { id, inputs, actual: Number(text) }
    })
    const report = join(dir, target + '.json')
    writeFileSync(report, JSON.stringify({ version, operation, revision, target, inputs, output, results }))
    run(cli, 'spec', 'check', spec, '--results', report, '--target', target)
  }
})

test('the dashboard module follows the retry examples', t => {
  const dir = mkdtempSync(join(tmpdir(), 'retry-check-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const spec = fileURLToPath(new URL('retry.blastospec', import.meta.url))
  const { version, operation, revision, inputs, output, examples } = JSON.parse(readFileSync(spec))
  const results = examples.map(({ id, inputs }) => ({
    id, inputs, actual: rules.retrySeconds(inputs.reads, inputs.remaining),
  }))
  const target = 'blasto-browser'
  const report = join(dir, 'retry.json')
  writeFileSync(report, JSON.stringify({ version, operation, revision, target, inputs, output, results }))
  run(cli, 'spec', 'check', spec, '--results', report, '--target', target)
})

function get(app, path, { headers, method, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = request(app.url, { path, method, headers, timeout: 5000 }, res => {
      let text = ''
      res.setEncoding('utf8')
      res.on('data', part => { text += part })
      res.on('error', reject)
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }))
    })
    req.on('timeout', () => req.destroy(new Error('Local request timed out')))
    req.on('error', reject)
    req.end(body)
  })
}

const latest = '/api/usage?workspace=harbor&week=latest'
const previous = '/api/usage?workspace=harbor&week=previous'
const spruce = '/api/usage?workspace=spruce&week=latest'

test('the browser accepts Blasto totals and rejects a change to any one field', () => {
  for (const included of [1, 30, 600, 1000, 65535]) {
    for (const daily of [
      [0, 0, 0, 0, 0, 0, 0],
      [1, 2, 3, 4, 5, 6, 7],
      [included - 1, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, included, 0, 0, 0],
      [0, 0, 1, 0, 0, 0, included],
      Array(7).fill(65535),
    ]) {
      const totals = rules.summarize(daily, included)
      assert.equal(validReport({ daily, included, totals }), true)
      for (const field of ['used', 'remaining', 'extra', 'cents', 'percent']) {
        const changed = { ...totals, [field]: totals[field] + 1 }
        assert.equal(validReport({ daily, included, totals: changed }), false, field)
      }
    }
  }
})

test('report inputs stay within the daily and plan limits even when the arithmetic agrees', () => {
  const daily = [1, 0, 0, 0, 0, 0, 0]
  const totals = { used: 1, remaining: 0, extra: 0, cents: 0, percent: 100 }
  for (const days of [daily.slice(0, 6), [...daily, 0], [0.5, 0.5, 0, 0, 0, 0, 0],
    [-1, 2, 0, 0, 0, 0, 0], [1, null, 0, 0, 0, 0, 0]]) {
    assert.equal(validReport({ daily: days, included: 1, totals }), false)
  }
  assert.equal(validReport({ daily, included: 0, totals: { ...totals, extra: 1, cents: 8 } }), false)
  assert.equal(validReport({ daily, included: 65536, totals: { ...totals, remaining: 65535, percent: 0 } }), false)
  assert.equal(validReport({
    daily: [65536, 0, 0, 0, 0, 0, 0], included: 65535,
    totals: { ...totals, used: 65536, extra: 1, cents: 8 },
  }), false)
  assert.equal(validReport({ daily, included: 1, totals: null }), false)
})

test('all four reports use their own daily values and plan', async t => {
  const app = await openDashboard()
  t.after(app.close)
  for (const [workspace, week, included, used, remaining, extra, cents, percent] of [
    ['harbor', 'latest', 1000, 780, 220, 0, 0, 78],
    ['harbor', 'previous', 1000, 1000, 0, 0, 0, 100],
    ['spruce', 'latest', 600, 700, 0, 100, 800, 100],
    ['spruce', 'previous', 600, 0, 600, 0, 0, 0],
  ]) {
    const response = await get(app, '/api/usage?workspace=' + workspace + '&week=' + week)
    assert.equal(response.status, 200)
    assert.equal(response.headers['cache-control'], 'no-store')
    assert.equal(response.headers['content-type'], 'application/json')
    const { daily, ...rest } = JSON.parse(response.text)
    assert.equal(daily.length, 7)
    assert.equal(daily.reduce((a, b) => a + b), used)
    assert.deepEqual(rest, { workspace, week, included, totals: { used, remaining, extra, cents, percent } })
  }
})

test('only local GETs with one known workspace and week are served', async t => {
  await assert.rejects(openDashboard(undefined, 'relative'), /absolute path/)
  const app = await openDashboard()
  t.after(app.close)
  assert.equal(new URL(app.url).hostname, '127.0.0.1')
  for (const path of ['/', '/style.css', '/client.js', '/report.mjs']) {
    const page = await get(app, path)
    assert.equal(page.status, 200)
    assert.match(page.headers['content-security-policy'], /frame-ancestors 'none'/)
  }
  assert.equal((await get(app, '/usage.blasto')).status, 404)
  assert.equal((await get(app, latest, { method: 'POST' })).status, 405)
  assert.equal((await get(app, latest, { headers: { Host: 'example.test' } })).status, 403)
  assert.equal((await get(app, latest, { headers: { Origin: 'https://example.test' } })).status, 403)
  assert.equal((await get(app, latest, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403)
  assert.equal((await get(app, latest, { headers: { 'Content-Length': 1 }, body: 'x' })).status, 400)
  for (const query of ['', '?workspace=harbor', '?workspace=__proto__&week=latest',
    '?workspace=unknown&week=latest', '?workspace=%68arbor&week=latest',
    '?workspace=harbor&week=next', '?workspace=harbor&week=latest&week=previous',
    '?workspace=spruce&workspace=harbor&week=latest', '?workspace=harbor&week=latest&extra=1']) {
    const reply = await get(app, '/api/usage' + query)
    assert.equal(reply.status, 400)
    assert.equal(reply.text, '')
  }
  assert.equal((await get(app, latest, { headers: { Origin: app.url } })).status, 200)
})

test('eight accepted reads in a rolling ten seconds, isolated by workspace', async t => {
  let now = 0
  const app = await openDashboard(() => now)
  t.after(app.close)
  assert.equal((await get(app, latest)).status, 200)
  now = 1000
  const burst = await Promise.all(Array.from({ length: 10 }, () => get(app, previous)))
  assert.equal(burst.filter(r => r.status === 200).length, 7)
  assert.equal(burst.filter(r => r.status === 429 && r.headers['retry-after'] === '9').length, 3)
  assert.equal((await get(app, spruce)).status, 200)
  assert.equal((await get(app, '/')).status, 200)
  now = 9999
  assert.equal((await get(app, latest)).headers['retry-after'], '1')
  now = 10000
  assert.equal((await get(app, latest)).status, 200)
  assert.equal((await get(app, previous)).status, 429)
  now = 11000
  assert.equal((await get(app, previous)).status, 200)
})

test('two processes share the last place and a restart keeps the window', { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'usage limits '))
  const children = new Set()
  async function start(now) {
    const child = fork(new URL('replica.fixture.mjs', import.meta.url), [dir, String(now)])
    children.add(child)
    const [url] = await Promise.race([
      once(child, 'message'),
      once(child, 'exit').then(() => { throw new Error('Replica closed before startup') }),
    ])
    return { url }
  }
  async function stop() {
    await Promise.all(Array.from(children, async child => {
      if (child.exitCode !== null || child.signalCode !== null) return
      const closed = once(child, 'exit')
      if (child.connected) child.disconnect()
      await closed
    }))
    children.clear()
  }
  try {
    const [a, b] = await Promise.all([start(1000), start(1000)])
    assert.equal((await get(b, latest + '&extra=1')).status, 400)
    for (let i = 0; i < 7; i++) assert.equal((await get(a, latest)).status, 200)
    const replies = await Promise.all(Array.from({ length: 12 }, (_, i) => get(i % 2 ? a : b, previous)))
    assert.equal(replies.filter(r => r.status === 200).length, 1)
    assert.equal(replies.filter(r => r.status === 429 && r.headers['retry-after'] === '10').length, 11)
    assert.equal((await get(b, spruce)).status, 200)
    await stop()

    let now = 10999
    const restarted = await openDashboard(() => now, dir)
    try {
      assert.equal((await get(restarted, latest)).headers['retry-after'], '1')
      now = 999
      assert.equal((await get(restarted, latest)).status, 503)
      now = 11000
      assert.equal((await get(restarted, latest)).status, 200)
      const lock = new DatabaseSync(join(dir, 'usage-limits.sqlite'))
      try {
        lock.exec('BEGIN IMMEDIATE')
        assert.equal(lock.prepare('SELECT count(*) AS reads FROM dashboard_reads').get().reads, 1)
        assert.equal((await get(restarted, latest)).status, 503)
        assert.equal((await get(restarted, '/')).status, 200)
      } finally {
        lock.close()
      }
      // A failed lock never spends a read.
      for (let i = 0; i < 7; i++) assert.equal((await get(restarted, latest)).status, 200)
      assert.equal((await get(restarted, latest)).status, 429)
    } finally {
      await restarted.close()
    }
  } finally {
    await stop()
    rmSync(dir, { recursive: true, force: true })
  }
})
