import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'

// Compile in a fresh folder so a failed build leaves the last kit alone.
const work = mkdtempSync('.build-')
try {
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', 'src/main.blasto', '--emit=browser', '--function', 'seating',
    '--release', '--npm-package', '@tour/seating', '-o', work + '/kit',
  ], { stdio: 'inherit' })
  cpSync(work + '/kit', 'node_modules/@tour/seating', { recursive: true })
} finally {
  rmSync(work, { recursive: true, force: true })
}
