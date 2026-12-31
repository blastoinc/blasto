import { execFile } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual, promisify } from 'node:util'
import { run, start } from './server.mjs'

const execute = promisify(execFile)

function inputs(folder) {
  const files = new Map()
  for (const file of readdirSync(folder, { withFileTypes: true })) {
    if (file.isFile() && file.name.endsWith('.blasto')) {
      files.set(file.name, readFileSync(join(folder, file.name)))
    }
  }
  for (const file of ['app.tsx', 'tsconfig.json']) files.set(file, readFileSync(file))
  return files
}

// Both the client and the native API read these same local sources.
async function prepare(files, publish) {
  const dir = mkdtempSync('.quote-preview-')
  try {
    for (const [name, contents] of files) writeFileSync(join(dir, name), contents)
    const source = join(dir, 'menu.blasto')
    const entry = join(dir, 'app.tsx')
    const client = await execute(process.execPath, [
      '../../tools/http-client/generate.mjs', source, 'v2',
    ])
    writeFileSync(join(dir, 'menu.ts'), client.stdout)
    const tsc = fileURLToPath(import.meta.resolve('typescript/bin/tsc'))
    try {
      await execute(process.execPath, [tsc, '--project', dir, '--noEmit'])
    } catch (error) {
      // TypeScript writes its diagnostics to stdout.
      if (error.stdout) throw new Error(error.stdout.trim())
      throw error
    }
    return await publish({ entry, source })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export async function preview(folder = '../../tools/http-client', {
  watch = false, report = console.error,
} = {}) {
  let last = inputs(folder)
  const app = await prepare(last, files => start({ ...files, watch }))
  if (!watch) return app

  // One rebuild at a time. Compare contents again after a slow build so a
  // second save, a rename or a deletion cannot disappear between polls.
  let timer, pending, closing = false
  async function check() {
    try {
      const next = inputs(folder)
      if (isDeepStrictEqual(next, last)) return
      last = next
      report('Rebuilding the lunch quote.')
      await prepare(next, app.replace)
      report('Updated the lunch quote.')
    } catch (error) {
      report('Keeping the previous lunch quote. ' + error.message)
    }
  }
  function schedule() {
    if (!closing) timer = setTimeout(() => { pending = check().then(schedule) }, 500)
  }
  schedule()
  const close = app.close
  app.close = async () => {
    closing = true
    clearTimeout(timer)
    await pending
    await close()
  }
  return app
}

if (import.meta.main) await run(preview(undefined, { watch: process.argv.includes('--watch') }))
