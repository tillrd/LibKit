#!/usr/bin/env node
// Command line version. It uses the same core as the browser app and never writes over an existing file.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import initSqlJs from 'sql.js/dist/sql-wasm.js';

const HELP = `libkit <command> <file.jwlibrary> [options]

  info    <file>                                 what is inside
  check   <file>                                 look for problems, exit code 1 when there are any
  repair  <file> -o <new file>                   fix everything that is safe to fix
  export  <file> -o <file> [--kind notes|marks|bookmarks|fields] [--format csv|json|md|txt|html|docx|obsidian]
  merge   <file> <other>... -o <new file> [--policy newest|mine|theirs|both]
  sql     <file> "<query>" [-o <new file>]       read, or change and save
  lock    <file> -o <new file>                   encrypt, password from BACKUP_PASSWORD
  unlock  <file> -o <new file>                   decrypt, password from BACKUP_PASSWORD
  anonymous <file> -o <new file>                 copy without your words

The original file is never changed.`;

const die = (m) => { console.error(m); process.exit(2); };
const args = process.argv.slice(2), opt = {}, rest = [];
for (let i = 0; i < args.length; i++) {
  const m = /^(-o|--out|--kind|--format|--policy)$/.exec(args[i]);
  if (m) opt[m[1] === '-o' ? 'out' : m[1].slice(2)] = args[++i];
  else if (/^-/.test(args[i])) die(`Unknown option ${args[i]}\n\n${HELP}`);
  else rest.push(args[i]);
}
const [cmd, file, ...more] = rest;
if (!cmd || cmd === 'help' || !file) { console.log(HELP); process.exit(cmd && cmd !== 'help' ? 2 : 0); }
if (!existsSync(new URL('./core.mjs', import.meta.url))) die('Run "npm run engine" first.');
if (['repair', 'export', 'merge', 'lock', 'unlock', 'anonymous'].includes(cmd) && !opt.out) die('Add -o <new file>');
if (opt.out && existsSync(opt.out)) die(`${opt.out} already exists. Choose another name.`);

const { Studio } = await import('./core.mjs');
const texts = JSON.parse(readFileSync(new URL('../src/i18n/en.json', import.meta.url), 'utf8'));
const s = new Studio(await initSqlJs()), password = process.env.BACKUP_PASSWORD, load = (f) => new Blob([readFileSync(f)]);
const write = async (r) => { writeFileSync(opt.out, Buffer.from(await r.blob.arrayBuffer()), { flag: 'wx' }); console.log(`Saved ${opt.out}`); };
const RUN = {
  info: async (i) => console.log(JSON.stringify({ ...i, date: new Date(i.date).toISOString() }, null, 2)),
  check: async () => {
    const r = await s.call('check');
    for (const c of r.checks) console.log(`${c.level.padEnd(5)} ${texts['chk_' + c.id]}: ${c.count}`);
    console.log(r.ok ? 'The file is fine.' : 'Problems found.');
    process.exitCode = r.ok ? 0 : 1;
  },
  repair: async () => { const [n] = await s.call('script', { steps: [{ type: 'repair' }] }); console.log(`Fixed: ${n}`); await write(await s.call('save')); },
  export: async () => write(await s.call('export', { kind: opt.kind || 'notes', format: opt.format || 'csv', filter: {}, books: texts.books, names: [0, 1, 2, 3, 4, 5, 6].map((c) => texts['color' + c]), title: basename(file) })),
  merge: async () => {
    if (!more.length) die('Add at least one more file to merge.');
    for (const f of more) {
      const id = await s.call('otherOpen', { file: load(f), name: basename(f), password }), r = await s.call('take', { id, policy: opt.policy || 'newest', filter: {} });
      console.log(`${basename(f)}: added ${r.added}, updated ${r.updated}, skipped ${r.skipped}`);
      await s.call('otherClose', { id });
    }
    await write(await s.call('save'));
  },
  sql: async () => {
    if (!more[0]) die('Add a query.');
    const r = await s.call('sql', { sql: more[0], max: 1e6 }), line = (v) => (v == null ? '' : String(v).replace(/[\t\r\n]+/g, ' '));
    if (r.columns.length) { console.log(r.columns.join('\t')); for (const x of r.rows) console.log(x.map(line).join('\t')); } else console.log(`Rows changed: ${r.changed}`);
    if (opt.out) await write(await s.call('save')); else if (r.changed) console.log('Nothing was saved. Add -o <new file> to keep the change.');
  },
  lock: async () => { if (!password || password.length < 8) die('Set BACKUP_PASSWORD to at least 8 characters.'); await write(await s.call('save', { password })); },
  unlock: async () => write(await s.call('save')),
  anonymous: async () => write(await s.call('anonymous')),
};
if (!RUN[cmd]) die(HELP);
try { await RUN[cmd](await s.call('open', { file: load(file), name: basename(file), password })); } catch (e) { die(texts['err_' + e.code] || String(e.info || e.message)); }
