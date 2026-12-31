// Rebuild the same persistent browser module as the sheet. Keep stdout JSON.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { arch, cpus, platform } from 'node:os'
import { chromium, firefox, webkit } from 'playwright'

const memory = process.argv[2] === '--memory'
if (process.argv.length > (memory ? 3 : 2)) throw new Error('Usage: node benchmark.mjs [--memory]')
const origin = 'http://127.0.0.1'
const paths = new Map([
  ['/', {contentType: 'text/html', body: '<!doctype html><title>Order timing</title>'}],
  ['/kit/blasto.mjs', {contentType: 'text/javascript', path: 'app/kit/blasto.mjs'}],
  ['/kit/program.wasm', {contentType: 'application/wasm', path: 'app/kit/program.wasm'}],
  ['/workload.mjs', {contentType: 'text/javascript', path: 'workload.mjs'}],
])

async function measure(engine) {
  const browser = await engine.launch({
    executablePath: process.env[engine.name().toUpperCase() + '_PATH'],
    ...(engine === chromium && {chromiumSandbox: true}),
  })
  try {
    const page = await browser.newPage()
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      const file = url.origin === origin && paths.get(url.pathname)
      return file ? route.fulfill(file) : route.abort()
    })
    await page.goto(origin)
    const result = await page.evaluate(async memory => {
      const { Blasto } = await import('/kit/blasto.mjs')
      const { compare } = await import('/workload.mjs')
      const api = await Blasto.load()
      if (!memory) return compare(items => api.quote(items))
      const { profile } = await import('/memory.mjs')
      const fresh = await import('/fresh/blasto.mjs')
      const single = await fresh.Blasto.load()
      return { persistent: profile(api.quote, true), fresh: profile(single.quote, false) }
    }, memory)
    return {engine: engine.name(), version: browser.version(), ...result}
  } finally {
    await browser.close()
  }
}

execFileSync(process.execPath, ['build.mjs'], {stdio: ['ignore', 2, 2]})
const wasm = readFileSync('app/kit/program.wasm')
const report = {
  platform: platform(), arch: arch(), cpu: cpus()[0]?.model, node: process.version,
  compiler: execFileSync(process.env.BLASTO || 'blasto', ['--version'], {encoding: 'utf8'}).trim(),
  wasmBytes: wasm.length, wasmSha256: createHash('sha256').update(wasm).digest('hex'),
  results: [],
}
const work = memory && mkdtempSync('.build-')
try {
  if (memory) {
    execFileSync(process.env.BLASTO || 'blasto', [
      'build', 'order.blasto', '--release', '--emit=browser', '--function', 'quote', '-o', work + '/fresh',
    ], {stdio: ['ignore', 2, 2]})
    paths.set('/memory.mjs', {contentType: 'text/javascript', path: 'memory.mjs'})
    paths.set('/fresh/blasto.mjs', {contentType: 'text/javascript', path: work + '/fresh/blasto.mjs'})
    paths.set('/fresh/program.wasm', {contentType: 'application/wasm', path: work + '/fresh/program.wasm'})
    const fresh = readFileSync(work + '/fresh/program.wasm')
    report.freshWasmBytes = fresh.length
    report.freshWasmSha256 = createHash('sha256').update(fresh).digest('hex')
  }
  for (const engine of [chromium, firefox, webkit]) report.results.push(await measure(engine))
  console.log(JSON.stringify(report, null, 2))
} finally {
  if (work) rmSync(work, {recursive: true, force: true})
}
