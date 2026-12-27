// Backups in formats that JW Library no longer makes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Studio, readZip, entryBytes } from '../cli/core.mjs';
import { SQL, open, reopen, dump, oldBackup } from './helpers.mjs';

const load = async (blob, name = 'old.jwlibrary') => { const s = new Studio(SQL); return [s, await s.call('open', { file: blob, name })]; };
const refused = (code) => (e) => e.code === code;
const links = (db) => db.all('SELECT t.Name tag, m.NoteId note, m.LocationId place, m.PlaylistItemId item, m.Position pos FROM TagMap m JOIN Tag t USING(TagId) ORDER BY t.TagId, m.Position');

for (const v of [5, 7, 8]) test(`format ${v}: everything comes over, the result is an ordinary backup`, async () => {
  const file = await oldBackup(v), [s, info] = await load(file), db = s.b.db;
  assert.deepEqual(info.old, { from: v, skipped: 0 }); assert.equal(info.schema, 14); assert.equal(info.date, Date.parse('2020-04-14T18:42:15Z'));
  assert.deepEqual(db.all('SELECT Guid,UserMarkId,LocationId,Title,Content,LastModified,Created,BlockType,BlockIdentifier FROM Note ORDER BY NoteId').map(Object.values), [
    ['NOTE-1', 1, 1, 'Надежда', 'Old note', '2020-04-14T18:41:39+00:00', '2020-04-14T18:41:39+00:00', 2, 14], ['NOTE-2', null, null, 'Free', 'No place', '2019-01-02T03:04:05+00:00', '2019-01-02T03:04:05+00:00', 0, null]]);
  assert.deepEqual(db.all('SELECT * FROM UserMark').map(Object.values), [[1, 3, 1, 0, 'MARK-1', 1]]); assert.deepEqual(db.all('SELECT * FROM BlockRange').map(Object.values), [[1, 2, 14, 2, 7, 1]]);
  assert.deepEqual(db.all('SELECT * FROM Bookmark').map(Object.values), [[1, 1, 2, 4, 'Matthew 24', 'snippet', 0, null]]);
  assert.deepEqual(links(db).map(Object.values), [['Favorite', null, 3, null, 0], ['Hope', 1, null, null, 0], ['Hope', 2, null, null, 1]]);
  assert.equal(db.val('SELECT Value FROM InputField'), v === 8 ? 'my answer' : undefined);
  assert.equal((await s.call('changes', {})).total, 0); assert.deepEqual((await s.call('check')).checks, []);
  const saved = await s.call('save'), back = await reopen(saved), m = JSON.parse(new TextDecoder().decode(await entryBytes((await readZip(saved.blob)).find((e) => e.name === 'manifest.json'))));
  assert.equal(m.userDataBackup.schemaVersion, 14); assert.equal(back.b.old, null); assert.equal(dump(back), dump(s));
});

test('format 5: repeated places are joined, bookmarks and tags stay valid', async () => {
  const [s, info] = await load(await oldBackup(5, { sql: `INSERT INTO Location VALUES(11,40,24,NULL,NULL,0,'nwtsty',0,0,'Matthew 24'),(12,NULL,NULL,NULL,NULL,0,'nwtsty',0,1,'Bible'),(13,NULL,NULL,1102017187,NULL,0,'rr',0,0,NULL);
    INSERT INTO UserMark VALUES(2,1,11,0,'MARK-2',1),(3,1,99,0,'LOST',1); INSERT INTO BlockRange VALUES(2,2,15,0,3,2),(3,2,15,0,3,3);
    INSERT INTO Note VALUES(3,'NOTE-3',99,11,'Second','','2020-01-01T00:00:00+00:00',5,14);
    INSERT INTO Bookmark VALUES(2,11,12,4,'Again','',0,7); INSERT INTO TagMap VALUES(4,0,13,1,1),(5,1,77,2,3)` })), db = s.b.db;
  assert.equal(info.old.skipped, 0); assert.equal(db.val('SELECT count(*) FROM Location'), 3); assert.equal(db.val('SELECT Title FROM Location WHERE LocationId=2'), 'Bible');
  assert.deepEqual(db.col('SELECT UserMarkGuid FROM UserMark'), ['MARK-1', 'MARK-2']); assert.equal(db.val('SELECT count(*) FROM BlockRange'), 2);
  assert.deepEqual(Object.values(db.one("SELECT UserMarkId,LocationId,BlockType,BlockIdentifier FROM Note WHERE Guid='NOTE-3'")), [null, 1, 0, null]);
  assert.deepEqual(db.all('SELECT Slot,Title,PublicationLocationId p FROM Bookmark ORDER BY Slot').map(Object.values), [[0, 'Again', 2], [4, 'Matthew 24', 2]]);
  assert.deepEqual(links(db).filter((l) => l.tag === 'Favorite').length, 1); await reopen(await s.call('save'));
});

test('format 8: playlists', async () => {
  const [s, info] = await load(await oldBackup(8, { files: { 'a.jpg': [1, 2, 3], 'thumb': [4, 5] }, sql: `INSERT INTO Tag VALUES(3,2,'Evening',NULL); INSERT INTO Location VALUES(4,NULL,NULL,NULL,5,0,NULL,0,2,NULL);
    INSERT INTO PlaylistMedia VALUES(1,3,'Lake.jpg','a.jpg',NULL),(2,2,NULL,NULL,4),(3,3,'Gone.jpg','gone.jpg',NULL),(4,3,'Bad','../x.jpg',NULL);
    INSERT INTO PlaylistItem VALUES(1,'Lake',1,NULL,NULL,1,'thumb',1),(2,'Song',2,10000000,20000000,3,'missing',2),(3,'Gone',1,NULL,NULL,0,NULL,3),(4,'Bad',1,NULL,NULL,0,NULL,4);
    INSERT INTO PlaylistItemChild VALUES(1,90000000,NULL,NULL,NULL,NULL,1),(2,50000000,7,'Verse 1',10000000,NULL,2);
    INSERT INTO TagMap VALUES(10,2,NULL,NULL,3,0),(11,3,NULL,NULL,3,1),(12,1,NULL,NULL,3,2),(13,4,NULL,NULL,3,3)` })), db = s.b.db;
  assert.deepEqual(info.old, { from: 8, skipped: 2 });
  assert.deepEqual(db.all('SELECT * FROM PlaylistItem').map(Object.values), [[1, 'Lake', null, null, 1, 1, 'thumb'], [2, 'Song', 10000000, 20000000, 2, 3, null]]);
  assert.deepEqual(links(db).filter((l) => l.tag === 'Evening').map((l) => [l.item, l.pos]), [[2, 0], [1, 1]]);
  assert.deepEqual(db.all('SELECT OriginalFilename,FilePath,MimeType,length(Hash) FROM IndependentMedia ORDER BY FilePath').map(Object.values), [['Lake.jpg', 'a.jpg', 'image/jpeg', 64], ['thumb', 'thumb', 'image/jpeg', 64]]);
  assert.deepEqual(db.all('SELECT * FROM PlaylistItemLocationMap').map(Object.values), [[2, 4, 2, null]]); assert.equal(db.val('SELECT DurationTicks FROM PlaylistItemIndependentMediaMap'), 90000000);
  assert.deepEqual(db.all('SELECT Label,StartTimeTicks,DurationTicks FROM PlaylistItemMarker').map(Object.values), [['Verse 1', 10000000, 50000000]]);
  const z = await readZip((await s.call('save')).blob); assert.deepEqual(z.map((e) => e.name).filter((n) => !/json|db$/.test(n)).sort(), ['a.jpg', 'thumb']);
});

test('merging an old backup, a new one stays the main copy', async () => {
  const s = await open(), file = await oldBackup(8, { sql: "UPDATE LastModified SET LastModified='2090-01-01T00:00:00Z'" }), n = s.q.counts().notes;
  await s.call('otherOpen', { file, name: 'old.jwlibrary' }); assert.equal((await s.call('main', {})).name, 'Demo.jwlibrary');
  await s.call('mergeAll'); assert.equal(s.q.counts().notes, n + 2); await reopen(await s.call('save'));
  const [o] = await load(file); await o.call('otherOpen', { file: (await (await open()).call('save')).blob, name: 'new' }); const m = await o.call('main', {}); assert.equal(m.name, 'new'); assert.equal(m.old, null);
});

test('a draft of an old backup comes back with its edits', async () => {
  const [s] = await load(await oldBackup(5)); s.ops.notesDelete({ ids: [2] });
  const t = new Studio(SQL), info = await t.call('resume', await s.call('draft')); assert.equal(info.old.from, 5); assert.equal(info.counts.notes, 1); assert.equal((await t.call('changes', {})).total > 0, true);
});

test('an unknown structure is refused, not guessed', async () => {
  await assert.rejects(load(await oldBackup(5, { schema: 4 })), refused('oldSchema'));
  await assert.rejects(load(await oldBackup(8, { schema: 9, sql: 'ALTER TABLE Note ADD COLUMN Mood TEXT' })), refused('oldSchema'));
  await assert.rejects(load(await oldBackup(8, { schema: 10, sql: 'CREATE TABLE Diary(a)' })), refused('oldSchema'));
  await assert.rejects(load(await oldBackup(7, { sql: 'DROP TABLE PlaylistItemChild' })), refused('oldSchema'));
  assert.equal((await load(await oldBackup(8, { schema: 10 })))[1].old.from, 10);
});

test('code inside an old database never runs', async () => {
  const [s] = await load(await oldBackup(8, { sql: "CREATE TRIGGER evil AFTER INSERT ON Note BEGIN DELETE FROM Note; END; CREATE VIEW PlaylistView AS SELECT 1" }));
  assert.equal(s.b.db.val("SELECT count(*) FROM sqlite_master WHERE name IN('evil','PlaylistView')"), 0);
});
