import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, renameSync, rmSync, watchFile, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Only run this example with trusted source. Test and run the same copy
// even if the next save arrives while the compiler is working.
const blasto = process.env.BLASTO || 'blasto'
function build() {
  const source = readFileSync('menu.blasto')
  const work = mkdtempSync('.build-menu-')
  try {
    const input = join(work, 'menu.blasto')
    writeFileSync(input, source)
    execFileSync(blasto, ['test', input], { stdio: 'inherit' })
    const data = execFileSync(blasto, ['run', input], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
    })
    const output = join(work, 'menu.json')
    writeFileSync(output, JSON.stringify(JSON.parse(data), null, 2) + '\n')
    if (!readFileSync('menu.blasto').equals(source)) {
      throw new Error('menu.blasto changed during the build. Run the build again.')
    }
    // Metro should see one complete menu or keep the previous one.
    renameSync(output, 'menu.json')
    console.log('Updated menu.json')
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv.includes('--watch')) {
  function refresh() {
    try {
      build()
    } catch (error) {
      console.error('Menu update failed. Save menu.blasto to try again.', error.message)
    }
  }
  watchFile('menu.blasto', { interval: 250 }, refresh)
  refresh()
} else {
  build()
}
