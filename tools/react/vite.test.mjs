import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import { build } from 'vite'

test('build and render JSX and TSX against fresh Blasto declarations', { timeout: 240000 }, async t => {
  const root = mkdtempSync(join(process.cwd(), '.test-vite-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  cpSync('planner', root, {
    recursive: true,
    filter: path => !['dist', 'node_modules'].includes(basename(path)) && !path.endsWith('.d.blasto.ts'),
  })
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
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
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
  assert.deepEqual(errors, [])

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
