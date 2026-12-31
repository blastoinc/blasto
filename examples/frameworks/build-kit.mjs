import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'

// Blasto writes to a new directory. Keep the previous build if compilation fails.
const server = process.argv.includes('--server')
const scratch = mkdtempSync('.build-')
try {
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', '../browser/client/rows.blasto', '--emit=browser',
    '--function', 'seating', '--release', '-o', scratch + '/kit',
    ...(server ? ['--npm-package', '@tour/seating'] : []),
  ], { stdio: 'inherit' })
  // Node resolves the private package locally. The client starter keeps
  // its separate browser-only build.
  const output = server ? 'next-server/node_modules/@tour/seating' : 'kit'
  cpSync(scratch + '/kit', output, { recursive: true })
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
