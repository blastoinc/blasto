import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { capture, checkCoverage, compare, validate } from './kit.mjs'

async function run(file, option, ...extra) {
  if (!file?.endsWith('.blasto') || (option !== undefined && option !== '--update') || extra.length) {
    throw new Error('Usage: node run.mjs path/to/app.blasto [--update]')
  }
  const source = resolve(file)
  const base = source.slice(0, -'.blasto'.length)
  const suite = JSON.parse(readFileSync(base + '.cases.json', 'utf8'))
  validate(suite)
  const compile = (command, ...args) => execFileSync(process.env.BLASTO || 'blasto',
    [command, source, '--pkg-offline', ...args],
    { encoding: 'utf8', env: { ...process.env, CARGO_NET_OFFLINE: 'true', RUSTUP_AUTO_INSTALL: '0' } })

  // No fixtures are injected into the compiler's ordinary tests.
  checkCoverage(JSON.parse(compile('test', '--coverage', '--json')), suite.requireCoverage)
  const temp = mkdtempSync(join(tmpdir(), 'blasto-test-kit-'))
  try {
    const kit = join(temp, 'kit')
    const names = [...new Set(suite.cases.map(item => item.call))]
    compile('build', '--emit=browser', ...names.flatMap(name => ['--function', name]), '-o', kit)
    const { Blasto } = await import(pathToFileURL(join(kit, 'blasto.mjs')))
    const api = await Blasto.load(await WebAssembly.compile(readFileSync(join(kit, 'program.wasm'))))
    const results = suite.cases.map(item => capture(api, item))
    compare(base + '.snap.json', results, option === '--update')
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

run(...process.argv.slice(2)).catch(error => {
  console.error(error.cause?.message || error.message)
  if (error.stdout) console.error(error.stdout.trim())
  process.exitCode = 1
})
