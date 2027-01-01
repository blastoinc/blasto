import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

test('watch keeps the last working menu and recovers on the next save', async () => {
  const source = readFileSync('menu.blasto', 'utf8')
  const edited = source.replace('mainDollars: u8 = 82;', 'mainDollars: u8 = 83;')
  const work = mkdtempSync(join(tmpdir(), 'expo-menu-'))
  const input = join(work, 'menu.blasto')
  const output = () => readFileSync(join(work, 'menu.json'), 'utf8')
  const script = fileURLToPath(new URL('./build.mjs', import.meta.url))
  const env = { ...process.env }
  if (env.BLASTO?.includes('/') || env.BLASTO?.includes('\\')) env.BLASTO = resolve(env.BLASTO)
  writeFileSync(input, source)
  const watcher = spawn(process.execPath, [script, '--watch'], { cwd: work, env })
  const closed = once(watcher, 'close')
  let log = ''
  watcher.stdout.on('data', data => { log += data })
  watcher.stderr.on('data', data => { log += data })
  async function waitFor(message) {
    const deadline = Date.now() + 30000
    while (!log.includes(message)) {
      if (watcher.exitCode !== null || Date.now() > deadline) assert.fail(message + '\n' + log)
      await delay(50)
    }
    log = ''
  }
  try {
    await waitFor('Updated menu.json')
    const first = output()
    assert.equal(JSON.parse(first).days[1].subtotals[5], '$600')

    writeFileSync(input, edited.replace('dollars === 16', 'dollars === 17'))
    await waitFor('Menu update failed')
    assert.equal(output(), first)
    writeFileSync(input, edited.replace('JSON.stringify(preview)', '"not a menu"'))
    await waitFor('Menu update failed')
    assert.equal(output(), first)
    rmSync(input)
    await waitFor('Menu update failed')
    assert.equal(output(), first)

    writeFileSync(input + '.new', edited)
    renameSync(input + '.new', input)
    await waitFor('Updated menu.json')
    assert.equal(JSON.parse(output()).days[1].subtotals[5], '$606')
  } finally {
    watcher.kill()
    await closed
    rmSync(work, { recursive: true, force: true })
  }
})
