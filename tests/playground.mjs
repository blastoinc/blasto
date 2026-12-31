import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const server = spawn(process.execPath, ['playground/server.mjs', '--port', '0'], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
const exit = once(server, 'exit');
const timer = setTimeout(() => server.kill('SIGKILL'), 30000);
try {
  const [line] = await Promise.race([once(server.stdout, 'data'), exit]);
  const base = line.toString().trim();
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Blasto Playground/);
  const { Hello } = await (await fetch(base + '/examples')).json();
  function submit(action, source, headers = {}) {
    return fetch(base + '/api/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ source }),
    });
  }
  for (const [action, expected] of [['check', 'Checked'], ['test', '1 passed'], ['run', 'Hello, Blasto!']]) {
    const response = await submit(action, Hello);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert(result.ok && result.stdout.includes(expected), JSON.stringify(result));
  }
  const draft = 'function main(): void {\nconsole.log("🎉");  \n}\n';
  const formatted = await (await submit('fmt', draft)).json();
  assert.equal(formatted.ok, true);
  assert.equal(formatted.stdout, 'function main(): void {\n    console.log("🎉");\n}\n');
  assert.equal((await (await submit('lint', formatted.stdout)).json()).ok, true);
  const lint = await (await submit('lint', draft)).json();
  assert.equal(lint.ok, false);
  assert.match(lint.stderr, /main.blasto:2:/);
  assert.equal((await (await submit('fmt', 'function main(')).json()).ok, false);
  assert.equal((await submit('fmt', Hello, { Origin: 'https://example.org' })).status, 403);
  assert.equal((await submit('build', Hello)).status, 404);
  const stream = await submit('run', Hello, { Accept: 'application/x-ndjson' });
  const events = (await stream.text()).trim().split('\n').map(line => JSON.parse(line));
  assert(events.at(-1).ok);
  assert.equal(events.slice(0, -1).map(event => event.stdout).join('').trim(), 'Hello, Blasto!');
  const bad = await (await submit('check', 'broken')).json();
  assert(!bad.ok && bad.stderr.includes('main.blasto'));
  assert.equal((await submit('check', 'x'.repeat(32769))).status, 413);
  assert.equal((await submit('run', Hello, { Origin: 'https://example.org' })).status, 403);
} finally {
  server.kill();
  const [code] = await exit;
  clearTimeout(timer);
  if (process.platform !== 'win32') assert.equal(code, 0);
}
