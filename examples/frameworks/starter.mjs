// Exercise an actual generated project outside the checkout. Only Playwright
// comes from this test directory. The app supplies Vite and its local plugin.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, firefox, webkit } from 'playwright'
import { checkEdits, checkPreview } from './static-starter.mjs'

const engines = { chromium, firefox, webkit }
const selected = process.argv.length === 2 ? ['chromium'] : process.argv.slice(2)
const compiler = process.env.BLASTO ? resolve(process.env.BLASTO) : 'blasto'

export async function checkStarter(t, framework, file) {
  const parent = await mkdtemp(join(tmpdir(), 'Blasto apps '))
  const root = join(parent, framework + ' planner')
  const component = join(root, 'src', file)
  const options = { cwd: root, encoding: 'utf8', env: { ...process.env, BLASTO: compiler } }
  try {
    execFileSync(compiler, ['create', root, '--template', framework])
    execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], options)
    const build = () => execFileSync('npm', ['run', 'build'], { ...options, stdio: 'pipe' })
    build()
    const declaration = await readFile(join(root, 'src/main.d.blasto.ts'), 'utf8')
    assert.match(declaration, /seating/)
    const app = await readFile(component, 'utf8')
    await writeFile(component, app.replace('kit.seating(guests)', 'kit.seating("five")'))
    assert.throws(build, error => {
      assert.match(String(error.stdout) + String(error.stderr), /not assignable to parameter of type 'number'/)
      return true
    })
    await writeFile(component, app)

    // Use the embedded plugin and its local helper without a Blasto checkout.
    const config = join(root, 'vite.config.mjs')
    const settings = await readFile(config, 'utf8')
    await writeFile(config, settings.replace('modules:', 'stripSymbols: true, modules:'))
    build()
    const assets = join(root, 'dist/assets')
    const files = await readdir(assets)
    for (const file of files.filter(name => name.endsWith('.js'))) {
      const js = await readFile(join(assets, file), 'utf8')
      assert.doesNotMatch(js, /blasto:error|blasto:recovered/)
    }
    const wasm = files.filter(file => file.endsWith('.wasm'))
    assert.equal(wasm.length, 1)
    const module = new WebAssembly.Module(await readFile(join(assets, wasm[0])))
    assert.equal(WebAssembly.Module.customSections(module, 'name').length, 0)
    assert.equal(WebAssembly.Module.customSections(module, 'producers').length, 0)
    assert.equal(WebAssembly.Module.customSections(module, 'blasto.browser.v1').length, 1)

    const { preview, createServer } = createRequire(join(root, 'package.json'))('vite')
    for (const name of selected) {
      assert.ok(Object.hasOwn(engines, name), 'Choose chromium, firefox or webkit')
      const browser = await engines[name].launch({
        executablePath: process.env[name.toUpperCase() + '_PATH'],
        ...(name === 'chromium' && { chromiumSandbox: true }),
      })
      try {
        t.diagnostic(name + ' ' + browser.version())
        const site = await preview({ root, preview: { port: 0 } })
        try {
          await checkPreview({ browsers: [browser] }, site.resolvedUrls.local[0])
        } finally {
          await site.close()
        }

        const server = await createServer({ root, server: { port: 0 } })
        try {
          await server.listen()
          await checkEdits({ root, browsers: [browser] }, server.resolvedUrls.local[0])
        } finally {
          await server.close()
        }
      } finally {
        await browser.close()
      }
    }
  } finally {
    await rm(parent, { recursive: true, force: true })
  }
}
