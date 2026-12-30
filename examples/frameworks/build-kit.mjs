import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'

// Blasto writes to a new directory. Keep the previous build if compilation fails.
const scratch = mkdtempSync('.build-')
try {
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', '../browser/client/rows.blasto', '--emit=browser',
    '--function', 'seating', '--release', '-o', scratch + '/kit',
  ], { stdio: 'inherit' })
  cpSync(scratch + '/kit', 'kit', { recursive: true })
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
