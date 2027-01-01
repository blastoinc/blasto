import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { stripVTControlCharacters } from 'node:util'
import { chromium, firefox, webkit } from 'playwright'

const engines = { chromium, firefox, webkit }
const selected = process.argv.length === 2 ? ['chromium'] : process.argv.slice(2)
for (const name of selected) assert.ok(Object.hasOwn(engines, name), 'Choose chromium, firefox or webkit')

async function start(cwd, app = 'next', bundler = '--webpack') {
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }
  if (env.BLASTO) env.BLASTO = resolve(env.BLASTO)
  const flags = app === 'next-server' ? ['--server'] : []
  execFileSync(process.execPath, ['build-kit.mjs', ...flags], { cwd, env })
  const server = spawn(process.execPath, [
    resolve('node_modules/next/dist/bin/next'), 'dev', app, bundler,
    '--hostname', '127.0.0.1', '--port', '0',
  ], { cwd, env, stdio: ['ignore', 'pipe', 'inherit'] })
  const exit = once(server, 'exit')
  const close = async () => {
    server.kill('SIGTERM')
    await exit
  }
  try {
    const url = await new Promise((accept, reject) => {
      const timer = setTimeout(() => reject(new Error('Next.js did not start')), 90000).unref()
      exit.then(() => {
        clearTimeout(timer)
        reject(new Error('Next.js stopped during startup'))
      }, reject)
      let log = ''
      server.stdout.on('data', chunk => {
        if (log === null) return
        log += stripVTControlCharacters(chunk.toString())
        const address = log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
        if (address && log.includes('Ready')) {
          clearTimeout(timer)
          log = null
          accept(address)
        }
      })
    })
    return { url, close }
  } catch (error) {
    await close()
    throw error
  }
}

// Move the row size into a helper. After the first build, edit only that file.
async function useHelper(rule) {
  const helper = join(dirname(rule), 'rules/space.blasto')
  await mkdir(dirname(helper), { recursive: true })
  const change = seats => writeFile(helper,
    `export function space(people: u8): string { return people <= ${seats} ? "One row" : "Two rows"; }\n`)
  await change(4)
  await writeFile(rule, `import { space } from "./rules/space.blasto";
export function seating(people: u8): string { return space(people); }
function main(): void { console.log(seating(5)); }
`)
  return change
}

async function copyConfig(cwd, app) {
  // The test copy shares the outer project's node_modules. Let Next.js
  // infer the test root from the lockfile beside those dependencies.
  await cp(join(app, 'next.config.mjs'), join(cwd, app, 'starter.mjs'))
  await writeFile(join(cwd, app, 'next.config.mjs'), `
import config from './starter.mjs'
delete config.turbopack.root
export default config
`)
}

async function checkClient(t, bundler) {
  const root = await mkdtemp(resolve('.build-next-'))
  const cwd = join(root, 'frameworks')
  const browsers = []
  let server
  try {
    for (const file of ['build-kit.mjs', 'package.json', 'next/app', 'next/seating-preview.json',
      'next/seating.cjs', 'react/Seating.jsx', 'seating.js', 'style.css']) {
      await cp(file, join(cwd, file), { recursive: true })
    }
    await copyConfig(cwd, 'next')
    const rule = join(root, 'browser/client/rows.blasto')
    const source = await readFile('../browser/client/rows.blasto', 'utf8')
    await mkdir(dirname(rule), { recursive: true })
    await writeFile(rule, source)
    server = await start(cwd, 'next', '--' + bundler.toLowerCase())
    const pages = []
    for (const name of selected) {
      const browser = await engines[name].launch({
        executablePath: process.env[name.toUpperCase() + '_PATH'],
        ...(name === 'chromium' && { chromiumSandbox: true }),
      })
      browsers.push(browser)
      t.diagnostic(name + ' ' + browser.version())
      const page = await browser.newPage()
      page.setDefaultTimeout(120000)
      await page.goto(server.url)
      await page.locator('main output').filter({ hasText: 'One row' }).waitFor()
      await page.locator('#guests').press('ArrowRight')
      await page.evaluate(() => { globalThis.originalPage = true })
      pages.push(page)
    }
    async function expect(rows, enabled = true) {
      for (const page of pages) {
        const output = page.locator('main output')
        await output.filter({ hasText: rows }).waitFor({ state: 'attached' })
        assert.equal(await output.innerText(), rows)
        const slider = page.locator('#guests')
        assert.equal(await slider.inputValue(), '5')
        assert.equal(await slider.isEnabled(), enabled)
        assert.equal(await page.evaluate(() => globalThis.originalPage), true)
      }
    }
    await expect('Two rows')
    const wider = source.replace('people <= 4', 'people <= 5')
      .replace('seating(5) === "Two rows"', 'seating(5) === "One row"')
    await writeFile(rule, wider)
    await expect('One row')
    const restart = bundler === 'Turbopack' ? 'Restart npm run next:turbo' : 'Restart npm run next'
    for (const [bad, message] of [
      [source.replace('people <= 4', 'people <= missing'), 'E0425'],
      [source.replace('people: u8', 'people: u16'), restart],
    ]) {
      const notices = pages.map(page => bundler === 'Turbopack'
        ? page.locator('main [role=alert]').filter({ hasText: message }).waitFor()
        : page.waitForEvent('console', msg => msg.text().includes(message)))
      await Promise.all([...notices, writeFile(rule, bad)])
      await expect('One row')
    }
    await writeFile(rule, source)
    await expect('Two rows')

    if (bundler === 'webpack') {
      // If a valid edit fails to download, stop showing the old answer.
      for (const page of pages) {
        await page.route('**/*.wasm', route => route.abort(), { times: 1 })
      }
      await writeFile(rule, wider.replace('people <= 5', 'people <= 6'))
      await expect('Could not load seating.', false)
    } else {
      for (const page of pages) assert.equal(await page.locator('main [role=alert]').count(), 0)
    }
    await writeFile(rule, wider)
    await expect('One row')
    const change = await useHelper(rule)
    await expect('Two rows')
    await change(5)
    await expect('One row')
    if (bundler === 'Turbopack') {
      // A visitor with no previous build must not get the old packaged answer.
      await rm(join(dirname(rule), 'rules/space.blasto'))
      for (const page of pages) {
        await page.locator('main [role=alert]').filter({ hasText: 'Using the last working rule.' }).waitFor()
      }
      await expect('One row')
      const fresh = await browsers[0].newPage()
      await fresh.goto(server.url)
      await fresh.locator('main [role=alert]').waitFor()
      assert.equal(await fresh.locator('main output').innerText(), 'Unavailable')
      assert.ok(await fresh.locator('#guests').isDisabled())
      await change(4)
      await expect('Two rows')
      await fresh.locator('main output').filter({ hasText: 'One row' }).waitFor()
      assert.ok(await fresh.locator('#guests').isEnabled())
    }
  } finally {
    await Promise.all(browsers.map(browser => browser.close()))
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
}

for (const bundler of ['webpack', 'Turbopack']) {
  test(`Next.js updates the slider with ${bundler}`, { timeout: 480000 }, t => checkClient(t, bundler))
  test(`Next.js updates HTML and Server Component replies with ${bundler}`, { timeout: 480000 },
    () => checkServer(bundler))
}

async function checkServer(bundler) {
  const root = await mkdtemp(resolve('.build-next-server-'))
  const cwd = join(root, 'frameworks')
  let server
  try {
    for (const file of ['build-kit.mjs', 'package.json', 'next-server/app',
      'next/seating.cjs', 'style.css']) {
      await cp(file, join(cwd, file), { recursive: true })
    }
    await copyConfig(cwd, 'next-server')
    const rule = join(root, 'browser/client/rows.blasto')
    const source = await readFile('../browser/client/rows.blasto', 'utf8')
    await mkdir(dirname(rule), { recursive: true })
    await writeFile(rule, source)
    server = await start(cwd, 'next-server', '--' + bundler.toLowerCase())
    const url = server.url + '/?guests=5'
    const wasm = join(cwd, 'next-server/node_modules/@tour/seating/program.wasm')
    const original = await readFile(wasm)

    // The previous build may answer until the bundler finishes the edit.
    async function expect(rows, problem) {
      const deadline = Date.now() + 90000
      while (true) {
        const response = await fetch(url)
        const html = await response.text()
        const result = html.match(/<output[^>]*>([^<]+)<\/output>/)?.[1]
        if (problem ? response.status === 500 && html.includes(problem)
          : response.status === 200 && result === rows) break
        if (Date.now() >= deadline) {
          assert.fail(`Expected ${problem || rows}, got HTTP ${response.status} with ${result}`)
        }
        await delay(250)
      }
      if (problem) return
      const flight = await fetch(url, { headers: { RSC: '1' } })
      assert.equal(flight.status, 200)
      assert.match(flight.headers.get('content-type'), /^text\/x-component/)
      const body = await flight.text()
      assert.ok(body.includes(rows))
      assert.doesNotMatch(body, /program\.wasm|@tour\/seating|AGFzbQEAAAA/)

      // Next compiles the Route Handler separately from the page.
      const api = await fetch(server.url + '/api/seating?guests=5')
      assert.equal(api.status, 200)
      assert.deepEqual(await api.json(), { guests: 5, rows })
    }

    await expect('Two rows')
    const wider = source.replace('people <= 4', 'people <= 5')
      .replace('seating(5) === "Two rows"', 'seating(5) === "One row"')
    await writeFile(rule, wider)
    await expect('One row')
    await writeFile(rule, source.replace('people <= 4', 'people <= missing'))
    await expect(null, 'E0425')
    await writeFile(rule, source)
    await expect('Two rows')
    await writeFile(rule, source.replace('people: u8', 'people: u16'))
    const command = bundler === 'Turbopack' ? 'next-server:turbo' : 'next-server'
    await expect(null, `Restart npm run ${command} to rebuild`)
    await writeFile(rule, wider)
    await expect('One row')
    const change = await useHelper(rule)
    await expect('Two rows')
    await change(5)
    await expect('One row')
    await change('missing')
    await expect(null, 'E0425')
    await change(4)
    await expect('Two rows')
    await rm(join(dirname(rule), 'rules/space.blasto'))
    await expect(null, 'cannot load')
    await change(5)
    await expect('One row')
    assert.deepEqual(await readFile(wasm), original)
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
}
