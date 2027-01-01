import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const targets = resolve(process.env.CARGO_TARGET_DIR || join(root, 'target'));
const windows = process.platform === 'win32';
const binary = process.env.BLASTO_BIN || ['release', 'debug']
  .map(mode => join(targets, mode, windows ? 'blasto.exe' : 'blasto'))
  .find(path => existsSync(path)) || 'blasto';
export const limit = 32 * 1024;
export let active;
export async function execute(command, source, response, streamOutput) {
  const directory = mkdtempSync(join(tmpdir(), 'blasto-play-'));
  try {
    writeFileSync(join(directory, 'main.blasto'), source);
    const args = command === 'lint --unused'
      ? ['lint', 'main.blasto', '--unused']
      : [command, 'main.blasto'];
    const child = spawn(binary, args, {
      cwd: directory, detached: !windows, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, TMPDIR: directory, TMP: directory, TEMP: directory },
    });
    const chunks = { stdout: [], stderr: [] };
    if (streamOutput) {
      response.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' });
    }
    let bytes = 0;
    let failure;
    function stop(message) {
      if (failure) return;
      failure = message;
      if (!child.pid) return;
      if (windows) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F']);
      } else {
        try { process.kill(-child.pid, 'SIGKILL'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
      }
    }
    active = stop;
    const timer = setTimeout(() => stop('Time limit exceeded (10 seconds).'), 10000);
    const disconnect = () => stop('Client disconnected.');
    response?.once('close', disconnect);
    for (const stream of Object.keys(chunks)) {
      child[stream].setEncoding('utf8');
      child[stream].on('data', data => {
        bytes += Buffer.byteLength(data);
        if (bytes > 256 * 1024) stop('Output limit exceeded (256 KiB).');
        else if (streamOutput) response.write(JSON.stringify({ [stream]: data }) + '\n');
        else chunks[stream].push(data);
      });
    }
    child.on('error', error => stop(error.message));
    return await new Promise(resolve => child.once('close', code => {
      clearTimeout(timer);
      response?.off('close', disconnect);
      resolve({
        ok: !failure && code === 0,
        stdout: chunks.stdout.join(''),
        stderr: chunks.stderr.join('') + (failure || ''),
      });
    }));
  } finally {
    active = undefined;
    rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
  }
}
