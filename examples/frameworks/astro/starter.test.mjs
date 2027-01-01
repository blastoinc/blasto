import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium, firefox, webkit } from 'playwright'

const engines = { chromium, firefox, webkit }
const selected = process.argv.length === 2 ? ['chromium'] : process.argv.slice(2)

test('build a static Astro site and recover from a broken rule in development', { timeout: 300000 }, async t => {
  const parent = await mkdtemp(join(tmpdir(), 'Blasto apps '))
  t.after(() => rm(parent, { recursive: true, force: true }))
  const root = join(parent, 'Astro hall')
  const compiler = process.env.BLASTO ? resolve(process.env.BLASTO) : 'blasto'
  execFileSync(compiler, ['create', root, '--template', 'astro'])
  const options = { cwd: root, encoding: 'utf8', env: { ...process.env, BLASTO: compiler }, stdio: 'pipe' }
  execFileSync('npm', ['ci', '--ignore-scripts', '--no-fund', '--no-audit'], options)
  const build = () => execFileSync('npm', ['run', 'build'], options)
  build()
  const assets = join(root, 'dist/_astro')
  const files = (await readdir(assets)).filter(name => name.endsWith('.wasm'))
  assert.equal(files.length, 1)
  const wasm = new WebAssembly.Module(await readFile(join(assets, files[0])))
  assert.equal(WebAssembly.Module.customSections(wasm, 'blasto.browser.v1').length, 1)
  assert.match(await readFile(join(root, 'src/main.d.blasto.ts'), 'utf8'), /seating/)

  const script = join(root, 'src/seating.ts')
  const app = await readFile(script, 'utf8')
  await writeFile(script, app.replace('seating(guests.valueAsNumber)', 'seating("five")'))
  assert.throws(build, error => {
    assert.match(error.stdout + error.stderr, /not assignable to parameter of type 'number'/)
    return true
  })
  await writeFile(script, app)
  build()

  const rule = join(root, 'src/main.blasto')
  const source = await readFile(rule, 'utf8')
  const astro = createRequire(join(root, 'package.json')).resolve('astro')
  const { dev, preview } = await import(pathToFileURL(astro))
  const config = { root, server: { host: '127.0.0.1', port: 0 } }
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

  // Start development before preview so the production server cannot
  // affect file watching. All browsers see the same two edits.
  const server = await dev(config)
  try {
    const sessions = []
    for (const browser of browsers) {
      const page = await browser.newPage()
      await page.goto('http://127.0.0.1:' + server.address.port)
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
      await page.close()
    }
  } finally {
    await server.stop()
    await writeFile(rule, source)
  }

  const site = await preview(config)
  try {
    for (const browser of browsers) {
      const page = await browser.newPage()
      await page.goto('http://127.0.0.1:' + site.port)
      await page.getByText('One row', { exact: true }).waitFor()
      await page.getByRole('slider').press('ArrowRight')
      await page.getByText('Two rows', { exact: true }).waitFor()
      await page.route('**/*.wasm', route => route.abort())
      await page.reload()
      await page.getByText(/Could not load seating/).waitFor()
      assert.equal(await page.getByRole('slider').isDisabled(), true)
      await page.unroute('**/*.wasm')
      await page.reload()
      await page.getByText('One row', { exact: true }).waitFor()
      await page.close()
    }
  } finally {
    await site.stop()
  }
})
