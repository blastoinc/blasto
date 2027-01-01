// Run the source or packaged extension with a disposable desktop profile and example copies.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const [code, blasto, vsix] = process.argv.slice(2);
if (!code || !blasto || process.argv.length > 5) {
  throw new Error('Usage: node tests/vscode.mjs /path/to/code /path/to/blasto [blasto.vsix]');
}

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { env, timeout: 90000, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('VS Code test failed with ' + (result.signal ?? result.status));
}

const temp = mkdtempSync(join(tmpdir(), 'blasto-editor-'));
try {
  const workspace = join(temp, 'examples');
  const profile = join(temp, 'profile');
  mkdirSync(join(workspace, 'market'), { recursive: true });
  mkdirSync(join(profile, 'User'), { recursive: true });
  for (const name of ['menu-search.blasto', 'guests.blasto', 'change-guest.blasto', 'parcel-rates.blasto', 'nested-ticket.blasto', 'market/main.blasto']) {
    copyFileSync(join(repo, 'examples', name), join(workspace, name));
  }
  for (const [folder, name] of [['jobs', 'bakery.blasto'], ['docs', 'path.blasto']]) {
    copyFileSync(join(repo, 'examples', folder, name), join(workspace, name));
  }
  writeFileSync(join(profile, 'User', 'settings.json'), JSON.stringify({
    'blasto.executablePath': resolve(blasto),
    'telemetry.telemetryLevel': 'off',
    'update.mode': 'none',
    'extensions.autoCheckUpdates': false,
    'extensions.autoUpdate': false,
    'workbench.startupEditor': 'none',
  }));
  const extensions = join(temp, 'extensions');
  const flags = ['--user-data-dir=' + profile, '--extensions-dir=' + extensions];
  let extension = join(repo, 'editors', 'vscode');
  if (vsix !== undefined) {
    if (!vsix.endsWith('.vsix') || !statSync(vsix).isFile()) {
      throw new Error('Expected a local .vsix file');
    }
    const cli = join(dirname(resolve(code)), 'bin', 'code');
    run(cli, [...flags, '--install-extension', resolve(vsix)]);
    // Use the files installed by the CLI, even in a checkout with a working client.
    const installed = readdirSync(extensions, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && entry.name.startsWith('blastoinc.blasto-'));
    if (installed.length !== 1) throw new Error('Expected one installed Blasto extension');
    extension = join(extensions, installed[0].name);
  }
  run(resolve(code), [
    ...flags,
    '--extensionDevelopmentPath=' + extension,
    '--extensionTestsPath=' + join(repo, 'tests', 'vscode-host.cjs'),
    '--skip-welcome', '--skip-release-notes', '--disable-updates', workspace,
  ], { ...process.env, BLASTO_EDITOR_TEST: workspace, BLASTO_EDITOR_EXTENSION: extension });
  // An editor that exits without loading the test can also return zero.
  const report = readFileSync(join(workspace, 'passed.txt'), 'utf8');
  console.log(vsix ? 'Installed VSIX' : 'Source extension', report);
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
}
