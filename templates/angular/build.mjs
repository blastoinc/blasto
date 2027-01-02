import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { writeDeclaration } from './declarations.mjs'

// Compile in a fresh directory so a broken rule leaves the previous kit intact.
const work = mkdtempSync('.build-')
try {
  const entry = join(realpathSync('.'), 'src/main.blasto')
  const kit = work + '/kit'
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', entry, '--emit=browser', '--function', 'seating', '--release', '-o', kit,
  ], { stdio: 'inherit' })
  await writeDeclaration(entry, ['seating'], kit)
  cpSync(kit, '.angular/blasto', { recursive: true })
} finally {
  rmSync(work, { recursive: true, force: true })
}
