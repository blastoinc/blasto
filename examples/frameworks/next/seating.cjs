const { execFile } = require('node:child_process')
const { mkdtemp, readFile, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { dirname, join, resolve } = require('node:path')
const { promisify } = require('node:util')

const run = promisify(execFile)

module.exports = async function seating() {
  const kit = dirname(this.resourcePath)
  const rule = resolve(kit, '../../browser/client/rows.blasto')
  // Watch the fixed rule and leave the shared production kit untouched.
  this.addDependency(rule)
  this.addDependency(join(kit, 'blasto.mjs'))
  const work = await mkdtemp(join(tmpdir(), 'blasto-next-'))
  const out = join(work, 'kit')
  try {
    await run(process.env.BLASTO || 'blasto', [
      'build', rule, '--emit=browser', '--release', '--function', 'seating', '-o', out,
    ])
    const adapter = await readFile(join(out, 'blasto.mjs'))
    if (!adapter.equals(await readFile(join(kit, 'blasto.mjs')))) {
      throw new Error('The seating signature changed. Restart npm run next to rebuild the kit.')
    }
    return await readFile(join(out, 'program.wasm'))
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}
module.exports.raw = true
