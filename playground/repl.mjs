// Keep source, never process state. The Blasto CLI checks and runs every entry.
import { createInterface } from 'node:readline';
import { active, execute, limit } from './execute.mjs';

const terminal = Boolean(process.stdin.isTTY && process.stdout.isTTY);
const input = createInterface({ input: process.stdin, output: process.stdout, terminal });
const entries = [];
const undone = [];
let block;
let stopping = false;
const help = [
  'Enter a Blasto expression to print its value.',
  'Use :keep followed by a complete local statement to keep it.',
  'Use :def followed by a declaration or test to keep it outside main.',
  'Use :keep or :def alone for several lines, then :end. Discard with :cancel.',
  'Preview with :format or check layout with :lint. Add --unused to check names too.',
  ':show  :undo  :redo  :clear  :run  :test  :help  :quit',
].join('\n');

function stop() {
  stopping = true;
  active?.('Stopped.');
  input.close();
}
input.on('SIGINT', stop);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

function program(addition, expression) {
  const all = addition ? [...entries, addition] : entries;
  const lines = where => all.filter(row => row.where === where).map(row => row.source);
  const output = expression === undefined ? [] : ['console.log(' + expression + ');'];
  return [...lines('def'), 'function main(): void {', ...lines('keep'), ...output, '}'].join('\n');
}

async function evaluate(command, addition, expression) {
  const source = program(addition, expression);
  if (Buffer.byteLength(source) > limit) throw new Error('Program exceeds 32 KiB.');
  const result = await execute(command, source);
  if (command === 'fmt') {
    // The generated program ends at the closing brace. Keep the next prompt separate.
    if (result.ok) console.log(result.stdout);
  } else if (command !== 'check') process.stdout.write(result.stdout);
  if (result.stderr) console.error(result.stderr.trimEnd());
  if (!result.ok) {
    if (!terminal) process.exitCode = 1;
    return;
  }
  if (addition) {
    entries.push(addition);
    undone.length = 0;
  }
  if (command === 'check' && terminal) console.log('Saved.');
  if (terminal && command.startsWith('lint')) console.log('No lint issues.');
}

async function accept(line) {
  const text = line.trim();
  if (block) {
    if (text === ':cancel' || text === ':end') {
      const entry = block;
      block = undefined;
      if (text === ':end' && !entry.discarded) await evaluate('check', entry);
    } else if (!block.discarded) {
      block.bytes += Buffer.byteLength(line) + 1;
      if (block.bytes > limit) {
        // Release the text, but keep the rest of the paste inside this block.
        block = { discarded: true };
        throw new Error('Entry exceeds 32 KiB. Discarding until :end or :cancel.');
      }
      block.source += line + '\n';
    }
    return;
  }
  if (!text) return;
  if (text === ':help') return console.log(help);
  if (text === ':show') return console.log(program());
  if (text === ':undo') {
    if (entries.length) undone.push(entries.pop());
    return;
  }
  if (text === ':redo') {
    // A new save clears undone entries, so this restores a previously checked program.
    if (undone.length) entries.push(undone.pop());
    return;
  }
  if (text === ':clear') {
    entries.length = 0;
    undone.length = 0;
    return;
  }
  if (text === ':format') return evaluate('fmt');
  if ([':run', ':test', ':lint', ':lint --unused'].includes(text)) return evaluate(text.slice(1));
  const match = /^:(keep|def)(?:\s+(.*))?$/.exec(text);
  if (match) {
    const entry = { where: match[1], source: match[2] ?? '' };
    if (!entry.source) block = { ...entry, bytes: 0 };
    else {
      // Inline statements start inside main. Multiline entries keep their own spacing.
      if (entry.where === 'keep') entry.source = '    ' + entry.source;
      await evaluate('check', entry);
    }
    return;
  }
  if (text.startsWith(':')) throw new Error('Unknown command. Try :help.');
  await evaluate('run', undefined, text);
}

function prompt() {
  if (terminal) {
    input.setPrompt(block ? '... ' : 'blasto> ');
    input.prompt();
  }
}

if (terminal) {
  console.log('Trusted local code only. Each run repeats the saved statements with your permissions.');
  console.log(help);
}
prompt();
for await (const line of input) {
  if (stopping || line.trim() === ':quit') break;
  try {
    await accept(line);
  } catch (error) {
    console.error(error.message);
    if (!terminal) process.exitCode = 1;
  }
  if (stopping) break;
  prompt();
}
if (block && !block.discarded && !stopping) {
  console.error('Discarded an unfinished entry.');
  process.exitCode = 1;
}
input.close();
