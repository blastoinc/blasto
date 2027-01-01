import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium, firefox, webkit } from 'playwright'

const engines = { chromium, firefox, webkit }
const engine = process.env.BLASTO_WORKER_BROWSER ?? 'chromium'
assert.ok(Object.hasOwn(engines, engine), 'Choose chromium, firefox or webkit')

for (const mode of ['fresh', 'persistent']) test(`use a ${mode} browser bundle in a dedicated module worker`, { timeout: 180000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'blasto-worker-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'counter.blasto'), `
    function nextCount(value: u8): u8 { return value + 1; }
    function identity(value: u64): u64 { return value; }
    function adjust(n: u32, change: (n: u32) => u32): u32 { return change(n); }
    function main(): void {}
  `)
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', join(dir, 'counter.blasto'), '--emit=browser', '--release',
    ...(mode === 'persistent' ? ['--persistent'] : []),
    '--function', 'nextCount', '--function', 'identity', '--function', 'adjust', '-o', join(dir, 'kit'),
  ], { stdio: 'inherit' })
  for (const name of ['index.mjs', 'index.d.mts']) copyFileSync(name, join(dir, name))
  writeFileSync(join(dir, 'example.mts'), `
    import type { BlastoExports } from './kit/blasto.mjs'
    import { connect } from './index.mjs'
    const controller = new AbortController()
    const worker = connect<BlastoExports>(new Worker('./worker.mjs', { type: 'module' }), {
      signal: controller.signal,
    })
    // @ts-expect-error Pass the signal, not its controller.
    connect(new Worker('./worker.mjs'), { signal: controller })
    const api = await worker.ready
    const count: Promise<number> = api.nextCount(4)
    const id: Promise<bigint> = api.identity(3n)
    // @ts-expect-error functions cannot travel in a worker message
    api.adjust(4, (n: number) => n + 1)
    // @ts-expect-error u64 requires bigint
    api.identity(1)
    // @ts-expect-error Blasto did not expose this function
    api.extra()
    worker.dispose()
  `)
  execFileSync(process.execPath, [
    'node_modules/typescript/bin/tsc', '--strict', '--noEmit', '--target', 'es2022',
    '--module', 'nodenext', join(dir, 'example.mts'),
  ], { stdio: 'inherit' })

  const imports = "import { serve } from './index.mjs'; import { Blasto } from './kit/blasto.mjs';"
  const files = new Map([
    ['/', '<!doctype html><title>Worker test</title>'],
    ['/worker.mjs', imports + 'serve(() => Blasto.load())'],
    ['/bad-load.mjs', imports + "serve(() => Blasto.load('./absent.wasm'))"],
    ['/crash.mjs', `
      onmessage = ({ data }) => {
        if (data.id === 0) postMessage({ id: 0, ok: true, value: ['run'] })
        else throw new Error('Worker stopped')
      }
    `],
    ['/silent.mjs', 'onmessage = () => {}'],
    ['/malformed.mjs', 'onmessage = () => postMessage(null)'],
  ])
  for (const path of ['index.mjs', 'kit/blasto.mjs', 'kit/program.wasm']) {
    files.set('/' + path, readFileSync(join(dir, path)))
  }
  const server = createServer(({ url }, response) => {
    if (!files.has(url)) return response.writeHead(404).end()
    const mime = url === '/' ? 'text/html' : url.endsWith('.wasm') ? 'application/wasm' : 'text/javascript'
    response.writeHead(200, { 'Content-Type': mime }).end(files.get(url))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const browser = await engines[engine].launch({
    executablePath: process.env[engine.toUpperCase() + '_PATH'],
    ...(engine === 'chromium' && { chromiumSandbox: true }),
  })
  t.diagnostic(engine + ' ' + browser.version())
  t.after(() => browser.close())
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:' + server.address().port)
  const cancelled = await page.evaluate(async () => {
    const { connect } = await import('./index.mjs')
    const worker = (name = 'worker') => new Worker('./' + name + '.mjs', { type: 'module' })
    const rejectsWith = (promise, reason) => promise.then(() => false, error => error === reason)
    const before = new AbortController()
    before.abort(new Error('Left the page'))
    const unused = worker()
    let sent = 0
    const post = unused.postMessage.bind(unused)
    unused.postMessage = (...args) => { sent++; post(...args) }
    const early = connect(unused, { signal: before.signal })
    const skipped = await rejectsWith(early.ready, before.signal.reason)

    const loading = new AbortController()
    const boot = connect(worker('silent'), { signal: loading.signal })
    loading.abort()
    const interrupted = await rejectsWith(boot.ready, loading.signal.reason)

    const thread = worker()
    const controller = new AbortController()
    try {
      connect(thread, { signal: controller })
      throw new Error('Accepted an invalid signal')
    } catch (error) {
      if (!(error instanceof TypeError)) throw error
    }
    // Bad options did not take ownership. One signal stops this client only.
    const active = connect(thread, { signal: controller.signal })
    const other = connect(worker())
    const [api, sibling] = await Promise.all([active.ready, other.ready])
    const first = await api.nextCount(4)
    const waiting = Array.from({ length: 128 }, (_, n) => api.nextCount(n))
    const full = await api.nextCount(1).then(() => false, error => error instanceof RangeError)
    controller.abort(null)
    active.dispose()
    waiting.push(api.nextCount(2))
    const stopped = await Promise.all(waiting.map(call => rejectsWith(call, null)))
    const unaffected = await sibling.nextCount(6)
    other.dispose()
    return { sent, skipped, interrupted, first, full, stopped: stopped.filter(Boolean).length, unaffected }
  })
  assert.deepEqual(cancelled, {
    sent: 0, skipped: true, interrupted: true, first: 5, full: true, stopped: 129, unaffected: 7,
  })

  const results = await page.evaluate(async () => {
    const { connect, serve } = await import('./index.mjs')
    const worker = (file = 'worker') => new Worker('./' + file + '.mjs', { type: 'module' })
    const failure = async run => {
      try { await run() } catch (error) { return error.name + ': ' + error.message }
      throw new Error('Expected rejection')
    }
    const { Blasto } = await import('./kit/blasto.mjs')
    const local = await Blasto.load()
    const adjusted = local.adjust(4, n => n + 1)
    const thread = worker()
    const client = connect(thread)
    const api = await client.ready
    const calls = await Promise.all([api.nextCount(2), api.identity(9007199254740993n), api.nextCount(4)])
    const errors = [
      await failure(() => api.nextCount(300)),
      await failure(() => api.nextCount(255)),
      await failure(() => api.nextCount(() => {})),
      await failure(() => connect(thread)),
      await failure(() => serve(() => {})),
    ]
    const recovered = await api.nextCount(6)
    const waiting = [api.nextCount(0), api.nextCount(1)]
    client.dispose()
    client.dispose()
    waiting.push(api.nextCount(2))
    const disposed = await Promise.all(waiting.map(p => failure(() => p)))
    const boot = connect(worker())
    boot.dispose()
    const early = await failure(() => boot.ready)
    const broken = await connect(worker('crash')).ready
    const crashes = await Promise.all([failure(() => broken.run()), failure(() => broken.run())])
    const failures = await Promise.all(['bad-load', 'malformed', 'silent'].map(name =>
      failure(() => connect(worker(name), { timeoutMs: name === 'silent' ? 100 : 30000 }).ready)))
    return { adjusted, calls, errors, recovered, disposed, early, crashes, failures }
  })
  assert.equal(results.adjusted, 5)
  assert.deepEqual(results.calls, [3, 9007199254740993n, 5])
  assert.match(results.errors[0], /RangeError/)
  assert.match(results.errors[1], /Error/)
  assert.match(results.errors[2], /DataCloneError/)
  assert.match(results.errors[3], /new dedicated Worker/)
  assert.match(results.errors[4], /dedicated worker/)
  assert.equal(results.recovered, 7)
  for (const failure of [...results.disposed, results.early]) assert.match(failure, /disposed/)
  assert.match(results.failures[0], /404/)
  for (const crash of results.crashes) assert.match(crash, /Worker stopped|worker failed/)
  assert.match(results.failures[1], /Invalid Blasto worker reply/)
  assert.match(results.failures[2], /timed out/)
})
