// Run the source extension with a disposable desktop profile and example copies.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const [code, blasto] = process.argv.slice(2);
if (!code || !blasto) throw new Error('Usage: node tests/vscode.mjs /path/to/code /path/to/blasto');

const temp = mkdtempSync(join(tmpdir(), 'blasto-editor-'));
try {
  const workspace = join(temp, 'examples');
  const profile = join(temp, 'profile');
  mkdirSync(join(workspace, 'market'), { recursive: true });
  mkdirSync(join(profile, 'User'), { recursive: true });
  for (const name of ['menu-search.blasto', 'guests.blasto', 'market/main.blasto']) {
    copyFileSync(join(repo, 'examples', name), join(workspace, name));
  }
  writeFileSync(join(profile, 'User', 'settings.json'), JSON.stringify({
    'blasto.executablePath': resolve(blasto),
    'telemetry.telemetryLevel': 'off',
    'update.mode': 'none',
    'extensions.autoCheckUpdates': false,
    'extensions.autoUpdate': false,
    'workbench.startupEditor': 'none',
  }));
  const result = spawnSync(resolve(code), [
    '--user-data-dir=' + profile,
    '--extensions-dir=' + join(temp, 'extensions'),
    '--extensionDevelopmentPath=' + join(repo, 'editors', 'vscode'),
    '--extensionTestsPath=' + join(repo, 'tests', 'vscode-host.cjs'),
    '--skip-welcome', '--skip-release-notes', '--disable-updates', workspace,
  ], {
    env: { ...process.env, BLASTO_EDITOR_TEST: workspace },
    timeout: 90000,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('VS Code test failed with ' + (result.signal ?? result.status));
  // An editor that exits without loading the test can also return zero.
  const report = readFileSync(join(workspace, 'passed.txt'), 'utf8');
  console.log(report);
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
}
