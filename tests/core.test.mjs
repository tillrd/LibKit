import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Studio, readZip, entryBytes, sha256js, parseCsv, writeZip, makeEntry } from '../cli/core.mjs';
import { SQL, TEXT, open, reopen, dump, toSchema16 } from './helpers.mjs';

const code = (c) => (e) => e.code === c;
const ids = (s, kind = 'notes', filter = {}) => s.call('ids', { kind, filter });

test('sha256 fallback equals the system one', () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 1000, 12345]) { const b = new Uint8Array(n).map((_, i) => i * 7); assert.equal(sha256js(b), createHash('sha256').update(b).digest('hex')); }
});

test('exported file is a valid zip with a correct hash and intact data', async () => {
  const s = await open(), before = dump(s), r = await s.call('save');
  const dir = mkdtempSync(join(tmpdir(), 'bs-')), f = join(dir, 'x.zip');
  writeFileSync(f, Buffer.from(await r.blob.arrayBuffer()));
  execFileSync('unzip', ['-tq', f]);
  const db = execFileSync('unzip', ['-p', f, 'userData.db'], { maxBuffer: 1e9 });
  const m = JSON.parse(execFileSync('unzip', ['-p', f, 'manifest.json']));
  assert.equal(m.userDataBackup.hash, createHash('sha256').update(db).digest('hex'));
  assert.equal(m.name, r.name);
  const again = await reopen(r);
  assert.equal(dump(again), before);
  assert.equal(again.b.schema, 14);
  assert.ok(!db.includes('_undo'), 'undo log must not reach the file');
});

test('every edit can be undone and redone exactly', async () => {
  const s = await open(), start = dump(s), n = await ids(s), m = await ids(s, 'marks'), tags = await ids(s, 'tags');
  const lists = s.b.db.col('SELECT TagId FROM Tag WHERE Type=2'), items = await s.call('playlist', { id: lists[0] });
  const bm = await ids(s, 'bookmarks');
  const steps = [
    ['noteSave', { id: n[0], title: "O'Neil \"x\"", content: 'line\nline' }], ['noteCreate', { title: 'New', content: 'c', tags: [tags[1]] }],
    ['notesTag', { filter: {}, create: 'Bulk' }], ['notesTag', { filter: {}, remove: [tags[1]] }], ['replace', { filter: {}, find: 'day', with: 'week' }],
    ['notesMerge', { ids: n.slice(0, 2) }], ['marksColor', { filter: { color: 1 }, color: 4 }], ['marksDelete', { ids: m.slice(0, 7) }],
    ['bookmarkSave', { id: bm[0], title: 'T', slot: 1 }], ['bookmarksDelete', { ids: [bm[1]] }], ['tagRename', { id: tags[1], name: 'Study' }],
    ['itemMove', { tag: lists[0], map: items[0].map, to: 1 }], ['itemSave', { id: items[0].id, label: 'L', trimStart: 1, trimEnd: null, endAction: 2 }], ['itemDelete', { tag: lists[0], ids: [items[1].id] }],
    ['tagsDelete', { ids: [lists[0]] }], ['notesDelete', { filter: {}, except: [n[3]] }], ['sql', { sql: "UPDATE Note SET Title='z'" }],
  ];
  const seen = [start];
  for (const [op, a] of steps) { await s.call(op, a); seen.push(dump(s)); assert.deepEqual(s.b.db.all('PRAGMA foreign_key_check'), [], op); }
  const total = s.b.db.steps;
  let back = 0; while (await s.call('undo')) back++;
  assert.equal(back, total); assert.equal(dump(s), start);
  while (await s.call('redo'));
  assert.equal(dump(s), seen[seen.length - 1]);
});

test('search ignores case and accents in every script', async () => {
  const s = await open();
  assert.equal((await ids(s, 'notes', { q: 'УТРЕННЯЯ' })).length, 1);
  assert.equal((await ids(s, 'notes', { q: 'cafe resume' })).length, 1);
  assert.equal((await ids(s, 'notes', { only: 'untagged' })).length, 1);
});

test('changes list and selective revert', async () => {
  const s = await open(), start = dump(s), n = await ids(s);
  assert.equal((await s.call('changes', {})).all, 0);
  await s.call('noteSave', { id: n[0], content: 'edited' }); await s.call('notesDelete', { ids: [n[1]] }); await s.call('noteCreate', { title: 'added' });
  await s.call('marksDelete', { ids: (await ids(s, 'marks')).slice(0, 3) }); await s.call('bookmarksDelete', { filter: {} });
  const lists = s.b.db.col('SELECT TagId FROM Tag WHERE Type=2'); await s.call('tagsDelete', { ids: lists });
  const c = await s.call('changes', {});
  assert.equal(c.states.here, 1); assert.ok(c.states.there >= 7);
  const one = c.rows.find((x) => x.kind === 'note' && x.state === 'there');
  await s.call('revert', { pick: [one.i] });
  assert.equal((await ids(s)).length, 5);
  await s.call('revert', {});
  assert.equal((await s.call('changes', {})).all, 0);
  assert.equal(JSON.parse(dump(s)).BlockRange.length, JSON.parse(start).BlockRange.length);
  assert.deepEqual(s.b.db.all('PRAGMA foreign_key_check'), []);
  await reopen(await s.call('save'));
});

for (const schema of [14, 16]) test(`merge policies with a schema ${schema} file`, async () => {
  const a = await open(), saved = await a.call('save');
  const b = await reopen(saved), n = await ids(b);
  b.b.db.run("UPDATE Note SET Content='newer text',LastModified='2099-01-01T00:00:00+0000' WHERE NoteId=?", [n[0]]);
  b.b.db.run("UPDATE Note SET Content='older text',LastModified='2001-01-01T00:00:00Z' WHERE NoteId=?", [n[1]]);
  await b.call('noteCreate', { title: 'Only there', content: 'x' }); await b.call('notesTag', { ids: [n[0]], create: 'There' });
  let file = (await b.call('save')).blob; if (schema === 16) file = await toSchema16(file);
  const run = async (policy) => { const s = await reopen(saved); const id = await s.call('otherOpen', { file, name: 'b' }); const r = await s.call('take', { id, policy }); assert.deepEqual(s.b.db.all('PRAGMA foreign_key_check'), []); const c = s.b.db.all('SELECT Content c FROM Note').map((x) => x.c); await reopen(await s.call('save')); return { s, r, c, id }; };
  const newest = await run('newest'); assert.ok(newest.c.includes('newer text') && !newest.c.includes('older text')); assert.equal(newest.c.length, 5);
  const theirs = await run('theirs'); assert.ok(theirs.c.includes('newer text') && theirs.c.includes('older text'));
  const mine = await run('mine'); assert.ok(!mine.c.includes('newer text')); assert.equal(mine.c.length, 5);
  const both = await run('both'); assert.equal(both.c.length, 7);
  assert.equal((await theirs.s.call('compare', { id: theirs.id })).states.there, 0);
  const v = await mine.s.call('note', { id: n[0] }); assert.equal(v.versions[0].content, 'newer text');
});

test('joint merge: a note updated by two backups is counted once', async () => {
  const saved = await (await open()).call('save'), l = [];
  for (const year of [2030, 2040, 2050]) { const d = await reopen(saved), n = (await ids(d, 'notes', { sort: 'created' }))[0]; d.b.db.run('UPDATE Note SET Content=?,LastModified=? WHERE NoteId=?', ['t' + year, year + '-01-01T00:00:00Z', n]); l.push(await d.call('save')); }
  const s = await reopen(l[0]); await addAll(s, [l[1], l[2]]);
  // The older file has the later change date, so it goes first and is then replaced.
  s.others[0].b.db.raw.exec("UPDATE LastModified SET LastModified='2090-01-01T00:00:00Z'");
  const r = await s.call('mergeAll'); assert.equal(r.updated, 1); assert.equal(r.clashes, 1);
});

/** Three devices that started from the same backup. */
async function devices() {
  const saved = await (await open()).call('save'), all = [];
  for (const [i, year] of [[0, 2030], [1, 2050], [2, 2040]]) {
    const d = await reopen(saved), n = await ids(d, 'notes', { sort: 'created' });
    d.b.db.run('UPDATE Note SET Content=?,LastModified=? WHERE NoteId=?', ['text ' + i, `${year}-01-01T00:00:00Z`, n[0]]);
    d.b.db.run('INSERT INTO InputField SELECT LocationId,\'q\',? FROM Location ORDER BY LocationId LIMIT 1', ['answer ' + i]);
    await d.call('noteCreate', { title: 'Only on ' + i });
    d.b.manifest.userDataBackup.deviceName = 'Device ' + i;
    all.push(await d.call('save'));
  }
  return all;
}
const addAll = async (s, l) => { for (const x of l) await s.call('otherOpen', { file: x.blob, name: x.name }); };

test('joint merge of three backups is one undo step and lists different texts', async () => {
  const [a, b, c] = await devices(), s = await reopen(a), start = dump(s);
  await addAll(s, [b, c]);
  const r = await s.call('mergeAll');
  assert.equal(r.files, 2); assert.equal(r.clashes, 2); assert.equal(s.state().steps, 1);
  assert.deepEqual(s.b.db.all('PRAGMA foreign_key_check'), []);
  assert.deepEqual(s.b.db.col("SELECT Title FROM Note WHERE Title LIKE 'Only on%' ORDER BY 1"), ['Only on 0', 'Only on 1', 'Only on 2']);
  const full = await s.call('mergeReport', {}), note = full.rows.find((x) => x.kind === 'notes'), field = full.rows.find((x) => x.kind === 'fields');
  assert.deepEqual(note.versions.map((v) => [v.text, v.from, v.on]), [['text 1', 'Device 1', true], ['text 0', 'Device 0', false], ['text 2', 'Device 2', false]]);
  assert.deepEqual(field.versions.map((v) => [v.text, v.on]), [['answer 0', true], ['answer 1', false], ['answer 2', false]]);
  // Another version can be chosen, and the whole merge still goes back at once.
  await s.call('noteSave', { id: note.id, title: note.versions[2].title, content: 'text 2' });
  const next = await s.call('mergeReport', {});
  assert.equal(next.after, 1); assert.deepEqual(next.rows.find((x) => x.kind === 'notes').versions.map((v) => v.on), [false, false, true]);
  const merged = dump(s);
  assert.equal(await s.call('mergeUndo'), 2); assert.equal(dump(s), start); assert.equal(await s.call('mergeReport', {}), null);
  await s.call('redo'); await s.call('redo'); assert.equal(dump(s), merged);
  await reopen(await s.call('save'));
});

test('joint merge: the plain undo hides the result, redo shows it again', async () => {
  const [a, b] = await devices(), s = await reopen(a); await addAll(s, [b]);
  await s.call('mergeAll'); await s.call('undo'); assert.equal(await s.call('mergeReport', {}), null);
  await s.call('redo'); assert.equal((await s.call('mergeReport', {})).clashes, 2);
});

test('joint merge: an error in the middle leaves nothing behind', async () => {
  const [a, b, c] = await devices(), s = await reopen(a); await addAll(s, [b, c]); await s.call('noteCreate', { title: 'Before' });
  const start = dump(s), late = s.others.slice().sort((x, y) => x.b.date - y.b.date)[0];
  late.b.db.raw.exec('ALTER TABLE BlockRange RENAME TO Lost');
  s.others.forEach((o) => { if (o !== late) o.b.db.raw.exec("UPDATE LastModified SET LastModified='2090-01-01T00:00:00Z'"); });
  await assert.rejects(s.call('mergeAll'));
  assert.equal(dump(s), start); assert.equal(s.state().steps, 1); assert.equal(s.state().redo, null); assert.equal(await s.call('mergeReport', {}), null);
  await s.call('undo'); await reopen(await s.call('save'));
});

test('joint merge: an empty newer text is listed so that nothing is lost silently', async () => {
  const saved = await (await open()).call('save'), d = await reopen(saved), n = (await ids(d))[0];
  const old = (await d.call('rows', { kind: 'notes', ids: [n] }))[0];
  d.b.db.run("UPDATE Note SET Title='',Content='',LastModified='2050-01-01T00:00:00Z' WHERE NoteId=?", [n]);
  const s = await reopen(saved); await addAll(s, [await d.call('save')]);
  assert.equal((await s.call('mergeAll')).clashes, 1);
  assert.deepEqual((await s.call('mergeReport', {})).rows[0].versions.map((v) => [v.text, v.on]), [['', true], [old.content || '', false]]);
});

test('main copy: newest format first, then newest date, only before edits', async () => {
  const [a, b, c] = await devices(), s = await reopen(a);
  await addAll(s, [b, { blob: await toSchema16(c.blob), name: 'new format' }]);
  assert.equal((await s.call('main', {})).schema, 16); assert.equal(s.b.fileName, 'new format');
  const x = await s.call('others'); assert.equal(x.list.length, 2);
  await s.call('main', { id: x.list.find((o) => o.device === 'Device 0').id }); assert.equal(s.b.device, 'Device 0');
  await s.call('main', {}); // back to a file that was the main one before
  await s.call('mergeAll'); await s.call('undo'); await s.call('redo');
  assert.equal((await reopen(await s.call('save'))).b.schema, 16);
  await assert.rejects(s.call('main', {}), code('mainEdited'));
});

test('switching between backups: each keeps its edits, undo steps and merge report', async () => {
  const [a, b] = await devices(), s = await reopen(a), other = async (n) => (await s.call('others')).list.find((o) => o.device === n), to = async (n) => s.call('main', { id: (await other(n)).id });
  const titles = () => s.b.db.col("SELECT Title FROM Note WHERE Title LIKE 'Mine%' ORDER BY 1"), first = s.b.device;
  await addAll(s, [b]); const second = (await s.call('others')).list[0].device;
  await s.call('mergeAll'); await s.call('noteCreate', { title: 'Mine 1' }); await s.call('noteCreate', { title: 'Mine 2' }); await s.call('undo');
  let was = s.state(); assert.equal(was.steps, 2); assert.equal(was.lost, 2); assert.equal(was.rest, 0);
  await to(second); assert.deepEqual(titles(), []); assert.ok(s.state().rev > was.rev); assert.deepEqual([s.state().steps, s.state().lost, s.state().rest, s.state().undo], [0, 0, 2, null]);
  assert.equal(await s.call('mergeReport', {}), null); assert.equal((await other(first)).lost, 2); assert.equal((await other(first)).same, '');
  await s.call('noteCreate', { title: 'Mine 3' }); was = s.state();
  await to(first); assert.deepEqual(titles(), ['Mine 1']); assert.ok(s.state().rev > was.rev); assert.ok(await s.call('mergeReport', {})); assert.deepEqual([s.state().steps, s.state().rest], [2, 1]);
  await s.call('redo'); assert.deepEqual(titles(), ['Mine 1', 'Mine 2']); await s.call('undo'); await s.call('undo'); assert.deepEqual(titles(), []);
  // What has been written to a file is not lost, also after switching away and back
  await s.call('noteCreate', { title: 'Mine 4' }); await s.call('kept'); assert.equal(s.state().lost, 0); assert.equal(s.state().steps, 2);
  await to(second); assert.deepEqual(titles(), ['Mine 3']); assert.equal(s.state().rest, 0); await to(first); assert.equal(s.state().lost, 0);
  await s.call('noteCreate', { title: 'Mine 5' }); assert.equal(s.state().lost, 3);
  await reopen(await s.call('save'));
});

test('switching keeps the number of edits that came from a draft', async () => {
  const [a, b] = await devices(), s = await reopen(a); await s.call('noteCreate', { title: 'Mine' });
  const d = s.do_draft(), r = new Studio(SQL); await r.call('resume', d); assert.equal(r.state().steps, 1);
  await addAll(r, [b]); await r.call('main', { id: (await r.call('others')).list[0].id }); assert.deepEqual([r.state().steps, r.state().rest], [0, 1]);
  await r.call('main', { id: (await r.call('others')).list[0].id }); assert.deepEqual([r.state().steps, r.state().lost, r.state().rest], [1, 1, 0]);
});

test('the same backup added twice is pointed out', async () => {
  const [a, b] = await devices(), s = await reopen(a);
  await addAll(s, [b, { ...b, name: 'copy' }, a]);
  assert.equal((await s.call('others')).list.filter((o) => o.same).length, 2);
  await s.call('noteCreate', { title: 'x' }); assert.equal((await s.call('others')).list.filter((o) => o.same).length, 1);
});

test('merging a schema 16 main file with a schema 14 one', async () => {
  const a = await open(), old = await a.call('save'), s = new Studio(SQL);
  await s.call('open', { file: await toSchema16(old.blob), name: '16' });
  await s.call('notesDelete', { filter: {} }); await s.call('marksDelete', { filter: {} });
  const id = await s.call('otherOpen', { file: old.blob, name: '14' }), r = await s.call('take', { id, policy: 'newest' });
  assert.equal(r.added, 4 + 40); assert.equal((await reopen(await s.call('save'))).b.schema, 16);
});

test('merging unrelated backups never overlaps highlights and carries media', async () => {
  const a = await open(), b = await open();
  const id = await a.call('otherOpen', { file: (await b.call('save')).blob, name: 'b' });
  await a.call('take', { id, policy: 'newest' });
  assert.equal(a.b.db.val('SELECT count(*) FROM BlockRange x JOIN UserMark u ON u.UserMarkId=x.UserMarkId JOIN UserMark v ON v.LocationId=u.LocationId AND v.UserMarkId>u.UserMarkId JOIN BlockRange y ON y.UserMarkId=v.UserMarkId WHERE x.Identifier=y.Identifier AND x.StartToken<=y.EndToken AND x.EndToken>=y.StartToken'),
    b.b.db.val('SELECT count(*) FROM BlockRange x JOIN UserMark u ON u.UserMarkId=x.UserMarkId JOIN UserMark v ON v.LocationId=u.LocationId AND v.UserMarkId>u.UserMarkId JOIN BlockRange y ON y.UserMarkId=v.UserMarkId WHERE x.Identifier=y.Identifier AND x.StartToken<=y.EndToken AND x.EndToken>=y.StartToken'));
  const r = await reopen(await a.call('save'));
  assert.deepEqual((await r.call('check')).checks.filter((c) => c.level === 'error' || c.id === 'missingFiles'), []);
});

test('repair fixes broken links and duplicates', async () => {
  const s = await open(), db = s.b.db;
  db.raw.exec(`INSERT INTO BlockRange VALUES(9001,2,1,1,2,77777); INSERT INTO TagMap(NoteId,TagId,Position) VALUES(8888,2,500); INSERT INTO Location(KeySymbol,Type,DocumentId) VALUES('zz',0,5);
    INSERT INTO UserMark SELECT 9002,ColorIndex,LocationId,0,'DUP',1 FROM UserMark WHERE UserMarkId=1; INSERT INTO BlockRange SELECT 9003,BlockType,Identifier,StartToken,EndToken,9002 FROM BlockRange WHERE UserMarkId=1;
    INSERT INTO Note(Guid,Title,Content,UserMarkId,LocationId,BlockType,BlockIdentifier) SELECT 'N2','On duplicate','',9002,LocationId,2,1 FROM UserMark WHERE UserMarkId=9002;
    INSERT INTO UserMark VALUES(9004,1,1,0,'EMPTY',1); INSERT INTO Tag(Type,Name) VALUES(1,'Unused')`);
  await assert.rejects(s.call('save'), code('brokenLinks'));
  const c = await s.call('check'), got = c.checks.map((x) => x.id);
  for (const w of ['lostRanges', 'lostTagLinks', 'dupMarks', 'emptyMarks', 'unusedPlaces', 'unusedTags']) assert.ok(got.includes(w), w);
  await s.call('fix', { ids: got });
  assert.equal(db.val("SELECT UserMarkId FROM Note WHERE Guid='N2'"), 1);
  assert.deepEqual((await s.call('check')).checks, []);
  await reopen(await s.call('save'));
});

test('readable exports and re-import', async () => {
  const s = await open(), books = Array.from({ length: 66 }, (_, i) => 'Book' + (i + 1)), names = ['g', 'y', 'gr', 'b', 'r', 'o', 'p'];
  const n = await ids(s); await s.call('noteSave', { id: n[0], title: '=SUM(1)', content: 'a,"b"\nc;d' });
  for (const format of ['csv', 'json', 'md', 'txt', 'html', 'docx', 'obsidian']) for (const kind of ['notes', 'marks', 'bookmarks', 'fields']) assert.ok((await s.call('export', { kind, format, filter: {}, books, names, title: 'T' })).blob.size > (kind === 'fields' ? -1 : 0));
  const csv = await s.call('export', { kind: 'notes', format: 'csv', filter: {}, books, names, title: 'T' }), text = await csv.blob.text();
  assert.ok(text.includes("'=SUM(1)"));
  const e = await open(); await e.call('notesDelete', { filter: {} });
  assert.equal((await e.call('importRead', { files: [{ name: 'n.csv', file: csv.blob }] })).total, 4);
  assert.deepEqual(await e.call('importRun', {}), { added: 4, updated: 0, skipped: 0 });
  assert.equal(e.b.db.val("SELECT Content FROM Note WHERE Title='=SUM(1)'"), 'a,"b"\nc;d');
  await e.call('importRead', { files: [{ name: 'n.csv', file: csv.blob }] }); assert.equal((await e.call('importRun', {})).skipped, 4);
  const z = await readZip((await s.call('export', { kind: 'notes', format: 'obsidian', filter: {}, books, names, title: 'T' })).blob); assert.equal(z.length, 4);
  await e.call('importRead', { files: [{ name: z[0].name, file: new Blob([await entryBytes(z[0])]) }] }); assert.equal((await e.call('importRun', { tag: 'Imported' })).skipped, 1);
  const dir = mkdtempSync(join(tmpdir(), 'bs-')); writeFileSync(join(dir, 'a.docx'), Buffer.from(await (await s.call('export', { kind: 'notes', format: 'docx', filter: {}, books, names, title: 'T' })).blob.arrayBuffer()));
  if (process.platform === 'darwin') assert.match(execFileSync('textutil', ['-convert', 'txt', '-stdout', join(dir, 'a.docx')], { encoding: 'utf8' }), /Утренняя мысль|SUM/);
  assert.deepEqual(parseCsv('a;b\r\n"x;1";"y ""q"""'), [['a', 'b'], ['x;1', 'y "q"']]);
});

test('password copy and anonymous copy', async () => {
  const s = await open(), l = await s.call('save', { password: 'пароль 1' });
  assert.ok(!(Buffer.from(await l.blob.arrayBuffer()).includes('userData.db')));
  const t = new Studio(SQL);
  await assert.rejects(t.call('open', { file: l.blob, name: 'x' }), code('locked')); await assert.rejects(t.call('open', { file: l.blob, name: 'x', password: 'no' }), code('badPassword'));
  await t.call('open', { file: l.blob, name: 'x', password: 'пароль 1' }); assert.equal(dump(t), dump(s));
  const a = await s.call('anonymous'), z = await readZip(a.blob), db = Buffer.from(await entryBytes(z.find((e) => e.name === 'userData.db')));
  for (const w of ['Утренняя', 'Patience', 'Study', 'Weekend', 'Sunrise', 'Psalm']) assert.ok(!db.includes(w), w);
  await reopen(a);
});

test('playlist files, drafts, scripts, language change, similar notes', async () => {
  const s = await open(), list = s.b.db.val('SELECT TagId FROM Tag WHERE Type=2'), data = new Uint8Array(5000).fill(9);
  const id = await s.call('itemAdd', { tag: list, name: 'photo.jpg', mime: 'image/jpeg', data, ticks: 40000000, thumb: new Uint8Array([1, 2, 3]) });
  await s.call('itemMedia', { id, name: 'c.jpg', mime: 'image/jpeg', data: new Uint8Array([4, 5]), ticks: 0, what: 'cover' });
  const d = await s.call('draft'), r = new Studio(SQL); await r.call('resume', d);
  assert.equal(dump(r), dump(s)); assert.equal(r.state().steps, 2); assert.ok((await r.call('changes', {})).all > 0);
  const back = await reopen(await r.call('save')), item = (await back.call('playlist', { id: back.b.db.val('SELECT TagId FROM Tag WHERE Type=2') })).find((x) => x.label === 'photo');
  assert.deepEqual(new Uint8Array(await (await back.call('mediaFile', { path: item.path })).arrayBuffer()), data);
  await s.call('undo'); await s.call('undo'); assert.equal((await reopen(await s.call('save'))).b.db.val('SELECT count(*) FROM IndependentMedia'), 2);
  const t = await s.call('translate', { from: 0, to: 1 }); assert.ok(t.notes > 0 && t.bookmarks === 3); assert.equal((await s.call('translate', { from: 0, to: 1 })).notes, 0); assert.deepEqual(s.b.db.all('PRAGMA foreign_key_check'), []);
  await s.call('script', { steps: [{ type: 'repair' }, { type: 'deleteEmpty' }, { type: 'replace', find: 'day', with: 'week' }, { type: 'renameTag', from: 'Study', to: 'S' }, { type: 'recolor', from: 1, to: 2 }, { type: 'tagWhere', text: 'progress', tag: 'P' }] });
  assert.equal((await ids(s, 'marks', { color: 1 })).length, 0); assert.ok(s.b.db.val("SELECT 1 FROM Tag WHERE Name='P'"));
  await s.call('noteCreate', { title: 'P', content: 'Small steps every day add up to real progress today my friend' }); await s.call('noteCreate', { title: 'P', content: 'Small steps every day add up to real progress today my friends' });
  assert.ok((await s.call('similar', {})).some((g) => g.length === 2));
});

test('bad files give clear errors', async () => {
  const s = new Studio(SQL), f = (b) => s.call('open', { file: b, name: 'x' });
  await assert.rejects(f(new Blob(['hello'])), code('notZip')); await assert.rejects(f(writeZip([makeEntry('a.txt', new Uint8Array(3))])), code('notBackup'));
  const ok = await (await open()).call('save'), bytes = new Uint8Array(await ok.blob.arrayBuffer());
  await assert.rejects(f(new Blob([bytes.slice(0, bytes.length / 2)])), code('notZip')); bytes.fill(0, 200, 900); await assert.rejects(f(new Blob([bytes])), code('damagedZip'));
  const d = await open(); for (const q of ["ATTACH 'x' AS y", 'DROP TABLE Note', 'PRAGMA user_version=3', 'COMMIT']) await assert.rejects(d.call('sql', { sql: q }), code('sqlBlocked'));
});

test('personal backup copy, only when BACKUP is set', { skip: !process.env.BACKUP || !existsSync(process.env.BACKUP) }, async () => {
  const s = new Studio(SQL), file = new Blob([readFileSync(process.env.BACKUP)]);
  await s.call('open', { file, name: 'own' });
  const start = dump(s), r = await reopen(await s.call('save'));
  assert.equal(dump(r), start);
  assert.deepEqual(r.b.extra, s.b.extra);
  await s.call('fix', { ids: (await s.call('check')).checks.map((c) => c.id) }); assert.equal((await s.call('check')).checks.length, 0);
  await reopen(await s.call('save'));
  await s.call('revert', {}); assert.equal((await s.call('changes', {})).all, 0);
  await s.call('notesDelete', { filter: {} }); await s.call('marksDelete', { filter: {} });
  const id = await s.call('otherOpen', { file, name: 'o' }), t = await s.call('take', { id, policy: 'newest' });
  assert.equal(t.skipped, 0); assert.equal((await ids(s)).length, 145); assert.equal((await ids(s, 'marks')).length, 2866);
  while (await s.call('undo')); assert.equal(dump(s), start);
});

test('statistics add up', async () => {
  const s = await open(3), x = await s.call('stats'), c = await s.call('counts'), sum = (l) => l.reduce((a, r) => a + (r.n ?? r), 0);
  assert.equal(sum(x.months), c.notes); assert.equal(sum(x.week), c.notes); assert.equal(sum(x.hours), c.notes);
  assert.equal(sum(x.colors), c.marks); assert.ok(x.busiest.n > 0 && x.chapters[0].n >= x.chapters[x.chapters.length - 1].n);
  await s.call('noteCreate', { title: '', content: 'Мороженое который '.repeat(900), tags: [] });
  const y = await s.call('stats'); assert.equal(y.top.find((r) => r.v === 'мороженое').n, 900); assert.ok(!y.top.some((r) => r.v === 'который'));
  await s.call('notesDelete', { filter: {} }); const z = await s.call('stats'); assert.equal(z.busiest, null); assert.equal(z.longest, null); assert.equal(z.months.length, 0);
});

test('joint merge: the same note made on each device is there once, with the tags of both', async () => {
  const saved = await (await open()).call('save'), d = await reopen(saved), s = await reopen(saved), n = s.q.counts().notes, start = dump(s);
  d.b.db.raw.exec("UPDATE Note SET Guid='X'||Guid"); const id = (await ids(d))[0]; await d.call('notesTag', { ids: [id], create: 'Only there' });
  await addAll(s, [await d.call('save')]); const r = await s.call('mergeAll');
  assert.equal(s.q.counts().notes, n); assert.equal(r.skipped >= n, true); assert.equal(s.b.db.val("SELECT count(*) FROM TagMap JOIN Tag USING(TagId) WHERE Name='Only there'"), 1);
  assert.equal((await s.call('check')).checks.some((c) => c.id === 'dupNotes'), false); await s.call('mergeUndo'); assert.equal(dump(s), start);
  // The comparison of one file follows the same rule.
  const o = (await s.call('others')).list[0].id; await s.call('take', { id: o, policy: 'newest', filter: {} }); assert.equal(s.q.counts().notes, n); await reopen(await s.call('save'));
});

test('joint merge: a twin keeps its text when the other note gets a newer one', async () => {
  const saved = await (await open()).call('save'), s = await reopen(saved), id = (await ids(s))[0], g = s.b.db.val('SELECT Guid FROM Note WHERE NoteId=?', [id]), n = s.q.counts().notes;
  const a = await reopen(saved); a.b.db.run("UPDATE Note SET Guid='TWIN' WHERE NoteId=?", [id]); const b = await reopen(saved); b.b.db.run("UPDATE Note SET Content='newer',LastModified='2050-01-01T00:00:00Z' WHERE NoteId=?", [id]);
  await addAll(s, [await a.call('save'), await b.call('save')]); await s.call('mergeAll');
  assert.equal(s.q.counts().notes, n + 1); assert.equal(s.b.db.val('SELECT Content FROM Note WHERE Guid=?', [g]), 'newer'); assert.notEqual(s.b.db.val("SELECT Content FROM Note WHERE Guid='TWIN'"), 'newer');
});

test('joint merge: an item that stands in a playlist twice comes over twice', async () => {
  const d = await open(), db = d.b.db, q = "SELECT t.Name||'/'||p.Label FROM TagMap m JOIN Tag t USING(TagId) JOIN PlaylistItem p USING(PlaylistItemId) ORDER BY m.Position";
  db.raw.exec("UPDATE Tag SET Name='A#B' WHERE Type=2"); const x = db.one('SELECT TagId t,PlaylistItemId p FROM TagMap WHERE PlaylistItemId IS NOT NULL'); db.run('INSERT INTO TagMap(PlaylistItemId,TagId,Position) VALUES(?,?,99)', [x.p, x.t]);
  const file = await d.call('save'), s = await open(); await s.call('tagsDelete', { ids: s.b.db.col('SELECT TagId FROM Tag WHERE Type=2') });
  await addAll(s, [file]); await s.call('mergeAll'); assert.deepEqual(s.b.db.col(q), db.col(q)); assert.equal(s.b.db.col(q).length, 3);
  await s.call('mergeAll'); assert.equal(s.b.db.col(q).length, 3); await reopen(await s.call('save'));
});

test('joint merge: highlights on the same words are listed and can be chosen both ways', async () => {
  const saved = await (await open()).call('save'), s = await reopen(saved), d = await reopen(saved), e = await reopen(saved);
  const [m1, m2, m3] = s.b.db.col('SELECT UserMarkId FROM UserMark u WHERE (SELECT count(*) FROM BlockRange r WHERE r.UserMarkId=u.UserMarkId)=1 AND NOT EXISTS(SELECT 1 FROM Note n WHERE n.UserMarkId=u.UserMarkId) LIMIT 3');
  const note = s.b.db.one('SELECT NoteId id,UserMarkId um FROM Note WHERE UserMarkId IS NOT NULL LIMIT 1');
  d.b.db.raw.exec(`UPDATE UserMark SET UserMarkGuid='D1',ColorIndex=ColorIndex%6+1 WHERE UserMarkId=${m1}; UPDATE BlockRange SET EndToken=EndToken+30 WHERE UserMarkId=${m1}; UPDATE UserMark SET ColorIndex=ColorIndex%6+1 WHERE UserMarkId=${m2}; UPDATE UserMark SET UserMarkGuid='SAME' WHERE UserMarkId=${m3}; UPDATE UserMark SET UserMarkGuid='N1',ColorIndex=ColorIndex%6+1 WHERE UserMarkId=${note.um}`);
  e.b.db.raw.exec(`UPDATE UserMark SET UserMarkGuid='E1',ColorIndex=(ColorIndex+1)%6+1 WHERE UserMarkId=${m1}`);
  s.b.manifest.userDataBackup.deviceName = 'Main'; d.b.manifest.userDataBackup.deviceName = 'Phone'; e.b.manifest.userDataBackup.deviceName = 'Tablet';
  const look = () => JSON.stringify(s.b.db.all('SELECT u.UserMarkGuid g,u.ColorIndex c,r.BlockType,r.Identifier,r.StartToken,r.EndToken FROM UserMark u JOIN BlockRange r USING(UserMarkId) ORDER BY 1,3,4,5')), links = () => JSON.stringify(s.b.db.all('SELECT n.Guid,u.UserMarkGuid FROM Note n LEFT JOIN UserMark u USING(UserMarkId) ORDER BY 1'));
  const start = look(), linked = links(); await addAll(s, [await d.call('save'), await e.call('save')]);
  const r = await s.call('mergeAll'); assert.equal(r.marks, 3); assert.equal(look(), start);
  let rep = await s.call('mergeReport', {}); assert.deepEqual(rep.sources.map((x) => x.from).sort(), ['Main', 'Phone', 'Tablet']);
  const three = rep.markRows.find((x) => x.versions.length === 3), on = (x) => x.versions.filter((v) => v.on).map((v) => v.from); assert.deepEqual(on(three), ['Main']); assert.ok(three.loc && three.versions.every((v) => v.marks[0].ranges.length === 1));
  const src = (n) => rep.sources.find((x) => x.from === n).key;
  assert.equal(await s.call('markPick', { i: three.i, source: src('Tablet') }), 1); rep = await s.call('mergeReport', {}); assert.deepEqual(on(rep.markRows[three.i]), ['Tablet']);
  assert.equal(await s.call('markPick', { source: src('Phone') }), 3); rep = await s.call('mergeReport', {}); assert.ok(rep.markRows.every((x) => on(x).join() === 'Phone')); assert.equal(s.b.db.val('SELECT u.UserMarkGuid FROM Note n JOIN UserMark u USING(UserMarkId) WHERE NoteId=?', [note.id]), 'N1');
  assert.equal((await s.call('check')).checks.filter((c) => c.level === 'error').length, 0); await reopen(await s.call('save'));
  assert.equal(await s.call('markPick', { source: src('Main') }), 3); assert.equal(look(), start); assert.equal(links(), linked);
  assert.equal(await s.call('markPick', { source: src('Main') }), 0); assert.equal((await s.call('undo')), 'pickMarks'); rep = await s.call('mergeReport', {}); assert.ok(rep.markRows.every((x) => on(x).join() === 'Phone'));
  await s.call('mergeUndo'); assert.equal(look(), start);
});

test('joint merge: a choice keeps all highlights of a backup, also those that overlap', async () => {
  const saved = await (await open()).call('save'), s = await reopen(saved), d = await reopen(saved), one = 'SELECT u.UserMarkId id,r.StartToken a,r.EndToken b FROM UserMark u JOIN BlockRange r USING(UserMarkId) WHERE r.EndToken-r.StartToken>4 AND NOT EXISTS(SELECT 1 FROM Note n WHERE n.UserMarkId=u.UserMarkId) LIMIT 1', m = s.b.db.one(one);
  s.b.manifest.userDataBackup.deviceName = 'Main'; d.b.manifest.userDataBackup.deviceName = 'Phone';
  const db = d.b.db; db.run("UPDATE UserMark SET UserMarkGuid='O1',ColorIndex=ColorIndex%6+1 WHERE UserMarkId=?", [m.id]);
  db.run("INSERT INTO UserMark(ColorIndex,LocationId,StyleIndex,UserMarkGuid,Version) SELECT ColorIndex%6+1,LocationId,StyleIndex,'O2',Version FROM UserMark WHERE UserMarkId=?", [m.id]);
  db.run("INSERT INTO BlockRange(BlockType,Identifier,StartToken,EndToken,UserMarkId) SELECT BlockType,Identifier,StartToken+2,EndToken,(SELECT UserMarkId FROM UserMark WHERE UserMarkGuid='O2') FROM BlockRange WHERE UserMarkId=?", [m.id]);
  await addAll(s, [await d.call('save')]); assert.equal((await s.call('mergeAll')).marks, 1); const [src] = (await s.call('mergeReport', {})).sources.filter((x) => x.from === 'Phone');
  assert.equal(await s.call('markPick', { source: src.key }), 2); assert.equal(s.b.db.val("SELECT count(*) FROM UserMark WHERE UserMarkGuid IN ('O1','O2')"), 2); assert.equal(await s.call('markPick', { source: src.key }), 0);
});
