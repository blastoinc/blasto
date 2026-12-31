import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'

const work = mkdtempSync('.build-')
try {
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', 'order.blasto', '--release', '--emit=browser', '--persistent', '--function', 'quote', '-o', work + '/kit',
  ], { stdio: 'inherit' })
  cpSync(work + '/kit', 'app/kit', { recursive: true })
} finally {
  rmSync(work, { recursive: true, force: true })
}
