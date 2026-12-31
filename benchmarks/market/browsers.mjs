// Run one release bundle locally, with no web server or external page requests.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { timeOrders } from './orders.mjs'

const require = createRequire(new URL('../../examples/frameworks/package.json', import.meta.url))
const { chromium, firefox, webkit } = require('playwright')
const folder = process.argv[2]
const cents = JSON.parse(process.argv[3])
const entry = join(folder, 'blasto.mjs')
const wasm = readFileSync(join(folder, 'program.wasm'))
const { Blasto } = await import(pathToFileURL(entry))
const local = await Blasto.load(new WebAssembly.Module(wasm))
const results = { node: { version: process.version, ...timeOrders(local.apples, cents) } }

const origin = 'https://market.test'
const files = new Map([
  [origin + '/', ['text/html', '<!doctype html><title>Market</title>']],
  [origin + '/orders.mjs', ['text/javascript', readFileSync(new URL('orders.mjs', import.meta.url))]],
  [origin + '/blasto.mjs', ['text/javascript', readFileSync(entry)]],
  [origin + '/program.wasm', ['application/wasm', wasm]],
])
for (const engine of [chromium, firefox, webkit]) {
  const name = engine.name()
  const browser = await engine.launch({
    executablePath: process.env[name.toUpperCase() + '_PATH'],
    ...(engine === chromium && { chromiumSandbox: true }),
  })
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' })
    await page.route('**/*', route => {
      const file = files.get(route.request().url())
      if (!file) return route.abort()
      return route.fulfill({ contentType: file[0], body: file[1] })
    })
    await page.goto(origin)
    const stats = await page.evaluate(async prices => {
      const { timeOrders } = await import('/orders.mjs')
      const { Blasto } = await import('/blasto.mjs')
      const market = await Blasto.load()
      return timeOrders(market.apples, prices)
    }, cents)
    results[name] = { version: browser.version(), ...stats }
  } finally {
    await browser.close()
  }
}
console.log(JSON.stringify(results))
