import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'

const work = mkdtempSync('.build-')
try {
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', 'room.blasto', '--release', '--emit=browser', '--function', 'review',
    '--npm-package', '@studio/notes', '-o', work + '/kit',
  ], { stdio: 'inherit' })
  cpSync(work + '/kit', 'kit', { recursive: true })
} finally {
  rmSync(work, { recursive: true, force: true })
}
