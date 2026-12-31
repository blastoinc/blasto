import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createBlasto } from '@blasto/react'

test('server rendering uses the fallback without starting the loader', async () => {
  let calls = 0
  const { component } = createBlasto({ load() { calls++ } })
  const Status = component({ fallback: state => state.status })
  assert.equal(renderToString(createElement(Status)), 'loading')
  await Promise.resolve()
  assert.equal(calls, 0)
})

test('typecheck, hydrate and update the seating example', { timeout: 180000 }, async t => {
  const dir = mkdtempSync(join(process.cwd(), '.test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', '../../examples/browser/client/rows.blasto', '--emit=browser',
    '--function', 'seating', '--release', '-o', join(dir, 'kit'),
  ], { stdio: 'inherit' })
  for (const file of ['example.tsx', 'typecheck.tsx']) copyFileSync(file, join(dir, file))
  execFileSync(process.execPath, [
    'node_modules/typescript/bin/tsc', '--strict', '--target', 'es2022',
    '--module', 'nodenext', '--jsx', 'react-jsx', join(dir, 'typecheck.tsx'),
  ], { stdio: 'inherit' })

  const { Planner } = await import(join(dir, 'example.js'))
  const markup = renderToString(createElement(Planner))
  assert.match(markup, /Loading seating/)
  const { outputFiles } = await build({
    bundle: true, write: false, format: 'esm', jsx: 'automatic',
    stdin: { resolveDir: dir, loader: 'jsx', contents: `
      import { StrictMode } from 'react'
      import { hydrateRoot } from 'react-dom/client'
      import { createBlasto } from '@blasto/react'
      import { Planner, Seating } from './example.js'
      const root = hydrateRoot(document.querySelector('#app'), <StrictMode><Planner /></StrictMode>)
      window.show = guests => root.render(<Seating guests={guests} label="<img src=x>" />)
      window.hide = () => root.render(null)
      window.plan = () => root.render(<Planner />)

      const frame = document.body.appendChild(document.createElement('iframe'))
      const { component } = createBlasto({ load: async () => ({}) })
      const Check = component({
        calculate: (_, { mode }) => {
          if (mode === 'resolved') return Promise.resolve(1)
          if (mode === 'rejected') return Promise.reject(new Error('rejected'))
          if (mode === 'iframe') return frame.contentWindow.Promise.reject(new Error('other realm'))
          if (mode === 'thenable') return { then() { window.called = true } }
          return { then: 'ready' }
        },
        render: value => <output>{value.then}</output>,
        fallback: (state, { mode }) => state.status === 'calculation-error'
          ? <p role="alert">{mode}: {state.error.message}</p> : null,
      })
      window.check = mode => root.render(<Check mode={mode} />)
      for (const target of [window, frame.contentWindow]) {
        target.addEventListener('unhandledrejection', () => { window.unhandled = true })
      }
    ` },
  })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const first = Promise.withResolvers()
  let requests = 0
  await page.route('http://localhost/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<div id="app">${markup}</div><script type="module" src="/client.mjs"></script>`,
    })
    if (path === '/client.mjs') return route.fulfill({
      contentType: 'text/javascript', body: outputFiles[0].text,
    })
    if (path !== '/program.wasm') return route.abort()
    if (++requests === 1) {
      first.resolve(route)
      return
    }
    await route.fulfill({ contentType: 'application/wasm', body: readFileSync(join(dir, 'kit/program.wasm')) })
  })
  await page.goto('http://localhost/')
  const pending = await first.promise
  const slider = page.getByRole('slider')
  assert.ok(await slider.isDisabled())
  await page.getByText('Loading seating…').waitFor()
  await page.evaluate(() => window.hide())
  await slider.waitFor({ state: 'detached' })
  await pending.fulfill({ status: 404 })
  await page.evaluate(() => window.plan())
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByText('Lunch: One row').waitFor()
  assert.ok(await slider.isEnabled())
  await slider.press('ArrowRight')
  await page.getByText('Lunch: Two rows').waitFor()
  await page.evaluate(() => window.show(256))
  await page.getByRole('alert').waitFor()
  await page.evaluate(() => window.show(2))
  await page.getByText('<img src=x>: One row').waitFor()
  assert.equal(await page.locator('img').count(), 0)
  for (const mode of ['resolved', 'rejected', 'iframe', 'thenable']) {
    await page.evaluate(mode => window.check(mode), mode)
    await page.getByText(mode + ': calculate must return a synchronous result').waitFor()
    await page.evaluate(() => window.check('sync'))
    await page.getByText('ready', { exact: true }).waitFor()
  }
  assert.equal(await page.evaluate(() => !!(window.called || window.unhandled)), false)
  assert.equal(requests, 2)
  assert.deepEqual(errors, [])
})
