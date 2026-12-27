// After next build: writes the service worker, removes unused Next.js files and prints sizes.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

if (existsSync('out/_next')) rmSync('out/_next', { recursive: true });
// The licenses of the bundled libraries ask that their texts go with every copy, and minifying removes them from the code.
copyFileSync('THIRD_PARTY_NOTICES.md', 'out/third-party-notices.txt');
// The GPL asks that its text goes with every copy of LibKit too.
copyFileSync('LICENSE', 'out/license.txt');
// The pictures that the browser shows before installing the app. They are those of the README.
{
  const { icons, screenshots } = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  mkdirSync('out/images', { recursive: true });
  for (const { src } of screenshots) copyFileSync('docs' + src, 'out' + src);
  for (const { src, sizes } of [...icons, ...screenshots]) { const b = readFileSync('out' + src), real = `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; if (real !== sizes) throw new Error(`${src} is ${real}, the manifest says ${sizes}`); }
}
const pages = readdirSync('out', { recursive: true }).filter((f) => f.endsWith('.html')).sort();
for (const f of pages) if (readFileSync('out/' + f, 'utf8').includes('/_next/')) throw new Error(f + ' refers to the removed _next folder');
// For search engines. The map needs full addresses, so it is written only when Vercel tells the address of the site.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL, site = host ? 'https://' + host : '';
writeFileSync('out/robots.txt', 'User-agent: *\nAllow: /\n' + (site ? `\nSitemap: ${site}/sitemap.xml\n` : ''));
if (site) writeFileSync('out/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + pages.filter((f) => f !== '404.html').map((f) => `<url><loc>${site}/${f === 'index.html' ? '' : f.slice(0, -5)}</loc></url>\n`).join('') + '</urlset>\n');
// A short description for AI assistants that look for one. The words are those of the English pages.
{
  const load = (d) => JSON.parse(readFileSync(`src/${d}/en.json`, 'utf8')), words = load('i18n'), docs = load('docs'), { ui, ...guides } = load('guides');
  const plainText = (s) => s.replace(/\{(\w+)\}/g, (_, k) => words[k]).replace(/\[(.+?)\]\(\w+\)/g, '$1').replace(/\*\*/g, '');
  const parts = (page, id) => docs[page].parts.find((p) => p.id === id).c.map(plainText).join('\n'), row = (to, name, about) => `- [${name}](${site}/${to}): ${plainText(about)}\n`;
  writeFileSync('out/llms.txt', `# ${words.app}\n\n> ${plainText(docs.about.lead)}\n\n${words.unofficial}\n\n${parts('about', 'principles')}\n\n## ${docs.help.parts[0].h}\n\n${parts('help', 'start')}\n\n## ${ui.guides}\n\n${Object.keys(guides).map((k) => row(k, guides[k].title, guides[k].description)).join('')}\n## ${docs.ui.documents}\n\n${['help', 'about', 'privacy', 'cookies', 'terms'].map((k) => row(k, words[k], docs[k].lead)).join('')}`);
}
const all = readdirSync('out', { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.slice(3)).filter((f) => f !== '/sw.js').sort();
// The author's e-mail address appears only after a click (src/ui/mail.tsx). No page or file may hold an address that a robot could read.
const plain = /mailto:|[\w.+-]+(?:@|&#64;|&#x40;|%40)[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\b/i;
const source = ['src', 'pages', 'tests', 'docs'].flatMap((d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`));
for (const f of [...all.map((x) => 'out' + x), ...source, 'README.md']) {
  const m = /\.(html|js|mjs|css|json|tsx?|svg|txt|md|webmanifest)$/.test(f) && plain.exec(readFileSync(f, 'utf8'));
  if (m) throw new Error(`${f} shows an e-mail address: ${m[0].slice(0, 60)}`);
}
const h = createHash('sha256');
for (const f of all) h.update(f).update(readFileSync('out' + f));
const version = h.digest('hex').slice(0, 12);
// The fallback engine and other languages are cached when they are first used.
const core = ['/', '/theme.js', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/engine/app.js', '/engine/app.css', '/engine/worker.js', '/engine/sql-wasm.js', '/engine/sql-wasm.wasm', '/engine/lang/en.json', '/engine/docs/en.json'];
for (const f of core.slice(1)) if (!existsSync('out' + f)) throw new Error('missing ' + f);
writeFileSync('out/sw.js', readFileSync('scripts/sw.js', 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(core)));
const kb = (f) => Math.round(gzipSync(readFileSync('out' + f)).length / 1024);
console.log(`version ${version}, ${all.length} files, ${Math.round(all.reduce((s, f) => s + statSync('out' + f).size, 0) / 1024)} KB`);
console.log(core.slice(5).map((f) => `${f.split('/').pop()} ${kb(f)} KB`).join(', ') + ' (compressed)');
