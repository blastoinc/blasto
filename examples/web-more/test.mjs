import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const outputs = {
  angular: 'dist/browser',
  astro: 'dist',
  solid: 'dist',
  nuxt: '.output/public',
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  for (const [app, outDir] of Object.entries(outputs)) {
    const server = await preview({
      root: app, configFile: false, publicDir: false,
      build: { outDir }, preview: { host: '127.0.0.1', port: 0 },
    })
    try {
      const page = await browser.newPage()
      const errors = []
      const modules = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('response', response => {
        if (new URL(response.url()).pathname.endsWith('.wasm')) modules.push(response.status())
      })

      await page.goto('http://127.0.0.1:' + server.httpServer.address().port)
      const slider = page.getByRole('slider', { name: /Guests/ })
      const output = page.locator('output')
      await output.filter({ hasNotText: 'Loading…' }).waitFor()
      assert.equal(await output.innerText(), 'One row', app)
      assert.equal(await slider.inputValue(), '4', app)
      for (const [key, guests, rows] of [
        ['ArrowRight', '5', 'Two rows'],
        ['End', '8', 'Two rows'],
        ['Home', '1', 'One row'],
      ]) {
        await slider.press(key)
        await page.getByText('Guests: ' + guests, { exact: true }).waitFor()
        assert.equal(await slider.inputValue(), guests, app)
        assert.equal(await output.innerText(), rows, app)
      }
      assert.deepEqual(modules, [200], app)

      await page.route(url => url.pathname.endsWith('.wasm'), route => route.abort())
      await page.reload()
      await output.filter({ hasText: 'Could not load seating.' }).waitFor()
      assert.ok(await slider.isDisabled(), app)
      assert.deepEqual(errors, [], app)
      await page.close()
      console.log(app + ' passed seating and missing Wasm tests')
    } finally {
      await server.close()
    }
  }
} finally {
  await browser.close()
}
