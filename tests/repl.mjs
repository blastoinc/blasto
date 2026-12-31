import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

function session(lines, status = 0) {
  const result = spawnSync(process.execPath, ['playground/repl.mjs'], {
    input: lines.join('\n') + '\n', encoding: 'utf8', timeout: 90000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr);
  return result;
}

test('keep a helper and a local value, evaluate, undo and run tests', () => {
  const result = session([
    ':def', 'function double(n: u32): u32 {', '    return n * 2;', '}', ':end',
    ':keep const seats = double(3);', 'seats + 1',
    ':keep console.log(seats);', ':run', ':undo',
    ':def test(double(2) === 4);', ':test', ':clear', ':show', ':quit', '99',
  ]);
  assert.match(result.stdout, /^7\n6\n1 passed, 0 failed\nfunction main\(\): void \{\n\}\n$/);
});

test('reject bad entries without losing the last working program', () => {
  const result = session([
    ':keep const name = "Zoë";', ':keep const name = 3;',
    ':def', 'unfinished', ':cancel', 'name', ':undo', ':show',
  ], 1);
  assert.match(result.stderr, /duplicate declaration/);
  assert.equal(result.stdout, 'Zoë\nfunction main(): void {\n}\n');
});

test('commands are local and oversized input cannot be saved', () => {
  const result = session([':bogus', ':keep ' + 'x'.repeat(32768), ':show', ':def'], 1);
  assert.equal(result.stdout, 'function main(): void {\n}\n');
  assert.match(result.stderr, /Unknown command/);
  assert.match(result.stderr, /exceeds 32 KiB/);
  assert.match(result.stderr, /unfinished entry/);
});

test('show failed tests, retain the failure status and let the next command run', () => {
  const result = session([
    ':def test(1 === 2);', ':test', ':undo', ':def test(1 === 1);', ':test',
  ], 1);
  assert.match(result.stdout, /0 passed, 1 failed/);
  assert.match(result.stdout, /1 passed, 0 failed/);
});
