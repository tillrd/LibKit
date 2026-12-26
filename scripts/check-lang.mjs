// Checks that every translation has the same keys and placeholders as English and that the code uses known keys.
import { readFileSync, readdirSync } from 'node:fs';
const load = (l) => JSON.parse(readFileSync(`src/i18n/${l}.json`, 'utf8')), en = load('en'), marks = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
let bad = 0;
const say = (...a) => { bad++; console.log(...a); };
const files = readdirSync('src/i18n').map((f) => f.replace('.json', ''));
for (const l of files) {
  const d = load(l);
  for (const k in en) if (k !== 'books') { if (typeof d[k] !== 'string' || !d[k].trim()) say(l, 'missing', k); else if (marks(d[k]) !== marks(en[k])) say(l, 'placeholders', k, d[k]); }
  for (const k in d) if (!(k in en)) say(l, 'extra', k);
  if (!Array.isArray(d.books) || d.books.length !== 66 || new Set(d.books).size !== 66 || d.books.some((b) => !b.trim())) say(l, 'books');
  const same = Object.keys(en).filter((k) => k !== 'books' && en[k] === d[k] && en[k].length > 14 && k !== 'app').length;
  if (l !== 'en' && same > 3) say(l, 'untranslated', same);
}
// The pages with documents: the same parts, lines, lists, links and names of buttons as in English.
const page = (l) => JSON.parse(readFileSync(`src/docs/${l}.json`, 'utf8')), LINKS = ['about', 'privacy', 'terms', 'cookies', 'help', 'mail', 'github', 'license', 'vercel', 'analytics'];
const shape = (v) => {
  if (Array.isArray(v)) return v.map(shape);
  if (v && typeof v === 'object') return Object.keys(v).map((k) => [k, k === 'id' || k === 'add' ? v[k] : shape(v[k])]);
  return [(v.match(/^(- |\d+\. )/) || [''])[0], marks(v), (v.match(/\]\(\w+\)/g) || []).sort().join(), (v.match(/\*\*/g) || []).length, !!v.trim()];
};
const diff = (a, b, at = '') => { if (JSON.stringify(a) === JSON.stringify(b)) return; if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.some(Array.isArray)) return at + ' ' + JSON.stringify(b).slice(0, 160); for (let i = 0; i < a.length; i++) { const d = diff(a[i], b[i], `${at}/${typeof a[i][0] === 'string' && a[i].length === 2 ? a[i][0] : i}`); if (d) return d; } };
const enDocs = page('en'), enText = JSON.stringify(enDocs);
for (const m of enText.matchAll(/\{(\w+)\}/g)) if (m[1] !== 'date' && !(m[1] in en)) say('docs use', m[1]);
for (const m of enText.matchAll(/\]\((\w+)\)/g)) if (!LINKS.includes(m[1])) say('docs link to', m[1]);
for (const l of files) {
  let d; try { d = page(l); } catch (e) { say(l, 'documents:', e.message.slice(0, 120)); continue; }
  const x = diff(shape(enDocs), shape(d)); if (x) say(l, 'documents differ', x);
  const all = (v) => (typeof v === 'string' ? [v] : Object.values(v).flatMap(all)), a = all(enDocs), b = all(d);
  if (l !== 'en') { const same = a.filter((s, i) => s === b[i] && s.length > 40 && !/^(localStorage|IndexedDB)/.test(s)); if (same.length) say(l, 'documents untranslated', same.length, same[0].slice(0, 50)); }
}
// The guides: the same shape in every language that has them.
const guide = (l) => JSON.parse(readFileSync(`src/guides/${l}.json`, 'utf8')), enGuides = guide('en'), guideText = JSON.stringify(enGuides);
for (const m of guideText.matchAll(/\{(\w+)\}/g)) if (!(m[1] in en)) say('guides use', m[1]);
for (const m of guideText.matchAll(/\]\((\w+)\)/g)) if (!LINKS.includes(m[1])) say('guides link to', m[1]);
for (const f of readdirSync('src/guides')) { const l = f.replace('.json', ''), x = files.includes(l) ? diff(shape(enGuides), shape(guide(l))) : 'unknown language'; if (x) say(l, 'guides differ', x); }
const src = readdirSync('src/ui').filter((f) => /tsx?$/.test(f)).map((f) => readFileSync('src/ui/' + f, 'utf8')).join('\n');
for (const m of src.matchAll(/\bt\('([a-zA-Z0-9_]+)'(?!\s*\+)/g)) if (!(m[1] in en)) say('code uses', m[1]);
const listed = Object.keys(((s) => { const o = {}; for (const m of s.matchAll(/(?:'([a-zA-Z-]+)'|\b([a-z]+)): '/g)) o[m[1] || m[2]] = 1; return o; })(src.slice(src.indexOf('LANGS:'), src.indexOf('isRtl'))));
for (const l of listed) if (!files.includes(l)) say('no file for', l);
for (const l of files) if (!listed.includes(l)) say('not in menu', l);
// bytes.ts holds the replacements, so it may name them.
const old = [/\.flat\(/, /flatMap/, /replaceAll\(/, /fromEntries/, /structuredClone/, /randomUUID/, /ResizeObserver/, /\.at\(/, /\?\?=/, /allSettled/, /matchAll\(/, /\.arrayBuffer\(\)/, /\(\?<[=!]/];
for (const d of ['src/ui', 'src/core']) for (const f of readdirSync(d).filter((f) => /tsx?$/.test(f))) { const s = readFileSync(`${d}/${f}`, 'utf8'); for (const r of old) if (f !== 'bytes.ts' && r.test(s)) console.log('old browsers:', d + '/' + f, String(r)); }
{ const listed = /GUIDES = \[([^\]]+)\]/.exec(src)[1].match(/[\w-]+/g), have = Object.keys(enGuides).filter((k) => k !== 'ui'); if (listed.join() !== have.join()) say('GUIDES in doc.tsx differs from src/guides', have.join()); }
console.log(`${files.length} languages, ${Object.keys(en).length} keys, ${bad} problems`);
process.exit(bad ? 1 : 0);
