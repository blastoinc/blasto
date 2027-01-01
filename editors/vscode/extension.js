'use strict';

const vscode = require('vscode');
const { LanguageClient } = require('vscode-languageclient/node');

let client;

async function activate(context) {
  const command = vscode.workspace.getConfiguration('blasto').get('executablePath', 'blasto');
  const imports = vscode.workspace.createFileSystemWatcher('**/*.blasto');
  context.subscriptions.push(imports);
  // The executable defaults to stdio. Explicit TransportKind.stdio adds an extra --stdio flag.
  client = new LanguageClient('blasto', 'Blasto', { command, args: ['lsp'] }, {
    synchronize: { fileEvents: imports },
    documentSelector: [
      { language: 'blasto', scheme: 'file' },
      { language: 'blastospec', scheme: 'file' }
    ]
  });
  try {
    await client.start();
  } catch (error) {
    vscode.window.showErrorMessage(
      'Could not start blasto lsp. Check blasto.executablePath and reload the window. ' + error.message
    );
  }
}

function deactivate() {
  return client?.stop();
}

module.exports = { activate, deactivate };
