import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'

const work = mkdtempSync('.build-')
try {
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', 'shop.blasto', '--release', '--emit=browser', '--function', 'catalog', '--function', 'quote', '--function', 'validReceipt', '-o', work + '/kit',
  ], { stdio: 'inherit' })
  cpSync(work + '/kit', 'kit', { recursive: true })
} finally {
  rmSync(work, { recursive: true, force: true })
}
