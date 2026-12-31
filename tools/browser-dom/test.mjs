import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'

test('bind browser calls to typed controls and a media query', { timeout: 180000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'blasto-dom-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const compiler = process.env.BLASTO || 'blasto'
  execFileSync(compiler, ['test', 'example/booking.blasto'], { stdio: 'inherit' })
  execFileSync(compiler, ['build', 'example/booking.blasto', '--emit=browser', '--release',
    '--function', 'booking', '-o', join(dir, 'kit')], { stdio: 'inherit' })
  for (const file of ['index.mjs', 'index.d.mts', 'typecheck.mts']) {
    copyFileSync(file, join(dir, file))
  }
  copyFileSync('example/main.mts', join(dir, 'main.mts'))
  execFileSync(process.execPath, [
    'node_modules/typescript/bin/tsc', '--strict', '--target', 'es2022', '--module', 'nodenext',
    join(dir, 'main.mts'), join(dir, 'typecheck.mts'),
  ], { stdio: 'inherit' })

  const files = new Map([['/', readFileSync('example/index.html')]])
  for (const file of ['index.mjs', 'main.mjs', 'kit/blasto.mjs', 'kit/program.wasm']) {
    files.set('/' + file, readFileSync(join(dir, file)))
  }
  const server = createServer(({ url }, response) => {
    if (!files.has(url)) return response.writeHead(404).end()
    const type = url === '/' ? 'text/html' : url.endsWith('.wasm') ? 'application/wasm' : 'text/javascript'
    response.writeHead(200, { 'Content-Type': type }).end(files.get(url))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const result = page.locator('#rows')
  async function expect(text) {
    await result.filter({ hasText: text }).waitFor()
    assert.equal(await result.textContent(), text)
  }

  await page.goto('http://127.0.0.1:' + server.address().port)
  await expect('Mia needs one row')
  await page.getByLabel('Include a guide').check()
  await expect('Mia needs two rows')
  const guests = page.getByLabel('Guests')
  for (const input of ['', '0', '8', '1.5']) {
    await guests.fill(input)
    await expect('Enter a name and 1 to 7 guests.')
  }
  // Even without the HTML maximum, the u8 argument still has a checked range.
  await guests.evaluate(input => input.removeAttribute('max'))
  await guests.fill('256')
  await expect('Enter a name and 1 to 7 guests.')
  await guests.fill('3')
  const markup = '<img src=x onerror=alert(1)>'
  await page.getByLabel('Organizer').fill(markup)
  await expect(markup + ' needs one row')
  assert.equal(await result.locator('*').count(), 0)
  await page.setViewportSize({ width: 400, height: 800 })
  await expect('1 row')
  await page.setViewportSize({ width: 800, height: 600 })
  await expect(markup + ' needs one row')

  const checks = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const select = document.createElement('select')
    select.id = 'city'
    select.add(new Option('York'))
    select.add(new Option('Rome'))
    const output = document.createElement('output')
    output.id = 'answer'
    document.body.append(select, output)
    const options = { output: 'answer', invalid: '<invalid>', inputs: [{ kind: 'select', id: 'city' }] }
    const results = []
    const requests = []
    const binding = bindOutput({
      ...options,
      calculate: city => new Promise((resolve, reject) => requests.push({ city, resolve, reject })),
    })
    results.push(output.value)
    select.value = 'Rome'
    select.dispatchEvent(new Event('change'))
    requests[1].resolve(requests[1].city)
    await Promise.resolve()
    requests[0].reject(new Error('late failure'))
    await Promise.resolve()
    results.push(output.value)
    binding.refresh()
    requests[2].reject(new Error('private details'))
    await Promise.resolve()
    results.push(output.value, output.childElementCount)
    binding.refresh()
    binding.dispose()
    binding.dispose()
    output.value = 'Closed'
    requests[3].resolve('late result')
    select.dispatchEvent(new Event('change'))
    binding.refresh()
    await Promise.resolve()
    results.push(output.value, requests.length)
    for (const bad of [
      { output: 'name' },
      { output: 'missing' },
      { inputs: [{ kind: 'checked', id: 'guests' }] },
      { inputs: [{ kind: 'number', id: 'missing' }] },
    ]) {
      try {
        bindOutput({ ...options, calculate: () => 'wrong', ...bad })
        results.push('accepted')
      } catch (error) {
        results.push(error.name)
      }
    }
    return results
  })
  assert.deepEqual(checks, [
    'Loading…', 'Rome', '<invalid>', 0, 'Closed', 4,
    'TypeError', 'TypeError', 'TypeError', 'TypeError',
  ])
  await page.route('**/*.wasm', route => route.abort())
  await page.reload()
  await expect('Could not load seating.')
  assert.deepEqual(errors, [])
})
