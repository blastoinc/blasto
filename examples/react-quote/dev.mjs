import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { run, start } from './server.mjs'

// Keep the preview under this project so TypeScript and esbuild find the
// same installed React packages. Leave the checked-in client untouched.
export async function preview(folder = '../../tools/http-client') {
  const dir = mkdtempSync('.quote-preview-')
  try {
    // Both the client and the native API read these same local sources.
    for (const file of readdirSync(folder, { withFileTypes: true })) {
      if (file.isFile() && file.name.endsWith('.blasto')) {
        copyFileSync(join(folder, file.name), join(dir, file.name))
      }
    }
    const source = join(dir, 'menu.blasto')
    const entry = join(dir, 'app.tsx')
    copyFileSync('app.tsx', entry)
    copyFileSync('tsconfig.json', join(dir, 'tsconfig.json'))
    const client = execFileSync(process.execPath, [
      '../../tools/http-client/generate.mjs', source, 'v2',
    ])
    writeFileSync(join(dir, 'menu.ts'), client)
    const tsc = fileURLToPath(import.meta.resolve('typescript/bin/tsc'))
    try {
      execFileSync(process.execPath, [tsc, '--project', dir, '--noEmit'], { encoding: 'utf8' })
    } catch (error) {
      // TypeScript writes its diagnostics to stdout.
      if (error.stdout) throw new Error(error.stdout.trim())
      throw error
    }
    return await start({ entry, source })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (import.meta.main) await run(await preview())
