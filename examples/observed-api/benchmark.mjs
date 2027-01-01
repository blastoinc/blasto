import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { cpus, arch, platform, release } from 'node:os'
import { exchange, executable, market, nodeMarket, nodeSource } from './local.mjs'

export function settings(args) {
  const flags = new Set()
  while (['--mixed', '--node'].includes(args[0]) && !flags.has(args[0])) {
    flags.add(args[0])
    args = args.slice(1)
  }
  const [requests = '1000', concurrency = '16', pairs = '4'] = args
  if (args.length > 3 || args.some(n => !/^[1-9]\d{0,4}$/.test(n)) ||
      +requests < 6 || +requests > 20000 || +concurrency > Math.min(64, +requests) ||
      +pairs < 2 || +pairs > 20 || +pairs % 2 || +pairs * +requests > 100000) {
    throw new Error('Use 6–20000 requests, 1–64 clients and 2–20 even pairs, up to 100000 requests per server')
  }
  const options = { requests: +requests, concurrency: +concurrency, pairs: +pairs }
  if (flags.has('--mixed')) {
    if (options.requests % 8) throw new Error('Use a multiple of 8 requests for --mixed')
    options.mixed = true
  }
  if (flags.has('--node')) options.versusNode = true
  return options
}

const expected = Array.from({ length: 8 }, (_, bags) => ({
  path: '/apples?bags=' + bags,
  status: bags >= 1 && bags <= 6 ? 200 : 400,
  body: JSON.stringify(bags >= 1 && bags <= 6 ? { cents: bags * 125 } : { error: 'invalid_request' }) + '\n',
}))

async function check(port, sample) {
  const reply = await exchange(port, sample.path)
  if (reply.status !== sample.status || reply.body !== sample.body ||
      reply.type !== 'application/json; charset=utf-8') {
    throw new Error('Unexpected market response for ' + sample.path)
  }
}

export async function verify(port) {
  for (const sample of expected) await check(port, sample)
}

function latency(times) {
  const sorted = [...times].sort((a, b) => a - b)
  const rank = percent => sorted[Math.ceil(sorted.length * percent / 100) - 1]
  return {
    count: times.length,
    p50Ms: rank(50), p95Ms: rank(95), p99Ms: rank(99),
  }
}

export function summary(times, elapsedMs, mixed = false) {
  const result = { ...latency(times), elapsedMs, requestsPerSecond: times.length * 1000 / elapsedMs }
  if (mixed) {
    // Times are stored by request index, not completion order. Each trial
    // has whole cycles so the same grouping works for the pooled samples.
    const group = status => latency(times.filter((_, i) => expected[i % expected.length].status === status))
    result.byStatus = { 200: group(200), 400: group(400) }
  }
  return result
}

async function load(port, count, concurrency, cycle) {
  const times = new Array(count)
  let next = 0
  async function client() {
    while (next < count) {
      const i = next++
      const start = performance.now()
      await check(port, cycle[i % cycle.length])
      times[i] = performance.now() - start
    }
  }
  const start = performance.now()
  await Promise.all(Array.from({ length: concurrency }, client))
  return { times, elapsedMs: performance.now() - start }
}

export async function compare(args) {
  const { versusNode, ...options } = settings(args)
  const { requests, concurrency, pairs, mixed } = options
  const cycle = mixed ? expected : expected.slice(1, 7)
  const warmup = 2 * concurrency
  const servers = []
  const trials = []
  const targets = versusNode
    ? [{ server: 'blasto', threads: 1 }, { server: 'node' }]
    : [{ threads: 1 }, { threads: 4 }]
  const totals = targets.map(target => ({ target, elapsed: 0, times: [] }))
  try {
    for (const run of totals) {
      const server = run.target.server === 'node' ? await nodeMarket() : await market(run.target.threads)
      servers.push(server)
      await verify(server.port)
    }
    for (let pair = 0; pair < pairs; pair++) {
      for (const i of pair % 2 ? [1, 0] : [0, 1]) {
        const run = totals[i]
        const { port } = servers[i]
        await load(port, warmup, concurrency, cycle)
        const { times, elapsedMs } = await load(port, requests, concurrency, cycle)
        run.elapsed += elapsedMs
        run.times.push(...times)
        trials.push({ pair: pair + 1, ...run.target, ...summary(times, elapsedMs, mixed) })
      }
    }
    return {
      host: { node: process.version, platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model },
      executableSha256: createHash('sha256').update(readFileSync(executable)).digest('hex'),
      ...(versusNode ? { nodeSourceSha256: createHash('sha256').update(readFileSync(nodeSource)).digest('hex') } : {}),
      options: { ...options, warmup, keepAlive: false, gateway: false },
      trials,
      totals: totals.map(run => ({ ...run.target, ...summary(run.times, run.elapsed, mixed) })),
    }
  } finally {
    await Promise.all(servers.map(s => s.close()))
  }
}

if (import.meta.main) console.log(JSON.stringify(await compare(process.argv.slice(2)), null, 2))
