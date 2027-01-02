'use strict';

const assert = require('node:assert/strict');
const { constants, copyFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const vscode = require('vscode');

const workspace = process.env.BLASTO_EDITOR_TEST;
const provide = (name, doc, position, ...args) =>
  vscode.commands.executeCommand('vscode.execute' + name + 'Provider', doc.uri, position, ...args);

async function open(name) {
  const doc = await vscode.workspace.openTextDocument(join(workspace, name));
  assert.equal(doc.languageId, 'blasto');
  return vscode.window.showTextDocument(doc);
}

async function expectErrors(doc, expected) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const issues = vscode.languages.getDiagnostics(doc.uri)
      .filter(d => d.severity === vscode.DiagnosticSeverity.Error);
    if (Boolean(issues.length) === expected) return issues;
    await wait(50);
  }
  assert.fail((expected ? 'Missing error in ' : 'Error remained in ') + doc.fileName);
}

async function search() {
  const editor = await open('menu-search.blasto');
  const doc = editor.document;
  const client = vscode.extensions.getExtension('blastoinc.blasto');
  assert.equal(client.extensionPath, process.env.BLASTO_EDITOR_EXTENSION);
  await client.activate();
  const original = doc.getText();
  const start = doc.positionAt(original.indexOf('trim()'));
  const hover = await provide('Hover', doc, start);
  assert.match(hover[0].contents[0].value.replaceAll('&nbsp;', ' '), /Remove spaces/);

  assert.ok(await editor.edit(edit => edit.delete(new vscode.Range(start, start.translate(0, 4)))));
  const issues = await expectErrors(doc, true);
  assert.equal(issues[0].range.start.line, start.line);
  const result = await provide('CompletionItem', doc, start);
  const trim = result.items.find(item => item.label === 'trim');
  assert.equal(trim.detail, 'trim(): string');
  const range = trim.range.replacing || trim.range;
  assert.ok(range.isEmpty && range.start.isEqual(start));
  assert.ok(await editor.edit(edit => edit.replace(range, trim.insertText || trim.label)));
  assert.equal(doc.getText(), original);
  await expectErrors(doc, false);
}

async function guests() {
  const { document: doc } = await open('guests.blasto');
  const original = doc.getText();
  const local = doc.positionAt(original.indexOf('count = 0'));
  const read = doc.positionAt(original.indexOf('count + 1'));
  const definitions = await provide('Definition', doc, read);
  assert.equal(definitions.length, 1);
  assert.equal(definitions[0].uri.toString(), doc.uri.toString());
  assert.ok(definitions[0].range.start.isEqual(local));
  const refs = await provide('Reference', doc, read);
  const helper = original.indexOf('function count(');
  const localText = original.slice(0, helper);
  const offsets = refs.map(ref => {
    assert.equal(ref.uri.toString(), doc.uri.toString());
    assert.equal(doc.getText(ref.range), 'count');
    return doc.offsetAt(ref.range.start);
  });
  assert.deepEqual(offsets.sort((a, b) => a - b),
    Array.from(localText.matchAll(/\bcount\b/g), match => match.index));
  const change = await provide('DocumentRename', doc, local, 'arrivals');
  assert.equal(change.size, 1);
  assert.equal(change.get(doc.uri).length, 4);
  assert.ok(await vscode.workspace.applyEdit(change));
  const renamed = localText.replace(/\bcount\b/g, 'arrivals');
  assert.equal(doc.getText(), renamed + original.slice(helper));
}

// VS Code can publish the underline to the extension host before the
// action provider has the matching diagnostic. Wait only for availability.
async function fieldFix(doc, range, title) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const actions = await provide('CodeAction', doc, range, 'quickfix');
    const fixes = actions.filter(action => action.title === title);
    if (fixes.length) {
      assert.equal(fixes.length, 1, title);
      return fixes[0];
    }
    await wait(50);
  }
  assert.fail('Missing Quick Fix at line ' + (range.start.line + 1) + ' for ' + title);
}

async function tickets() {
  const editor = await open('nested-ticket.blasto');
  const doc = editor.document;
  const text = doc.getText();
  for (const [marker, field, typo] of [
    ['seats ===', 'seats: u32', 'seat'],
    ['seats}', 'seats: u32', 'saets'],
    ['reason,', 'reason: string', 'reson'],
  ]) {
    const position = doc.positionAt(text.indexOf(marker));
    const result = await provide('CompletionItem', doc, position);
    assert.ok(result.items.some(item => item.detail === field), marker);
    const hover = await provide('Hover', doc, position);
    assert.ok(hover.some(item => item.contents.some(c =>
      c.value.replaceAll('&nbsp;', ' ').includes(field))), marker);
    const definitions = await provide('Definition', doc, position);
    assert.equal(definitions.length, 1);
    assert.equal(definitions[0].uri.toString(), doc.uri.toString());
    assert.equal(doc.offsetAt(definitions[0].range.start), text.indexOf(field));

    const name = field.split(':')[0];
    const range = new vscode.Range(position, position.translate(0, name.length));
    assert.ok(await editor.edit(edit => edit.replace(range, typo)));
    const issues = await expectErrors(doc, true);
    assert.equal(issues.length, 1);
    assert.ok(issues[0].range.start.isEqual(position));
    assert.equal(doc.getText(issues[0].range), typo);
    assert.ok(issues[0].message.includes('Did you mean `' + name + '`?'));
    const title = 'Change field to `' + name + '`';
    const fix = await fieldFix(doc, issues[0].range, title);
    assert.equal(fix.kind.value, 'quickfix');
    assert.equal(fix.edit.size, 1);
    const edits = fix.edit.get(doc.uri);
    assert.equal(edits.length, 1);
    assert.ok(edits[0].range.isEqual(issues[0].range));
    assert.equal(edits[0].newText, name);
    assert.ok(await vscode.workspace.applyEdit(fix.edit));
    assert.equal(doc.getText(), text);
    await expectErrors(doc, false);
    const after = await provide('CodeAction', doc, range, 'quickfix');
    assert.ok(!after.some(action => action.title === title));
  }
}

async function parcels() {
  const { document: doc } = await open('parcel-rates.blasto');
  await expectHint(doc, 'method.quote(', 0, 'weights: u32[]');
  const text = doc.getText();
  const trait = Array.from(text.matchAll(/\bShipping\b/g), match => match.index);
  const records = ['Pickup', 'Delivery'];
  assert.equal(trait.length, 4);
  for (const offset of trait) {
    const position = doc.positionAt(offset);
    const refs = await provide('Reference', doc, position);
    const offsets = refs.map(ref => {
      assert.equal(ref.uri.toString(), doc.uri.toString());
      assert.equal(doc.getText(ref.range), 'Shipping');
      return doc.offsetAt(ref.range.start);
    });
    assert.deepEqual(offsets.sort((a, b) => a - b), trait);
    const targets = await provide('Implementation', doc, position);
    assert.deepEqual(targets.map(target => {
      assert.equal(target.uri.toString(), doc.uri.toString());
      const name = doc.getText(target.range);
      assert.equal(doc.offsetAt(target.range.start), text.indexOf(name + ' implements'));
      return name;
    }).sort(), [...records].sort());
  }
  const expected = Array.from(text.matchAll(/\bquote\b/g), match => match.index);
  assert.equal(expected.length, 4);
  for (const offset of expected) {
    const position = doc.positionAt(offset);
    if (offset === expected[0] || offset === expected[3]) {
      const implementations = await provide('Implementation', doc, position);
      const targets = implementations.map(item => {
        assert.equal(item.uri.toString(), doc.uri.toString());
        assert.equal(doc.getText(item.range), 'quote');
        return doc.offsetAt(item.range.start);
      });
      assert.deepEqual(targets.sort((a, b) => a - b), expected.slice(1, 3));
    }
    const refs = await provide('Reference', doc, position);
    const found = refs.map(ref => {
      assert.equal(ref.uri.toString(), doc.uri.toString());
      assert.equal(doc.getText(ref.range), 'quote');
      return doc.offsetAt(ref.range.start);
    });
    assert.deepEqual(found.sort((a, b) => a - b), expected);
  }
}

async function expectHint(doc, marker, index, label) {
  const offset = doc.getText().indexOf(marker);
  assert.ok(offset >= 0, marker);
  const result = await provide('SignatureHelp', doc, doc.positionAt(offset + marker.length));
  assert.equal(result.activeParameter, index, marker);
  const signature = result.signatures[result.activeSignature];
  assert.equal(signature.parameters[index].label, label, marker);
}

async function changeGuest() {
  const { document: doc } = await open('change-guest.blasto');
  await expectHint(doc, 'names.with(', 0, 'i64');
  await expectHint(doc, 'names.with(-1,', 1, 'string');
}

async function menuPath() {
  const editor = await open('path.blasto');
  const doc = editor.document;
  const text = doc.getText();
  await expectHint(doc, 'join("cafe",', 1, 'child: string');
  const start = doc.positionAt(text.indexOf('join("cafe"'));
  assert.ok(await editor.edit(edit => {
    edit.insert(doc.positionAt(text.indexOf('join }') + 4), ' as menuPath');
    edit.replace(new vscode.Range(start, start.translate(0, 4)), 'menuPath');
  }));
  await expectHint(doc, 'menuPath("cafe",', 1, 'child: string');
}

async function bakery() {
  const editor = await open('bakery.blasto');
  const doc = editor.document;
  await expectHint(doc, 'command("HVALS",', 1, 'values?: list | string');
  const prefix = 'return replace(saved, extend(';
  await expectHint(doc, 'return replace(', 0, 'saved: string');
  await expectHint(doc, 'return replace(saved,', 1, 'job: Job');
  await expectHint(doc, prefix + 'job,', 1, 'due: u64');
  await expectHint(doc, prefix + 'job, now)', 1, 'job: Job');

  const original = doc.getText();
  const marker = 'let available: u8 = ';
  const offset = original.indexOf(marker);
  assert.ok(offset >= 0);
  const start = doc.positionAt(offset + marker.length);
  const zero = new vscode.Range(start, start.translate(0, 1));
  assert.equal(doc.getText(zero), '0');
  assert.ok(await editor.edit(edit => edit.replace(zero, '256')));
  const [issue] = await expectErrors(doc, true);
  assert.match(issue.message, /out of range for `u8`/);
  assert.equal(doc.getText(issue.range), '256');
  assert.ok(await editor.edit(edit => edit.replace(issue.range, '0')));
  assert.equal(doc.getText(), original);
  await expectErrors(doc, false);
}

async function market() {
  // Add a missing import from outside the editor. No document edits or saves.
  const { document: doc } = await open('market/main.blasto');
  const issues = await expectErrors(doc, true);
  assert.equal(issues[0].range.start.line, 0);
  assert.match(issues[0].message, /prices\.blasto/);
  copyFileSync(join(__dirname, '..', 'examples', 'market', 'prices.blasto'),
    join(workspace, 'market', 'prices.blasto'), constants.COPYFILE_EXCL);
  await expectErrors(doc, false);
  await expectHint(doc, 'return subtotal(', 0, 'order: Order');
}

exports.run = async function () {
  assert.ok(workspace);
  assert.equal(vscode.workspace.workspaceFolders[0].uri.fsPath, workspace);
  await search();
  await guests();
  await changeGuest();
  await parcels();
  await tickets();
  await menuPath();
  await bakery();
  await market();
  writeFileSync(join(workspace, 'passed.txt'),
    'VS Code ' + vscode.version + ' passed hover, completion, parameter hints, diagnostics, definition, references, rename and file watching.',
    { flag: 'wx' });
};
