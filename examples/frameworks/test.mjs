// Serve only the production output, never the source kit. A missing Wasm asset must fail.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { preview } from 'vite'

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
let scratch
try {
  scratch = await mkdtemp(join(tmpdir(), 'blasto starter '))
  const starter = join(scratch, 'seating')
  const nextOnly = process.argv[2] === '--next-only'
  if (!nextOnly) {
    const compile = args => execFileSync(process.env.BLASTO || 'blasto', args, { stdio: 'inherit' })
    compile(['create', starter, '--template', 'browser'])
    compile(['build', join(starter, 'src/main.blasto'), '--emit=browser', '--function', 'seating',
      '--release', '-o', join(starter, 'public/kit')])
  }
  for (const app of nextOnly ? ['next'] : ['react', 'vue', 'svelte', 'next', starter]) {
    const server = await preview({
      configFile: false,
      publicDir: false,
      root: app,
      build: { outDir: app === starter ? 'public' : app === 'next' ? 'out' : 'dist' },
      preview: { host: '127.0.0.1', port: 0 },
    })
    try {
      const page = await browser.newPage()
      page.setDefaultTimeout(30000)
      const errors = []
      const modules = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('response', response => {
        if (response.url().endsWith('.wasm')) modules.push(response.status())
      })
      const url = 'http://127.0.0.1:' + server.httpServer.address().port
      await page.goto(url)
      const slider = page.getByRole('slider', { name: /Guests/ })
      const result = page.locator('output')
      await result.filter({ hasNotText: 'Loading…' }).waitFor()
      assert.equal(await result.innerText(), 'One row', app)
      assert.equal(await slider.inputValue(), '4')
      for (const [key, count, rows] of [
        ['ArrowRight', '5', 'Two rows'],
        ['End', '8', 'Two rows'],
        ['Home', '1', 'One row'],
      ]) {
        await slider.press(key)
        assert.equal(await slider.inputValue(), count)
        assert.equal(await result.innerText(), rows)
      }
      assert.deepEqual(modules, [200], app)
      await page.route('**/*.wasm', route => route.abort())
      await page.reload()
      await result.filter({ hasText: 'Could not load seating.' }).waitFor()
      assert.ok(await slider.isDisabled())
      assert.deepEqual(errors, [], app)
      await page.close()
      console.log(app + ' passed seating and missing Wasm tests')
    } finally {
      await server.close()
    }
  }
} finally {
  await browser.close()
  if (scratch) await rm(scratch, { recursive: true, force: true })
}
