import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { checkEdits } from '../exercise.mjs'

const config = JSON.parse(readFileSync('src-tauri/tauri.conf.json'))
const dist = join('src-tauri', config.build.frontendDist)
const files = new Map([
  ['/index.html', 'text/html'],
  ['/sheet.css', 'text/css'],
  ['/sheet.mjs', 'text/javascript'],
  ['/kit/blasto.mjs', 'text/javascript'],
  ['/kit/program.wasm', 'application/wasm'],
])

test('only five local assets, no dev URL or native permissions', () => {
  assert.equal(config.build.devUrl, undefined)
  assert.deepEqual(config.build.beforeDevCommand, { script: config.build.beforeBuildCommand, wait: true })
  assert.equal(config.app.withGlobalTauri, false)
  assert.equal(config.app.security.assetProtocol.enable, false)
  assert.deepEqual(config.app.security.capabilities, [
    { identifier: 'worksheet', windows: ['main'], permissions: [] },
  ])
  assert.equal(config.app.windows.length, 1)
  assert.equal(config.app.windows[0].create, false)
  assert.equal(config.app.windows[0].dragDropEnabled, false)
  assert.equal(config.app.windows[0].useHttpsScheme, true)
  assert.deepEqual(readdirSync(dist).sort(), ['index.html', 'kit', 'sheet.css', 'sheet.mjs'])
  assert.deepEqual(readdirSync(join(dist, 'kit')).sort(), ['blasto.mjs', 'program.wasm'])
  for (const name of ['index.html', 'sheet.css', 'sheet.mjs']) {
    assert.deepEqual(readFileSync(join(dist, name)), readFileSync(join('../app', name)))
  }
})

test('native navigation policy', () => {
  const work = mkdtempSync('.work-test-')
  try {
    const bin = join(work, process.platform === 'win32' ? 'policy.exe' : 'policy')
    execFileSync('rustc', ['--edition=2021', '--test', 'src-tauri/src/navigation.rs', '-o', bin])
    execFileSync(bin, { stdio: 'inherit' })
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

test('staged worksheet edits survive restarting Chromium', { timeout: 90000 }, async t => {
  // This server is only for exercising the actual frontendDist in a browser.
  const server = createServer((req, res) => {
    const type = files.get(req.url)
    if (!type) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Security-Policy': config.app.security.csp,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    }).end(readFileSync(join(dist, req.url)))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())

  const origin = 'http://127.0.0.1:' + server.address().port
  const profile = mkdtempSync('.work-profile-')
  const errors = []
  const requests = new Set()
  const { width, height } = config.app.windows[0]
  async function open(check) {
    const context = await chromium.launchPersistentContext(profile, {
      chromiumSandbox: true,
      executablePath: process.env.CHROMIUM_PATH,
      viewport: { width, height },
    })
    try {
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== origin || !files.has(url.pathname)) {
          errors.push('Unexpected request ' + url)
          return route.abort()
        }
        requests.add(url.pathname)
        return route.continue()
      })
      const page = context.pages()[0]
      page.on('pageerror', error => errors.push(error.message))
      await page.goto(origin + '/' + config.app.windows[0].url)
      await check(page)
    } finally {
      await context.close()
    }
  }

  try {
    await open(checkEdits)
    await open(async page => {
      await page.locator('#save:enabled').waitFor({ timeout: 15000 })
      assert.equal(await page.locator('#total').textContent(), '$237.59')
      assert.equal(await page.locator('#A2').inputValue(), '<b>Aster</b>')
      await page.route('**/kit/program.wasm', route => route.fulfill({ status: 404 }), { times: 1 })
      await page.reload()
      await page.locator('#retry').waitFor()
      assert.equal(await page.locator('#save').isDisabled(), true)
      await page.locator('#retry').click()
      await page.locator('#save:enabled').waitFor()
      assert.equal(await page.locator('#total').textContent(), '$237.59')
    })
    assert.deepEqual(errors, [])
    assert.deepEqual(requests, new Set(files.keys()))
  } finally {
    rmSync(profile, { recursive: true, force: true })
  }
})
