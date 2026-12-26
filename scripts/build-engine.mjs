// Builds the editor, the worker and the Node version of the core. No bundler config elsewhere.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const out = 'public/engine';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// iOS 12 and Chrome 64 are the oldest supported versions. esbuild marks destructuring as unsafe there
// because of a rare edge case with default values that this code does not use.
const old = { target: ['chrome64', 'safari12', 'firefox78', 'edge79'], supported: { destructuring: true }, minify: true, legalComments: 'none' };
const web = { ...old, bundle: true, format: 'iife', charset: 'utf8', jsx: 'automatic', jsxImportSource: 'preact', logLevel: 'warning' };

const jobs = [
  build({ ...web, entryPoints: ['src/core/worker.ts'], outfile: `${out}/worker.js` }),
  build({ ...old, entryPoints: ['node_modules/sql.js/dist/sql-wasm.js'], outfile: `${out}/sql-wasm.js`, logLevel: 'error' }),
  build({ ...old, entryPoints: ['node_modules/sql.js/dist/sql-asm.js'], outfile: `${out}/sql-asm.js`, logLevel: 'error' }),
  build({ entryPoints: ['src/core/index.ts'], bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile: 'cli/core.mjs', logLevel: 'warning' }),
];
if (existsSync('src/ui/main.tsx')) jobs.push(build({ ...web, entryPoints: ['src/ui/main.tsx'], outfile: `${out}/app.js` }), build({ ...old, entryPoints: ['src/ui/style.css'], bundle: true, outfile: `${out}/app.css`, logLevel: 'warning' }));
await Promise.all(jobs);
if (existsSync(`${out}/app.css`)) {
  // Older WebKit knows the logical properties only under prefixed names.
  const css = readFileSync(`${out}/app.css`, 'utf8').replace(/(margin|padding|border)-inline-(start|end):([^;}]+)/g, '-webkit-$1-$2:$3;$&');
  writeFileSync(`${out}/app.css`, css);
}
cpSync('node_modules/sql.js/dist/sql-wasm.wasm', `${out}/sql-wasm.wasm`);
for (const [from, to] of [['src/i18n', 'lang'], ['src/docs', 'docs']]) {
  mkdirSync(`${out}/${to}`, { recursive: true });
  for (const f of readdirSync(from).filter((f) => f.endsWith('.json'))) {
    const d = JSON.parse(readFileSync(`${from}/${f}`, 'utf8'));
    // The start page links to the guides, so the app needs their titles.
    if (to === 'docs' && existsSync(`src/guides/${f}`)) { const { ui, ...g } = JSON.parse(readFileSync(`src/guides/${f}`, 'utf8')); d.guides = { h: ui.guides, list: Object.keys(g).map((k) => [k, g[k].title]) }; }
    writeFileSync(`${out}/${to}/${f}`, JSON.stringify(d));
  }
}
const h = createHash('sha256');
for (const f of readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`).sort()) h.update(readFileSync(f));
writeFileSync(`${out}/version.json`, JSON.stringify({ version: h.digest('hex').slice(0, 12) }));
