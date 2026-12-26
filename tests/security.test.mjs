// Hostile files: what a backup from a stranger could try, and the local preview server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Studio, Db, readZip, entryBytes, writeZip, makeEntry, link } from '../cli/core.mjs';
import { SQL, open, reopen, dump } from './helpers.mjs';

const code = (c) => (e) => e.code === c;
const utf8 = (s) => new TextEncoder().encode(s), json = async (e) => JSON.parse(new TextDecoder().decode(await entryBytes(e)));
/** A valid backup changed by hand: SQL for its database, extra files and another database name. */
async function hostile(sql, { dbName = 'userData.db', extra = [], manifest = {} } = {}) {
  const z = await readZip((await (await open()).call('save')).blob), db = new Db(SQL, await entryBytes(z.find((e) => e.name === 'userData.db')), false);
  if (sql) db.raw.exec(sql);
  const bytes = db.snapshot(), m = await json(z.find((e) => e.name === 'manifest.json')); db.close();
  Object.assign(m, manifest); m.userDataBackup.databaseName = dbName;
  return writeZip([makeEntry(dbName, bytes), makeEntry('manifest.json', utf8(JSON.stringify(m))), ...z.filter((e) => !/userData|manifest/.test(e.name)), ...extra]);
}
const load = async (file) => { const s = new Studio(SQL); await s.call('open', { file, name: 'x' }); return s; };
const MEDIA = (path) => `UPDATE PlaylistItem SET Label=Label||' new',ThumbnailFilePath=NULL; UPDATE IndependentMedia SET FilePath='${path}',Hash='other' WHERE IndependentMediaId=(SELECT IndependentMediaId FROM PlaylistItemIndependentMediaMap LIMIT 1)`;

test('files cannot replace the database or leave the folder', async () => {
  const file = makeEntry('userData.db', utf8('fake'));
  await assert.rejects(load(await hostile('', { extra: [file] })), code('damagedZip'));
  await assert.rejects(load(await hostile(MEDIA('userData.db'), { dbName: 'x.db', extra: [file] })), code('damagedZip'));
  await assert.rejects(load(await hostile('', { extra: [makeEntry('Manifest.json', utf8('{}'))] })), code('damagedZip'));
  for (const n of ['../a.txt', 'a/../../b', '/etc/x', 'C:\\x', '..\\x', 'a\0b']) await assert.rejects(load(await hostile('', { extra: [makeEntry(n, utf8('x'))] })), code('damagedZip'), n);
  await assert.rejects(load(await hostile(MEDIA('../../evil.txt'))), code('badDatabase'));
  await assert.rejects(load(await hostile('', { dbName: '../x.db' })), code('damagedZip'));
  await assert.rejects(load(await hostile('', { dbName: 'a/x.db' })), code('badManifest'));
});

test('merged media named like the database of this backup gets another name', async () => {
  const s = await load(await hostile('', { dbName: 'main.db' }));
  await s.call('otherOpen', { file: await hostile(MEDIA('main.db'), { extra: [makeEntry('main.db', utf8('fake'))] }), name: 'o' });
  await s.call('mergeAll');
  const r = await s.call('save'), names = (await readZip(r.blob)).map((e) => e.name);
  assert.equal(names.filter((n) => n === 'main.db').length, 1); assert.equal(new Set(names).size, names.length);
  assert.equal(dump(await reopen(r)), dump(s));
});

test('triggers hidden in a backup do not run, the usual ones stay', async () => {
  const usual = (await open()).b.db.col("SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY 1");
  assert.ok(usual.length > 20);
  const s = await open(), file = await hostile(`DELETE FROM TagMap; DELETE FROM Note; UPDATE LastModified SET LastModified='2090-01-01T00:00:00Z';
    CREATE TRIGGER "a""b" BEFORE INSERT ON Note BEGIN SELECT RAISE(IGNORE); END;
    CREATE TRIGGER TR_Update_LastModified_X AFTER INSERT ON Note BEGIN UPDATE LastModified SET LastModified = strftime('%Y', 'now'); DELETE FROM Note; END`);
  await s.call('otherOpen', { file, name: 'o' }); await s.call('main', {}); await s.call('mergeAll');
  assert.equal((await s.call('counts')).notes, 4);
  assert.deepEqual(s.b.db.col("SELECT name FROM main.sqlite_master WHERE type='trigger' ORDER BY 1"), usual);
  await assert.rejects(load(await hostile('ALTER TABLE Note RENAME TO n; CREATE TABLE Note(NoteId INTEGER PRIMARY KEY, Guid TEXT UNIQUE ON CONFLICT IGNORE)')), code('badDatabase'));
});

test('the copy without words has no words in any script, table or field', async () => {
  const s = await load(await hostile("CREATE TABLE Extra(x); INSERT INTO Extra VALUES('private words'); ALTER TABLE Note ADD COLUMN Memo TEXT; UPDATE Note SET Memo='private words'", { manifest: { owner: 'private words' } }));
  await s.call('noteCreate', { title: 'हिन्दी में', content: 'தமிழ் שָׁלוֹם' });
  const r = await s.call('anonymous'), z = await readZip(r.blob), t = await reopen(r);
  for (const e of z.filter((x) => /\.db$|\.json$/.test(x.name))) assert.ok(!Buffer.from(await entryBytes(e)).includes('private'), e.name);
  assert.ok(!t.b.db.tables().includes('Extra'));
  for (const w of t.b.db.col("SELECT ifnull(Title,'')||ifnull(Content,'') FROM Note")) assert.doesNotMatch(w, /[^x\P{L}]|\p{M}|\p{N}/u);
});

test('no draft is made of a file with a password', async () => {
  const s = await open(), locked = (await s.call('save', { password: 'long password' })).blob, t = new Studio(SQL);
  assert.ok(await s.call('draft'));
  await t.call('open', { file: locked, name: 'l', password: 'long password' }); assert.equal(await t.call('draft'), null);
  await s.call('otherOpen', { file: locked, name: 'l', password: 'long password' }); assert.equal(await s.call('draft'), null);
  await t.call('demo', { text: { notes: [], tags: ['a', 'b'], playlist: 'p', items: ['a', 'b'] } }); assert.ok(await t.call('draft'));
  await assert.rejects(t.call('open', { file: locked.slice(0, 30), name: 'l', password: 'long password' }), code('damagedZip'));
});

test('declared sizes are checked before unpacking', async () => {
  const e = makeEntry('a', new Uint8Array(5000));
  await assert.rejects(entryBytes({ ...e, size: 5e9 }), code('tooBig')); await assert.rejects(entryBytes({ ...e, size: 5e8 }), code('damagedZip'));
  await assert.rejects(load(writeZip([makeEntry('manifest.json', new Uint8Array(5e6))])), code('badManifest'));
});

test('text in number columns cannot change a link', () => {
  const l = link({ doc: '1&x=y) [click](https://evil.example', lang: 0 }); assert.equal(l, '');
  assert.match(link({ doc: 123, btype: 1, block: '4&x', lang: 0 }), /&docid=123$/);
  assert.match(link({ book: 1, chapter: 2, btype: 2, block: 3, lang: 0 }), /&bible=01002003$/);
});

test('the preview server stays inside its folder and survives bad addresses', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bs-')), port = 4397; mkdirSync(join(dir, 'out')); writeFileSync(join(dir, 'out', 'index.html'), 'home'); writeFileSync(join(dir, 'secret.txt'), 'SECRET');
  const srv = spawn(process.execPath, ['scripts/serve.mjs', join(dir, 'out'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise((r) => srv.stdout.once('data', r));
    const get = (p) => new Promise((ok, no) => { let s = ''; const c = connect(port, '127.0.0.1', () => c.write(`GET ${p} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)); c.on('data', (d) => { s += d; }).on('end', () => ok(s)).on('error', no); });
    for (const p of ['http://a/../../../secret.txt', '/../secret.txt', '/%2e%2e/secret.txt', '/%', '/%00']) { const r = await get(p); assert.doesNotMatch(r, /SECRET/); assert.match(r, /^HTTP\/1\.1 40[04]/, p); }
    assert.match(await get('/'), /200 OK[\s\S]*home/);
  } finally { srv.kill(); }
});
