import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

// Both the installed adapter and React DOM must use the app's React.
const require = createRequire(import.meta.url)
const react = require('react')
const { dependencies } = require('./package.json')
for (const name of ['react', 'react-dom', '@types/react']) {
  assert.equal(require(name + '/package.json').version, dependencies[name])
}
for (const name of ['@blasto/react', 'react-dom']) {
  assert.equal(createRequire(require.resolve(name))('react'), react)
}

// Keep the usual working directory for the compiler, examples and build
// tools. Resolve imports in the test files and generated apps from here.
const dir = mkdtempSync(join(import.meta.dirname, '.test-'))
try {
  const tests = ['test.mjs', 'vite.test.mjs']
  for (const file of [...tests, 'browsers.mjs']) copyFileSync(file, join(dir, file))
  execFileSync(process.execPath, [
    '--test', '--test-concurrency=1', ...tests.map(file => join(dir, file)),
  ], { stdio: 'inherit' })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
