import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'
import { inBrowsers } from './browsers.mjs'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createBlasto } from '@blasto/react'

test('server rendering uses the fallback without starting the loader', async () => {
  let calls = 0
  const { component, refresh } = createBlasto({ load() { calls++ } })
  refresh()
  const Status = component({ fallback: state => createElement('span', null, state.status) })
  assert.equal(renderToString(createElement(Status)), '<span>loading</span>')
  await Promise.resolve()
  assert.equal(calls, 0)
})

test('preload shares one attempt and leaves a failed load for explicit retry', async () => {
  for (const fail of [false, true]) {
    let calls = 0
    const { preload, component, refresh } = createBlasto({
      load() {
        calls++
        if (fail) throw new Error('missing file')
        return Promise.resolve({})
      },
    })
    const Status = component({ fallback: state => createElement('span', null, state.status) })
    preload()
    refresh()
    preload()
    await new Promise(resolve => setImmediate(resolve))
    refresh()
    preload()
    await Promise.resolve()
    assert.equal(calls, 1)
    assert.equal(renderToString(createElement(Status)), '<span>loading</span>')
  }
})

test('typecheck, hydrate and update the seating example', { timeout: 180000 }, async t => {
  const dir = mkdtempSync(join(import.meta.dirname, '.test-'))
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
      window.hydrationErrors = []
      const hydrate = selector => hydrateRoot(document.querySelector(selector), <StrictMode><Planner /></StrictMode>, {
        onRecoverableError: error => window.hydrationErrors.push(error.message),
      })
      const root = hydrate('#app')
      window.hydrateSecond = () => { hydrate('#second') }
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
  const preview = await build({
    bundle: true, write: false, format: 'esm', jsx: 'automatic',
    stdin: { resolveDir: dir, loader: 'jsx', contents: `
      import { StrictMode } from 'react'
      import { createRoot } from 'react-dom/client'
      import { PlannerToggle } from './example.js'
      createRoot(document.querySelector('#app')).render(<StrictMode><PlannerToggle /></StrictMode>)
    ` },
  })
  await inBrowsers(t, async page => {
    await checkPreload(page, dir, preview.outputFiles[0].text)
    await checkHydration(page, dir, markup, outputFiles)
  })
})

async function checkPreload(page, dir, client) {
  const wasm = { contentType: 'application/wasm', body: readFileSync(join(dir, 'kit/program.wasm')) }
  for (const action of ['focus', 'hover', 'timeout']) {
    let requests = 0
    const first = Promise.withResolvers()
    await page.route('http://localhost/preview/**', route => {
      const path = new URL(route.request().url()).pathname
      if (path === '/preview/') return route.fulfill({
        contentType: 'text/html',
        body: '<div id="app"></div><script type="module" src="client.mjs"></script>',
      })
      if (path === '/preview/client.mjs') return route.fulfill({ contentType: 'text/javascript', body: client })
      if (path !== '/preview/program.wasm') return route.abort()
      if (++requests === 1) {
        first.resolve(route)
        return
      }
      return route.fulfill(wasm)
    })
    await page.mouse.move(0, 0)
    await page.goto('http://localhost/preview/')
    const toggle = page.getByRole('button', { name: 'Plan seating' })
    await toggle.waitFor()
    assert.equal(requests, 0)
    if (action !== 'hover') await page.keyboard.press('Tab')
    else await toggle.hover()
    const pending = await first.promise
    assert.equal(await page.getByRole('slider').count(), 0)
    await toggle.click()
    await page.getByText('Loading seating…').waitFor()
    if (action === 'hover') {
      await pending.fulfill(wasm)
    } else {
      const retry = page.getByRole('button', { name: 'Try again' })
      if (action === 'timeout') {
        await retry.waitFor()
        await pending.abort()
        // Remounting must keep the failure until the guest retries.
        await toggle.click()
        await retry.waitFor({ state: 'detached' })
        await toggle.click()
        await retry.waitFor()
        assert.equal(requests, 1)
      } else {
        await pending.fulfill({ status: 404 })
      }
      await retry.press('Enter')
    }
    await page.getByText('Lunch: One row').waitFor()
    await toggle.click()
    await page.getByRole('slider').waitFor({ state: 'detached' })
    await toggle.click()
    await page.getByText('Lunch: One row').waitFor()
    assert.equal(requests, action === 'hover' ? 1 : 2)
    await page.unroute('http://localhost/preview/**')
  }
}

async function checkHydration(page, dir, markup, outputFiles) {
  const first = Promise.withResolvers()
  let requests = 0
  await page.route('http://localhost/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<div id="app">${markup}</div><div id="second">${markup}</div><script type="module" src="/client.mjs"></script>`,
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
  const app = page.locator('#app')
  const slider = app.getByRole('slider')
  assert.ok(await slider.isDisabled())
  await app.getByText('Loading seating…').waitFor()
  await page.evaluate(() => window.hide())
  await slider.waitFor({ state: 'detached' })
  await pending.fulfill({ status: 404 })
  await page.evaluate(() => window.plan())
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByText('Lunch: One row').waitFor()
  assert.ok(await slider.isEnabled())
  await slider.press('ArrowRight')
  await page.getByText('Lunch: Two rows').waitFor()
  // Hydrate a second copy of the server markup after the shared module is ready.
  const second = page.locator('#second')
  // Keep the actual input so a replacement cannot satisfy these checks.
  const original = await second.getByRole('slider').elementHandle()
  assert.ok(await original.isDisabled())
  await page.evaluate(() => window.hydrateSecond())
  await second.getByText('Lunch: One row').waitFor()
  assert.deepEqual(await page.evaluate(() => window.hydrationErrors), [])
  assert.ok(await original.evaluate(input => input.isConnected))
  assert.ok(await original.isEnabled())
  await original.press('ArrowRight')
  await second.getByText('Lunch: Two rows').waitFor()
  await original.press('ArrowRight')
  assert.equal(await slider.inputValue(), '5')
  assert.equal(await original.inputValue(), '6')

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
}
