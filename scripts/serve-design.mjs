// Serves the repo for local previews of design/ and docs/. No dependencies.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.PORT) || 4317;
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain' };

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[/\\]+/, '');
  // Never serve dotfiles (.env, .git) even on loopback.
  if (path.split(/[/\\]/).some(part => part.startsWith('.') && part !== '.')) return res.writeHead(403).end();
  const file = join(root, extname(path) ? path : join(path, 'index.html'));
  if (path === '.' || path === '') return res.writeHead(302, { location: '/design/desktop/' }).end();
  let body;
  try { body = await readFile(file); } catch { return res.writeHead(404).end('not found'); }
  res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
}).listen(port, '127.0.0.1', () => console.log(`prototype on http://127.0.0.1:${port}/design/desktop/  ideas on http://127.0.0.1:${port}/docs/ideas.html`));
