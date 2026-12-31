// Compile only the reviewed local source, once at startup.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const binary = process.platform === 'win32' ? 'blasto.exe' : 'blasto'
export const cli = process.env.BLASTO || fileURLToPath(new URL('../../target/release/' + binary, import.meta.url))
export const source = fileURLToPath(new URL('usage.blasto', import.meta.url))

async function load() {
  const work = mkdtempSync(join(tmpdir(), 'blasto-usage-'))
  const kit = join(work, 'kit')
  try {
    execFileSync(cli, [
      'build', source, '--emit=browser', '--function', 'summarize', '--function', 'overage', '--function', 'retrySeconds',
      '--release', '-o', kit,
    ], { stdio: 'inherit' })
    const { Blasto } = await import(pathToFileURL(join(kit, 'blasto.mjs')))
    return await Blasto.load(await WebAssembly.compile(readFileSync(join(kit, 'program.wasm'))))
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

export const rules = await load()
