import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'

// Use a separate consumer so npm checks both local packages against Vite 8
// without changing the Vite 7 installation used by the regular tests.
const root = mkdtempSync(join(tmpdir(), 'blasto vite8 '))
try {
  // Keep the seating example at the same relative path as in the checkout.
  const app = join(root, 'tools/react')
  mkdirSync(app, { recursive: true })
  cpSync('../../examples/browser/client/rows.blasto', join(root, 'examples/browser/client/rows.blasto'))
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  const dependencies = { vite: '8.4.6' }
  for (const name of ['react', 'react-dom', '@types/react', 'typescript', 'playwright', 'esbuild']) {
    dependencies[name] = packages['node_modules/' + name].version
  }
  if (process.argv.includes('--typescript6')) dependencies.typescript = '6.0.3'
  writeFileSync(join(app, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies }))
  const run = (...args) => execFileSync(process.execPath, args, { cwd: app, stdio: 'inherit' })
  run(process.env.npm_execpath, 'install', '--install-links', '--strict-peer-deps',
    '--ignore-scripts', '--no-audit', '--no-fund', resolve('../vite-plugin'), resolve('.'))

  for (const file of ['browsers.mjs', 'test.mjs', 'example.tsx', 'typecheck.tsx', 'vite.test.mjs']) {
    copyFileSync(file, join(app, file))
  }
  cpSync('planner', join(app, 'planner'), {
    recursive: true,
    filter: path => !['dist', 'node_modules'].includes(basename(path)) && !path.endsWith('.d.blasto.ts'),
  })
  // Node's test discovery skips node_modules, even with explicit paths.
  const plugin = 'plugin'
  cpSync(join(app, 'node_modules/@blasto/vite-plugin'), join(app, plugin), { recursive: true })
  run('--test', '--test-concurrency=1', ...['test.mjs', 'types.test.mjs', 'standalone.mjs', 'hmr.test.mjs']
    .map(file => join(plugin, file)), 'test.mjs', 'vite.test.mjs')
} finally {
  rmSync(root, { recursive: true, force: true })
}
