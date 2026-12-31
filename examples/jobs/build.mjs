import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'

const work = mkdtempSync('.build-')
try {
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', 'bakery.blasto', '--release', '--emit=worker-module', '-o', work + '/worker',
  ], { stdio: 'inherit' })
  cpSync(work + '/worker', 'worker', { recursive: true })
} finally {
  rmSync(work, { recursive: true, force: true })
}
