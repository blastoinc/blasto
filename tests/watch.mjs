// Run with node tests/watch.mjs target/release/blasto [--target wasm32-wasip1]
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const cli = resolve(process.argv[2])
const flags = process.argv.slice(3)
const wasi = flags.length > 0
if (wasi) assert.deepEqual(flags, ['--target', 'wasm32-wasip1'])
const runner = fileURLToPath(new URL('./wasi.mjs', import.meta.url))
const cwd = mkdtempSync(join(tmpdir(), 'blasto watch '))
const save = (name, text) => writeFileSync(join(cwd, name), text)
const helper = n => 'export function price(): u32 { return ' + n + '; }'
const run = file => {
  const command = wasi ? process.execPath : file
  const args = wasi ? ['--no-warnings', runner, file] : []
  return execFileSync(command, args, {cwd, encoding: 'utf8', timeout: 10000}).trim()
}
const lines = []
const errors = []
async function next(queue) {
  const until = Date.now() + 60000
  while (!queue.length && Date.now() < until) await sleep(25)
  assert(queue.length, JSON.stringify({lines, errors}))
  return queue.shift()
}
const child = spawn(cli, ['watch', 'main.blasto', ...flags], {cwd})
const done = once(child, 'exit')
createInterface({input: child.stdout}).on('line', line => lines.push(line))
createInterface({input: child.stderr}).on('line', line => { if (line.includes('.blasto:')) errors.push(line) })
try {
  assert.match(await next(lines), /^Watching /)
  assert.match(await next(errors), /main\.blasto/)
  save('main.blasto', 'import { price } from "./price.blasto";\nfunction main(): void { console.log(price()); }')
  assert.match(await next(errors), /price\.blasto/)
  save('price.blasto', helper(3))
  const first = await next(lines)
  assert.match(first, /^Built /)
  const binary = first.slice('Built '.length)
  assert.equal(binary.endsWith('.wasm'), wasi)
  assert.equal(run(binary), '3')
  assert(readdirSync(join(dirname(binary), 'cache')).length)
  save('price.blasto', helper(3))
  save('unrelated.blasto', 'broken')
  await sleep(800)
  assert.deepEqual(lines, [])
  save('price.blasto', helper(4))
  assert.equal(await next(lines), first)
  assert.equal(run(binary), '4')
  save('price.blasto', helper('"tea"'))
  assert.match(await next(errors), /price\.blasto/)
  save('price.blasto', helper(5))
  assert.equal(await next(lines), first)
  assert.equal(run(binary), '5')
  rmSync(join(cwd, 'price.blasto'))
  assert.match(await next(errors), /price\.blasto/)
  save('price.blasto', helper(5))
  assert.equal(await next(lines), first)
  // Only a native build can use the filesystem. WASI must recover when the import is removed.
  for (const flavor of ['Mint', 'Lemon']) {
    save('main.blasto', 'import { readText, writeText } from "blasto:fs";\n' +
      'function main(): void { writeText("menu.txt", "' + flavor + ' tea"); console.log(readText("menu.txt")); }')
    if (wasi) {
      assert.match(await next(errors), /blasto:fs.*does not support/)
      assert.deepEqual(lines, [])
      save('main.blasto', 'function main(): void { console.log("' + flavor + ' tea"); }')
    }
    const built = await next(lines)
    assert.match(built, /^Built /)
    assert(!existsSync(join(cwd, 'menu.txt')))
    assert.equal(run(built.slice(6)), flavor + ' tea')
    if (!wasi) rmSync(join(cwd, 'menu.txt'))
  }
  child.stdin.end('\n')
  assert.deepEqual(await done, [0, null])
  assert(!existsSync(dirname(binary)))
  if (wasi) {
    const stopped = spawnSync(cli, ['watch', ...flags, 'main.blasto'], {cwd, input: '', encoding: 'utf8', timeout: 30000})
    assert.equal(stopped.status, 0, stopped.stderr)
    const built = /^Built (.+\.wasm)$/m.exec(stopped.stdout)
    assert(built, stopped.stdout)
    assert(!existsSync(dirname(built[1])))
  }
  save('main.blasto', 'import { price } from "pkg:demo/shop@v1";\nfunction main(): void {}')
  const bad = spawnSync(cli, ['watch', 'main.blasto', ...flags], {cwd, input: '', encoding: 'utf8', timeout: 10000})
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /package imports/)
  assert(!existsSync(join(cwd, 'blasto.lock')))
  save('main.blasto', 'function main(): void { rust { println!("tea"); } }')
  const inline = spawnSync(cli, ['watch', 'main.blasto', ...flags], {cwd, input: '', encoding: 'utf8', timeout: 10000})
  assert.equal(inline.status, 1)
  assert.match(inline.stderr, /inline Rust/)
  for (const args of [['--target'], ['--target', 'x86_64-unknown-linux-gnu'], ['--target', 'wasm32-wasip1', '--target', 'wasm32-wasip1']]) {
    const invalid = spawnSync(cli, ['watch', 'main.blasto', ...args], {cwd, input: '', encoding: 'utf8', timeout: 10000})
    assert.notEqual(invalid.status, 0)
    assert.equal(invalid.stdout, '')
    assert.match(invalid.stderr, /usage: blasto watch/)
  }
  console.log(wasi ? 'WASI' : 'Native', 'watch rebuilt on local changes, recovered after errors and cleaned up.')
} finally {
  if (child.exitCode === null) child.kill()
  rmSync(cwd, {recursive: true, force: true})
}
