import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import test from 'node:test'
import { inBrowsers } from './browsers.mjs'
import { build, createServer } from 'vite'

function copyPlanner(t) {
  const root = mkdtempSync(join(import.meta.dirname, '.test-vite-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  cpSync('planner', root, {
    recursive: true,
    filter: path => !['dist', 'node_modules'].includes(basename(path)) && !path.endsWith('.d.blasto.ts'),
  })
  return root
}

test('refresh ticket prices on save without replacing the form', { timeout: 300000 }, async t => {
  await inBrowsers(t, async page => {
    const root = copyPlanner(t)
    const entry = join(root, 'src/tickets.blasto')
    const source = readFileSync(entry, 'utf8')
    const helper = join(root, 'src/price.blasto')
    const setPrice = value => writeFileSync(helper,
      `export function price(): u32 { return ${value}; }\n`)
    setPrice(6)
    const server = await createServer({
      root, logLevel: 'silent', cacheDir: join(root, 'node_modules/.vite'),
      server: { host: '127.0.0.1', port: 0 },
    })
    try {
      await server.listen()
      page.setDefaultTimeout(60000)
      await page.goto(server.resolvedUrls.local[0])
      await page.getByText('Lunch: $12').waitFor()
      const group = page.getByRole('textbox')
      const count = page.getByRole('spinbutton')
      await group.fill('Tea')
      await count.fill('5')
      await page.getByText('Tea: $20').waitFor()
      await page.evaluate(() => { window.originalForm = document.querySelector('main') })

      async function expectPrice(one) {
        await page.getByText(`Tea: $${one * 5}`, { exact: true }).waitFor()
        await page.getByText(`One ticket costs $${one}.`, { exact: true }).waitFor()
        assert.equal(await group.inputValue(), 'Tea')
        assert.equal(await count.inputValue(), '5')
        assert.equal(await page.evaluate(() => window.originalForm === document.querySelector('main')), true)
      }

      writeFileSync(entry, source.replace('* 4', '* 5').replace('=== 12', '=== 15'))
      await expectPrice(5)
      assert.equal(await count.evaluate(input => input === document.activeElement), true)

      writeFileSync(entry, `import { price } from "./price.blasto";
export function total(count: u8): u32 { return u32(count) * price(); }
function main(): void { console.log(total(3)); }
`)
      await expectPrice(6)
      setPrice('missing')
      await page.locator('vite-error-overlay').waitFor({ state: 'attached' })
      assert.equal(await page.locator('output').textContent(), 'Tea: $30')
      setPrice(7)
      await expectPrice(7)
      await count.fill('256')
      await page.getByRole('alert').waitFor()
      await count.fill('3')
      await page.getByText('Tea: $21').waitFor()
    } finally {
      await server.close()
    }
  })
})

test('opt into live error events with the React preset', { timeout: 180000 }, async t => {
  await inBrowsers(t, async page => {
    const root = copyPlanner(t)
    const config = join(root, 'vite.config.mjs')
    writeFileSync(config, readFileSync(config, 'utf8').replace('stripSymbols: true', "hotErrors: 'event'"))
    const entry = join(root, 'src/tickets.blasto')
    const source = readFileSync(entry, 'utf8')
    const server = await createServer({
      root, logLevel: 'silent', cacheDir: join(root, 'node_modules/.vite'),
      server: { host: '127.0.0.1', port: 0 },
    })
    try {
      await server.listen()
      await page.goto(server.resolvedUrls.local[0])
      await page.getByText('Lunch: $12').waitFor()
      await page.evaluate(() => {
        window.notices = []
        for (const name of ['blasto:error', 'blasto:recovered']) {
          window.addEventListener(name, event => window.notices.push([name, event.detail]))
        }
      })
      writeFileSync(entry, source.replace('* 4', '* missing'))
      await page.waitForFunction(() => window.notices.length === 1)
      assert.equal(await page.locator('vite-error-overlay').count(), 0)
      await page.getByRole('spinbutton').fill('5')
      await page.getByText('Lunch: $20').waitFor()
      writeFileSync(entry, source.replace('* 4', '* 5').replace('=== 12', '=== 15'))
      await page.getByText('Lunch: $25').waitFor()
      assert.deepEqual(await page.evaluate(() => window.notices), [
        ['blasto:error', 'src/tickets.blasto'],
        ['blasto:recovered', 'src/tickets.blasto'],
      ])
    } finally {
      await server.close()
    }
  })
})

test('build and render JSX and TSX against fresh Blasto declarations', { timeout: 240000 }, async t => {
  const root = copyPlanner(t)
  const bundle = options => build({ root, base: '/tickets/', logLevel: 'silent', ...options })
  await assert.rejects(bundle({ build: { ssr: 'src/Price.tsx' } }), /client build only/)
  const read = file => readFileSync(join(root, file), 'utf8')
  await bundle()
  assert.match(read('src/tickets.d.blasto.ts'), /"total": \(arg0: number\) => number/)
  execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit', '-p', root], {
    stdio: 'inherit',
  })

  const html = read('dist/index.html')
  const assets = new Map(readdirSync(join(root, 'dist/assets')).map(file => [
    '/tickets/assets/' + file, readFileSync(join(root, 'dist/assets', file)),
  ]))
  const wasm = [...assets].filter(([path]) => path.endsWith('.wasm'))
  assert.equal(wasm.length, 1)
  const module = new WebAssembly.Module(wasm[0][1])
  for (const name of ['name', 'producers']) {
    assert.equal(WebAssembly.Module.customSections(module, name).length, 0)
  }
  assert.equal(WebAssembly.Module.customSections(module, 'blasto.browser.v1').length, 1)
  await inBrowsers(t, page => checkTickets(page, html, assets))

  // Catch both errors even when tsconfig skips JSX and disables checking.
  const project = JSON.parse(read('tsconfig.json'))
  project.include = ['src/Price.tsx']
  project.compilerOptions.noCheck = true
  writeFileSync(join(root, 'tsconfig.json'), JSON.stringify(project))
  writeFileSync(join(root, 'src/Planner.jsx'), read('src/Planner.jsx').replace('count={count}', 'count="3"'))
  writeFileSync(join(root, 'src/tickets.blasto'), `
    export function total(count: string): string { return count; }
    function main(): void {}
  `)
  await assert.rejects(bundle(), error => {
    assert.match(error.message, /Planner\.jsx.*TS2322/)
    assert.match(error.message, /Price\.tsx.*TS2345/)
    return true
  })
  assert.match(read('src/tickets.d.blasto.ts'), /"total": \(arg0: string\) => string/)
  assert.equal(read('dist/index.html'), html)
})

async function checkTickets(page, html, assets) {
  const first = Promise.withResolvers()
  let requests = 0
  await page.route('**/*', route => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/tickets/') return route.fulfill({
      contentType: 'text/html; charset=utf-8', body: html,
    })
    if (!assets.has(pathname)) return route.abort()
    const wasm = pathname.endsWith('.wasm')
    if (wasm && ++requests === 1) {
      first.resolve(route)
      return
    }
    return route.fulfill({
      contentType: wasm ? 'application/wasm' : 'text/javascript', body: assets.get(pathname),
    })
  })
  await page.goto('http://localhost/tickets/')
  await page.getByText('Loading prices…').waitFor()
  await (await first.promise).fulfill({ status: 404 })
  await page.getByRole('button', { name: 'Reload prices' }).click()
  await page.getByText('Lunch: $12').waitFor()
  const tickets = page.getByRole('spinbutton')
  await tickets.fill('5')
  await page.getByText('Lunch: $20').waitFor()
  await tickets.fill('256')
  await page.getByRole('alert').waitFor()
  await tickets.fill('2')
  await page.getByRole('textbox').fill('<img src=x>')
  await page.getByText('<img src=x>: $8').waitFor()
  assert.equal(await page.locator('img').count(), 0)
  assert.equal(requests, 2)
}
