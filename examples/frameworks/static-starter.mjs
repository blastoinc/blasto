import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, firefox, webkit } from 'playwright'

const engines = { chromium, firefox, webkit }
const selected = process.argv.length === 2 ? ['chromium'] : process.argv.slice(2)

export async function prepareStatic(t, { template, output, component, call }) {
  const parent = await mkdtemp(join(tmpdir(), 'Blasto apps '))
  t.after(() => rm(parent, { recursive: true, force: true }))
  const root = join(parent, template + ' hall')
  const compiler = process.env.BLASTO ? resolve(process.env.BLASTO) : 'blasto'
  execFileSync(compiler, ['create', root, '--template', template])
  const options = { cwd: root, encoding: 'utf8', env: { ...process.env, BLASTO: compiler }, stdio: 'pipe' }
  execFileSync('npm', ['ci', '--ignore-scripts', '--no-fund', '--no-audit'], options)
  const build = () => execFileSync('npm', ['run', 'build'], options)
  build()
  const assets = join(root, output)
  const files = (await readdir(assets, { recursive: true })).filter(name => name.endsWith('.wasm'))
  assert.equal(files.length, 1)
  const wasm = new WebAssembly.Module(await readFile(join(assets, files[0])))
  assert.equal(WebAssembly.Module.customSections(wasm, 'blasto.browser.v1').length, 1)
  assert.match(await readFile(join(root, 'src/main.d.blasto.ts'), 'utf8'), /seating/)

  const script = join(root, component)
  const app = await readFile(script, 'utf8')
  await writeFile(script, app.replace(call, 'seating("five")'))
  assert.throws(build, error => {
    assert.match(error.stdout + error.stderr, /not assignable to parameter of type 'number'/)
    return true
  })
  await writeFile(script, app)
  build()

  const require = createRequire(join(root, 'package.json'))
  const load = name => import(pathToFileURL(require.resolve(name)))
  const browsers = []
  for (const name of selected) {
    assert.ok(Object.hasOwn(engines, name), 'Choose chromium, firefox or webkit')
    const browser = await engines[name].launch({
      executablePath: process.env[name.toUpperCase() + '_PATH'],
      ...(name === 'chromium' && { chromiumSandbox: true }),
    })
    t.after(() => browser.close())
    t.diagnostic(name + ' ' + browser.version())
    browsers.push(browser)
  }

  return { root, browsers, load }
}

// All browsers see the same edits.
export async function checkEdits({ root, browsers }, url) {
  const rule = join(root, 'src/main.blasto')
  const source = await readFile(rule, 'utf8')
  try {
    const sessions = []
    for (const browser of browsers) {
      const page = await browser.newPage()
      await page.goto(url)
      await page.getByText('One row', { exact: true }).waitFor()
      const start = await page.evaluate(() => performance.timeOrigin)
      sessions.push({ page, start, slider: page.getByRole('slider'), warning: page.getByRole('alert') })
    }
    await writeFile(rule, source.replace('people <= 4', 'people <= '))
    for (const { page, slider, warning } of sessions) {
      await warning.waitFor()
      await slider.press('ArrowRight')
      await page.getByText('Two rows', { exact: true }).waitFor()
    }
    await writeFile(rule, source.replace('people <= 4', 'people <= 5')
      .replace('seating(5) === "Two rows"', 'seating(5) === "One row"'))
    for (const { page, start, slider, warning } of sessions) {
      await warning.waitFor({ state: 'hidden' })
      await page.getByText('One row', { exact: true }).waitFor()
      assert.equal(await slider.inputValue(), '5')
      assert.equal(await page.evaluate(() => performance.timeOrigin), start)
      // Skip Vite's JavaScript wrapper, which has a ?url query.
      const wasm = target => target.pathname.endsWith('.wasm') && !target.searchParams.has('url')
      await page.route(wasm, route => route.fulfill({ status: 404 }), { times: 1 })
    }

    // A valid edit still needs a working download. Keep the five-person
    // rule and slider until the browser can load its replacement.
    await writeFile(rule, source)
    for (const { page, slider, warning } of sessions) {
      await warning.waitFor()
      assert.match(await warning.innerText(), /Could not update seating/)
      assert.equal(await slider.inputValue(), '5')
      await slider.press('ArrowRight')
      await page.getByText('Two rows', { exact: true }).waitFor()
      await slider.press('ArrowLeft')
      await page.getByText('One row', { exact: true }).waitFor()
    }
    await writeFile(rule, source + '\n')
    for (const { page, start, slider, warning } of sessions) {
      await warning.waitFor({ state: 'hidden' })
      await page.getByText('Two rows', { exact: true }).waitFor()
      assert.equal(await slider.inputValue(), '5')
      assert.equal(await page.evaluate(() => performance.timeOrigin), start)
      await page.close()
    }
  } finally {
    await writeFile(rule, source)
  }
}

export async function checkPreview({ browsers }, url) {
  for (const browser of browsers) {
    const page = await browser.newPage()
    await page.goto(url)
    await page.getByText('One row', { exact: true }).waitFor()
    await page.getByRole('slider').press('ArrowRight')
    await page.getByText('Two rows', { exact: true }).waitFor()
    await page.route('**/*.wasm', route => route.abort())
    await page.reload()
    await page.getByText(/Could not load seating/).waitFor()
    assert.equal(await page.getByRole('slider').isDisabled(), true)
    await page.unroute('**/*.wasm')

    // Hold the response until the app itself stops waiting.
    let stalled
    await page.route('**/*.wasm', route => { stalled = route })
    await page.reload()
    await page.getByText(/Could not load seating. Reload to try again/).waitFor()
    assert.ok(stalled)
    assert.equal(await page.getByRole('slider').isDisabled(), true)
    await stalled.abort()
    await page.unroute('**/*.wasm')
    await page.reload()
    await page.getByText('One row', { exact: true }).waitFor()
    assert.ok(await page.getByRole('slider').isEnabled())
    await page.close()
  }
}
