import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

// Hermes needs only the reviewed results. Compile the rules on the build host.
const blasto = process.env.BLASTO || 'blasto'
execFileSync(blasto, ['test', 'menu.blasto'], { stdio: 'inherit' })
const data = execFileSync(blasto, ['run', 'menu.blasto'], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
})
writeFileSync('menu.json', JSON.stringify(JSON.parse(data), null, 2) + '\n')
