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

test('redo restores whole entries in order without running them', () => {
  const result = session([
    ':undo', ':redo', ':def function double(n: u32): u32 { return n * 2; }',
    ':keep const seats = double(3);', ':keep', 'console.log(seats);  ', ':end',
    ':undo', ':undo', ':undo', ':undo', ':show',
    ':redo', ':redo', ':show', ':redo', ':redo', ':show', ':run',
  ]);
  const head = 'function double(n: u32): u32 { return n * 2; }\nfunction main(): void {\n    const seats = double(3);\n';
  assert.equal(result.stdout, 'function main(): void {\n}\n' + head + '}\n' +
    head + 'console.log(seats);  \n\n}\n6\n');
  assert.equal(result.stderr, '');
});

test('redo survives failed saves, discarded blocks and temporary calculations', () => {
  const result = session([
    ':keep const seats = 3;', ':keep console.log(seats);', ':undo',
    ':keep const seats = 9;', ':def', ':redo', ':cancel',
    ':keep', 'x'.repeat(32768), ':redo', ':end',
    'seats + 1', ':lint', ':format', ':run', ':redo', ':run',
  ], 1);
  assert.match(result.stderr, /duplicate declaration/);
  assert.match(result.stderr, /Entry exceeds 32 KiB/);
  assert.doesNotMatch(result.stderr, /Unknown command/);
  assert.equal(result.stdout, '4\nfunction main(): void {\n    const seats = 3;\n}\n3\n');
});

test('redo stops at a new save or clear', () => {
  const result = session([
    ':keep console.log(1);', ':keep console.log(2);', ':undo', ':undo',
    ':keep console.log(3);', ':redo', ':run',
    ':undo', ':def test(1 === 1);', ':redo', ':test', ':run',
    ':undo', ':clear', ':redo', ':show',
  ]);
  assert.equal(result.stdout, '3\n1 passed, 0 failed\nfunction main(): void {\n}\n');
  assert.equal(result.stderr, '');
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

test('show a formatted copy without changing the entry, running it or consuming undo', () => {
  const result = session([
    ':keep', 'console.log("Zoë");  ', ':end',
    ':show', ':format', ':show', ':undo', ':format',
  ]);
  const saved = 'function main(): void {\nconsole.log("Zoë");  \n\n}\n';
  const formatted = 'function main(): void {\n    console.log("Zoë");\n\n}\n';
  assert.equal(result.stdout, saved + formatted + saved + 'function main(): void {\n}\n');
  assert.equal(result.stderr, '');
});

test('lint locates a helper line and keeps the failed status after recovery', () => {
  const result = session([
    ':def', 'function double(n: u32): u32 {', 'return n * 2;', '}', ':end',
    ':lint', ':format', ':lint', ':undo', ':lint', ':show',
  ], 1);
  assert.equal(result.stderr, 'main.blasto:2: use four spaces per indentation level\n'.repeat(2));
  assert.equal(result.stdout,
    'function double(n: u32): u32 {\n    return n * 2;\n}\n\nfunction main(): void {\n}\n' +
    'function main(): void {\n}\n');
});

test('inline statements have the indentation of main and lint never runs them', () => {
  const result = session([
    ':keep const seats = 3;', ':keep console.log(seats);',
    ':lint', ':lint --unused', ':show', ':format', ':run',
  ]);
  const source = 'function main(): void {\n    const seats = 3;\n    console.log(seats);\n}\n';
  assert.equal(result.stdout, source + source + '3\n');
  assert.equal(result.stderr, '');
});

test('only the optional name check reports an unused value in the saved program', () => {
  const result = session([
    ':keep const seats = 3;', 'seats + 1', ':lint', ':lint --unused',
    ':keep console.log(seats);', ':lint --unused', ':run',
  ], 1);
  assert.equal(result.stdout, '4\n3\n');
  assert.equal(result.stderr, 'main.blasto:2:11: unused name `seats`\n');
});

test('reject other options and keep commands inside an unfinished entry as text', () => {
  const result = session([
    ':keep', ':format', ':lint', ':cancel',
    ':format file.blasto', ':lint --project', ':lint --unused extra', ':show',
  ], 1);
  assert.equal(result.stdout, 'function main(): void {\n}\n');
  assert.equal(result.stderr, 'Unknown command. Try :help.\n'.repeat(3));
});

test('count generated spaces and UTF-8 bytes before saving an inline entry', () => {
  const wrapper = 'function main(): void {\n    // 🍵\n}';
  const padding = 'x'.repeat(32768 - Buffer.byteLength(wrapper));
  const entry = ':keep // 🍵' + padding;
  const result = session([entry + 'x', ':show', entry, ':format', ':undo', ':show', ':redo', ':show'], 1);
  const empty = 'function main(): void {\n}\n';
  const full = wrapper.replace('🍵', '🍵' + padding) + '\n';
  assert.equal(result.stdout, empty + full + empty + full);
  assert.equal(result.stderr, 'Program exceeds 32 KiB.\n');
});

test('a template keeps its spacing across a preview, name check and run', () => {
  const block = ['    console.log(html.template(`<p>', '  {{ name }}', '</p>`));'];
  const result = session([
    ':keep const name = "Zoë";', ':keep', ...block, ':end',
    ':lint --unused', ':format', ':show', ':run',
  ]);
  const source = [
    'function main(): void {', '    const name = "Zoë";', ...block, '', '}', '',
  ].join('\n');
  assert.equal(result.stdout, source + source + '<p>\n  Zoë\n</p>\n');
  assert.equal(result.stderr, '');
});

test('discard the rest of an oversized block and resume at its closing command', () => {
  for (const opening of [':def', ':keep']) {
    for (const closing of [':end', ':cancel']) {
      const result = session([
        ':keep const guests = 3;', opening, '// ' + 'x'.repeat(32764), 'é',
        'guests + 1', ':run', ':undo', ':clear', ':keep const guests = 9;',
        ':show', ':format', ':lint --unused', ':bogus', closing, 'guests + 2', ':show',
      ], 1);
      assert.equal(result.stdout, '5\nfunction main(): void {\n    const guests = 3;\n}\n');
      assert.equal(result.stderr, 'Entry exceeds 32 KiB. Discarding until :end or :cancel.\n');
    }
  }
});

test('report an oversized entry once even if more oversized lines arrive before EOF', () => {
  const line = 'x'.repeat(32768);
  const result = session([':keep', line, line, ':show', ':bogus'], 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'Entry exceeds 32 KiB. Discarding until :end or :cancel.\n');
});

test('count UTF-8 bytes and newlines while collecting an entry and still allow quit', () => {
  const line = '🍵'.repeat(8191) + 'abc';
  assert.equal(Buffer.byteLength(line) + 1, 32768);
  // The first entry fits on its own and can be cancelled without a diagnostic.
  const result = session([
    ':keep', line, ':cancel', ':show',
    ':def', line + 'x', ':quit', ':end', ':show',
  ], 1);
  assert.equal(result.stdout, 'function main(): void {\n}\n');
  assert.equal(result.stderr, 'Entry exceeds 32 KiB. Discarding until :end or :cancel.\n');
});
