import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { active, execute, limit } from './execute.mjs';

const port = Number(process.argv[2] === '--port' ? process.argv[3] : 4173);
const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(join(root, path), 'utf8');
const html = read('playground/index.html');
const examples = JSON.stringify({
  Hello: read('playground/hello.blasto'),
  'JSON API': read('templates/api/src/main.blasto'),
  Worker: read('templates/worker/src/main.blasto'),
  CLI: read('templates/cli/src/main.blasto'),
  'Data Formatting': read('playground/format.blasto'),
});

const server = createServer(async (req, res) => {
  function send(status, value) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(typeof value === 'string' ? value : JSON.stringify(value));
  }
  const error = (status, stderr) => send(status, { ok: false, stdout: '', stderr });
  const { host, origin } = req.headers;
  const address = req.socket.localPort;
  if (![`127.0.0.1:${address}`, `localhost:${address}`].includes(host)
      || (origin && origin !== 'http://' + host)) return error(403, 'Local requests only.');
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY' });
    return res.end(html);
  }
  if (req.method === 'GET' && req.url === '/examples') return send(200, examples);
  if (req.method !== 'POST' || !['/api/check', '/api/test', '/api/run', '/api/lint', '/api/fmt'].includes(req.url))
    return error(404, 'Unknown command.');
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    return error(415, 'Send JSON with a source field.');
  try {
    const body = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) return error(413, 'Request exceeds 32 KiB.');
      body.push(chunk);
    }
    const source = JSON.parse(Buffer.concat(body).toString())?.source;
    if (typeof source !== 'string') return error(400, 'Expected source text.');
    if (active) return error(429, 'Another program is running.');
    const streamOutput = req.headers.accept === 'application/x-ndjson';
    const result = await execute(req.url.slice(5), source, res, streamOutput);
    if (streamOutput) res.end(JSON.stringify(result) + '\n');
    else send(200, result);
  } catch (err) {
    if (res.headersSent) return res.destroy();
    if (err instanceof SyntaxError) return error(400, 'Invalid JSON.');
    error(500, err.message);
  }
});
server.listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    active?.('Server stopping.');
    server.close();
    server.closeAllConnections();
  });
}
