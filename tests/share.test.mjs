import test from 'node:test';
import assert from 'node:assert/strict';
import { Studio, readZip, entryBytes } from '../cli/core.mjs';
import { SQL, TEXT, open, reopen, dump, toSchema16 } from './helpers.mjs';

const load = async (blob, name = 'x') => { const s = new Studio(SQL); await s.call('open', { file: blob, name }); return s; };
const id = (s, title) => s.b.db.val('SELECT NoteId FROM Note WHERE Title=?', [title]);
const inside = async (blob) => { const z = await readZip(blob); return { names: z.map((e) => e.name), bytes: Buffer.concat(await Promise.all(z.map(async (e) => Buffer.from(await entryBytes(e))))) }; };
/** A backup full of words that must not leave it. */
async function full() {
  const s = await open(), db = s.b.db, loc = db.val('SELECT LocationId FROM Bookmark LIMIT 1');
  await s.call('noteCreate', { title: 'SECRETtitle', content: 'SECRETtext '.repeat(400), tags: [db.val("SELECT TagId FROM Tag WHERE Name='Study'")] });
  await s.call('notesTag', { ids: [id(s, 'Patience')], create: 'SECRETtag' });
  await s.call('notesTag', { ids: [id(s, 'Ideas')], create: 'SECRETunused' });
  db.raw.exec(`INSERT INTO InputField VALUES(${loc},'a','SECRETanswer'); UPDATE Bookmark SET Title='SECRETbookmark',Snippet='SECRETsnippet'; UPDATE Location SET Title='SECRETplace' WHERE LocationId NOT IN (SELECT LocationId FROM Note WHERE Title='Patience');
    UPDATE PlaylistItem SET Label='SECRETitem'; UPDATE Tag SET Name='SECRETlist' WHERE Type=2; CREATE TABLE Extra(x); INSERT INTO Extra VALUES('SECRETextra'); ALTER TABLE Note ADD COLUMN Memo TEXT; UPDATE Note SET Memo='SECRETmemo'`);
  s.b.manifest.owner = 'SECRETowner'; s.b.manifest.userDataBackup.deviceName = 'SECRETdevice';
  return s;
}

for (const schema of [14, 16]) test(`a file with shared notes holds nothing else, schema ${schema}`, async () => {
  let s = await full();
  if (schema === 16) s = await load(await toSchema16((await s.call('save')).blob));
  const before = dump(s), study = s.b.db.val("SELECT TagId FROM Tag WHERE Name='Study'"), note = id(s, 'Patience');
  const own = s.b.db.one('SELECT Guid,Title,Content,Created,LastModified,UserMarkId,BlockIdentifier FROM Note WHERE NoteId=?', [note]);
  const info = await s.call('shareInfo', { ids: [note] });
  assert.equal(info.notes, 1); assert.deepEqual(info.tags.map((t) => [t.name, t.count]), [['SECRETtag', 1], ['Study', 1]]);
  const r = await s.call('share', { ids: [note], tags: [study], name: 'To add: a/b' }), z = await inside(r.blob);
  assert.match(r.name, /^To add ab \d{4}-\d\d-\d\d\.jwlibrary$/);
  assert.ok(!z.bytes.includes('SECRET'), 'words of other items'); assert.ok(!z.bytes.includes('Утренняя') && !z.bytes.includes('Семья') && !z.bytes.includes('.png'));
  assert.deepEqual(z.names.filter((n) => !/^(userData\.db|manifest\.json|default_thumbnail\.png)$/.test(n)), []);
  const t = await reopen(r), db = t.b.db, n = (x) => db.val(`SELECT count(*) FROM ${x}`);
  assert.deepEqual(db.one('SELECT Guid,Title,Content,Created,LastModified,UserMarkId,BlockIdentifier FROM Note'), own);
  assert.deepEqual(['Note', 'UserMark', 'BlockRange', 'Location', 'TagMap', 'Bookmark', 'InputField', 'PlaylistItem', 'IndependentMedia'].map(n), [1, 1, 1, 1, 1, 0, 0, 0, 0]);
  assert.deepEqual(db.col('SELECT Name FROM Tag WHERE Type<>0'), ['Study']); assert.equal(db.val('SELECT Position FROM TagMap'), 0);
  assert.equal(t.b.schema, schema); assert.deepEqual(db.all('PRAGMA foreign_key_check'), []); assert.deepEqual((await t.call('check')).checks, []);
  assert.equal((await t.call('info')).part, true); assert.equal((await s.call('info')).part, false);
  assert.equal(dump(s), before, 'the backup itself stays as it is');
  // Without tags no name of a tag is in the file, and a playlist or a strange id is not taken for a tag.
  const bare = await s.call('share', { ids: [note], tags: [s.b.db.val('SELECT TagId FROM Tag WHERE Type=2'), 9999] }); assert.equal((await reopen(bare)).b.db.val('SELECT count(*) FROM TagMap'), 0); assert.ok(!(await inside(bare.blob)).bytes.includes('Study'));
  await assert.rejects(s.call('share', { ids: [] }));
});

test('shared notes are added to another backup, nothing there is lost', async () => {
  const s = await full(), note = id(s, 'Patience'), study = s.b.db.val("SELECT TagId FROM Tag WHERE Name='Study'");
  const r = await s.call('share', { filter: { tag: study }, tags: [study] }), mine = new Studio(SQL);
  await mine.call('demo', { text: { ...TEXT, notes: [['My own', 'text', 0]], tags: ['Mine', 'Other'] } });
  const had = mine.b.db.col('SELECT Guid FROM Note UNION SELECT UserMarkGuid FROM UserMark');
  // Even the newest file with shared notes does not become the main copy by itself, whichever is opened first.
  r.blob && await mine.call('otherOpen', { file: r.blob, name: 'shared' }); await mine.call('main', {}); assert.equal((await mine.call('info')).part, false);
  await mine.call('mergeAll', {});
  assert.ok(id(mine, 'Patience') && id(mine, 'My own')); const now = mine.b.db.col('SELECT Guid FROM Note UNION SELECT UserMarkGuid FROM UserMark'); assert.ok(had.every((g) => now.includes(g)));
  assert.equal(mine.b.db.val("SELECT count(*) FROM TagMap m JOIN Tag t ON t.TagId=m.TagId WHERE t.Name='Study' AND m.NoteId IS NOT NULL"), s.b.db.val('SELECT count(*) FROM TagMap WHERE TagId=? AND NoteId IS NOT NULL', [study]));
  // Sent again after a change: the note is updated and keeps the tags of the other person.
  await mine.call('notesTag', { ids: [id(mine, 'Patience')], create: 'Kept' });
  s.b.db.run("UPDATE Note SET Content='newer',LastModified='2030-01-01T00:00:00Z' WHERE NoteId=?", [note]);
  const again = await mine.call('otherOpen', { file: (await s.call('share', { ids: [note] })).blob, name: 'again' }); await mine.call('take', { id: again, policy: 'newest', filter: {} });
  assert.equal(mine.b.db.val("SELECT count(*) FROM Note WHERE Title='Patience'"), 1); assert.equal(mine.b.db.val("SELECT Content FROM Note WHERE Title='Patience'"), 'newer');
  assert.ok(mine.b.db.val("SELECT 1 FROM TagMap m JOIN Tag t ON t.TagId=m.TagId JOIN Note n ON n.NoteId=m.NoteId WHERE n.Title='Patience' AND t.Name='Kept'"));
  assert.equal((await reopen(await mine.call('save'))).b.part, false);
  // Opened first, it gives its place to a whole backup.
  const first = await load(r.blob); await first.call('otherOpen', { file: (await open().then((x) => x.call('save'))).blob, name: 'own' }); await first.call('main', {}); assert.equal((await first.call('info')).part, false);
});

test('shared notes with a password', async () => {
  const s = await open(), r = await s.call('share', { filter: {}, password: 'long password' }); assert.match(r.name, /\d\.locked$/); assert.ok(!Buffer.from(await r.blob.arrayBuffer()).includes('userData.db'));
  const t = new Studio(SQL); await t.call('open', { file: r.blob, name: 'x', password: 'long password' }); assert.equal((await t.call('info')).part, true); assert.equal((await t.call('counts')).notes, 4);
});

test('notes by the days on which they were created', async () => {
  const s = await open(), db = s.b.db, all = db.col('SELECT NoteId FROM Note ORDER BY 1'), local = (y, m, d, h) => new Date(y, m - 1, d, h).toISOString().slice(0, 19) + 'Z';
  [[2024, 3, 1, 0], [2024, 3, 9, 23], [2024, 3, 10, 0], [2025, 1, 1, 12]].forEach((x, i) => db.run('UPDATE Note SET Created=? WHERE NoteId=?', [local(...x), all[i]]));
  const got = async (f) => (await s.call('ids', { kind: 'notes', filter: f })).sort((a, b) => a - b).map((x) => all.indexOf(x)); db.rev++;
  assert.deepEqual(await got({ since: '2024-03-01', until: '2024-03-09' }), [0, 1]); assert.deepEqual(await got({ since: '2024-03-10' }), [2, 3]); assert.deepEqual(await got({ until: '2024-02-29' }), []); assert.deepEqual(await got({ since: '2024-03-02', when: '2024' }), [1, 2]);
});
