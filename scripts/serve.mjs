// Local preview of the built site with the same headers as on Vercel.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
const [dir = 'out', port = '4173'] = process.argv.slice(2);
const rules = JSON.parse(readFileSync('vercel.json', 'utf8')).headers;
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
createServer((q, s) => {
  let p;
  try { p = normalize(decodeURIComponent(q.url.split('?')[0])); } catch { s.writeHead(400); s.end('Bad request'); return; }
  let f = join(dir, p);
  // An address may never lead out of the served folder.
  if (p[0] !== '/' || p.includes('\0') || !(resolve(f) + sep).startsWith(resolve(dir) + sep)) { s.writeHead(400); s.end('Bad request'); return; }
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!existsSync(f)) f = join(dir, p + '.html');
  // Like on Vercel, a wrong address gets the page out/404.html.
  const found = existsSync(f);
  if (!found) f = join(dir, '404.html');
  if (!existsSync(f)) { s.writeHead(404); s.end('Not found'); return; }
  const h = { 'Content-Type': type[extname(f)] || 'application/octet-stream' };
  for (const r of rules) if (new RegExp('^' + r.source + '$').test(p)) for (const x of r.headers) h[x.key] = x.value;
  s.writeHead(found ? 200 : 404, h); s.end(readFileSync(f));
}).listen(+port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
