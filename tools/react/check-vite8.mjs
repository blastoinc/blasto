import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'

// Use a separate consumer so npm checks both local packages against Vite 8
// without changing the Vite 7 installation used by the regular tests.
const app = mkdtempSync(join(tmpdir(), 'blasto vite8 '))
try {
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  const dependencies = { vite: '8.4.6' }
  for (const name of ['react', 'react-dom', '@types/react', 'typescript', 'playwright']) {
    dependencies[name] = packages['node_modules/' + name].version
  }
  writeFileSync(join(app, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies }))
  const run = (...args) => execFileSync(process.execPath, args, { cwd: app, stdio: 'inherit' })
  run(process.env.npm_execpath, 'install', '--install-links', '--strict-peer-deps',
    '--ignore-scripts', '--no-audit', '--no-fund', resolve('../vite-plugin'), resolve('.'))

  for (const file of ['browsers.mjs', 'vite.test.mjs']) copyFileSync(file, join(app, file))
  cpSync('planner', join(app, 'planner'), {
    recursive: true,
    filter: path => !['dist', 'node_modules'].includes(basename(path)) && !path.endsWith('.d.blasto.ts'),
  })
  // Node's test discovery skips node_modules, even with explicit paths.
  const plugin = 'plugin'
  cpSync(join(app, 'node_modules/@blasto/vite-plugin'), join(app, plugin), { recursive: true })
  run('--test', '--test-concurrency=1', ...['test.mjs', 'types.test.mjs', 'standalone.mjs', 'hmr.test.mjs']
    .map(file => join(plugin, file)), 'vite.test.mjs')
} finally {
  rmSync(app, { recursive: true, force: true })
}
