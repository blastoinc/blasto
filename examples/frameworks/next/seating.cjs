const { execFile } = require('node:child_process')
const { mkdtemp, readFile, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { dirname, join, resolve } = require('node:path')
const { promisify } = require('node:util')

const run = promisify(execFile)

module.exports = async function seating() {
  const { server, turbo } = this.getOptions()
  const kit = server
    ? resolve(__dirname, '../next-server/node_modules/@tour/seating')
    : dirname(this.resourcePath)
  const rule = resolve(__dirname, '../../browser/client/rows.blasto')
  // Blasto resolves local imports beside this entry or in child folders.
  // Register the small source folder before building so a broken or
  // missing helper can be fixed without touching the entry again.
  this.addContextDependency(dirname(rule))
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
      const command = turbo ? 'next-server:turbo' : server ? 'next-server' : 'next'
      throw new Error(`The seating signature changed. Restart npm run ${command} to rebuild the kit.`)
    }
    const bytes = await readFile(join(out, 'program.wasm'))
    if (!server) return bytes
    // Keep the bytes in the Node bundle. Only the client starter emits a public asset.
    return Buffer.from(`export default Buffer.from("${bytes.toString('base64')}", "base64")`)
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}
module.exports.raw = true
