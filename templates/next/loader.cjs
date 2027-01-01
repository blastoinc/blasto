const { execFile } = require('node:child_process')
const { mkdtemp, readFile, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { dirname, join, resolve } = require('node:path')
const { promisify } = require('node:util')

const run = promisify(execFile)

// Only the development server imports the rule. Watch local helpers too.
module.exports = async function seating() {
  const rule = resolve(__dirname, '../src/main.blasto')
  this.addContextDependency(dirname(rule))
  this.addDependency(rule)
  const binding = resolve(__dirname, '../node_modules/@tour/seating/blasto.mjs')
  this.addDependency(binding)
  const work = await mkdtemp(join(tmpdir(), 'blasto-next-'))
  const out = join(work, 'kit')
  try {
    await run(process.env.BLASTO || 'blasto', [
      'build', rule, '--emit=browser', '--release', '--function', 'seating', '-o', out,
    ])
    const adapter = await readFile(join(out, 'blasto.mjs'))
    const installed = await readFile(binding)
    if (!adapter.equals(installed)) {
      throw new Error('The seating signature changed. Restart npm run dev to rebuild the kit.')
    }
    const bytes = await readFile(join(out, 'program.wasm'))
    return Buffer.from(`export default Buffer.from("${bytes.toString('base64')}", "base64")`)
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}
module.exports.raw = true
