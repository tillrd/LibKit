import initSqlJs from 'sql.js/dist/sql-wasm.js';
import { Studio, Db, readZip, entryBytes, writeZip, makeEntry, sha256 } from '../cli/core.mjs';

export const SQL = await initSqlJs();
export const TEXT = {
  notes: [['Утренняя мысль', 'Начать день спокойно', 0], ['Patience', 'Small steps every day add up to real progress', 1], ['Ideas', '', -1], ['Списък', 'Café résumé naïve', 0]],
  tags: ['Семья', 'Study'], playlist: 'Weekend', items: ['Sunrise', 'Lake'],
};
export async function open(scale = 1) { const s = new Studio(SQL); await s.call('demo', { text: TEXT, scale }); return s; }
export async function reopen(saved) { const s = new Studio(SQL); await s.call('open', { file: saved.blob, name: saved.name }); return s; }
/** Whole content of a backup as text, for exact comparison. */
export function dump(s) {
  const db = s.b.db, o = {};
  for (const t of db.tables()) if (t !== 'LastModified') o[t] = db.all(`SELECT * FROM "${t}"`).map((r) => JSON.stringify(r)).sort();
  return JSON.stringify(o);
}
/** Same content under schema 16, which moved a unique rule of Location into an index. */
export async function toSchema16(blob) {
  const z = await readZip(blob), db = new Db(SQL, await entryBytes(z.find((e) => e.name === 'userData.db')), false);
  const sql = db.val("SELECT sql FROM sqlite_master WHERE name='Location'").replace('UNIQUE(KeySymbol, IssueTagNumber, MepsLanguage, DocumentId, Track, Type),', '').replace('Title TEXT,', 'Title TEXT, Specialty TEXT, Edition TEXT,').replace(/CREATE TABLE "?Location"?/, 'CREATE TABLE L2');
  db.raw.exec(`${sql}; INSERT INTO L2 SELECT *,NULL,NULL FROM Location; DROP TABLE Location; ALTER TABLE L2 RENAME TO Location;
    CREATE UNIQUE INDEX IX_Location_Media ON Location(KeySymbol, IssueTagNumber, MepsLanguage, DocumentId, Track, Type, COALESCE(Specialty, ''), COALESCE(Edition, '')); PRAGMA user_version=16`);
  const bytes = db.snapshot(); db.close();
  const m = JSON.parse(new TextDecoder().decode(await entryBytes(z.find((e) => e.name === 'manifest.json'))));
  m.userDataBackup.schemaVersion = 16; m.userDataBackup.hash = await sha256(bytes);
  return writeZip([makeEntry('userData.db', bytes), makeEntry('manifest.json', new TextEncoder().encode(JSON.stringify(m))), ...z.filter((e) => !/userData|manifest/.test(e.name))]);
}

/** A made-up backup in one of the old formats: 5, 7 or 8. */
export async function oldBackup(version, { sql = '', files = {}, device = 'Old phone', schema = version } = {}) {
  const db = new Db(SQL, null, false), five = version === 5;
  const place = `BookNumber INTEGER, ChapterNumber INTEGER, DocumentId INTEGER, Track INTEGER, IssueTagNumber INTEGER NOT NULL DEFAULT 0, KeySymbol TEXT${version < 8 ? ' NOT NULL' : ''}, MepsLanguage INTEGER NOT NULL, Type INTEGER NOT NULL, Title TEXT`;
  db.raw.exec(`CREATE TABLE Location(LocationId INTEGER NOT NULL PRIMARY KEY, ${place}${five ? '' : ', UNIQUE(BookNumber, ChapterNumber, KeySymbol, MepsLanguage, Type), UNIQUE(KeySymbol, IssueTagNumber, MepsLanguage, DocumentId, Track, Type)'});
    CREATE TABLE UserMark(UserMarkId INTEGER NOT NULL PRIMARY KEY, ColorIndex INTEGER NOT NULL, LocationId INTEGER NOT NULL, StyleIndex INTEGER NOT NULL, UserMarkGuid TEXT NOT NULL UNIQUE, Version INTEGER NOT NULL);
    CREATE TABLE BlockRange(BlockRangeId INTEGER NOT NULL PRIMARY KEY, BlockType INTEGER NOT NULL, Identifier INTEGER NOT NULL, StartToken INTEGER, EndToken INTEGER, UserMarkId INTEGER NOT NULL);
    CREATE TABLE Note(NoteId INTEGER NOT NULL PRIMARY KEY, Guid TEXT NOT NULL UNIQUE, UserMarkId INTEGER, LocationId INTEGER, Title TEXT, Content TEXT, LastModified TEXT NOT NULL, BlockType INTEGER NOT NULL DEFAULT 0, BlockIdentifier INTEGER);
    CREATE TABLE Bookmark(BookmarkId INTEGER NOT NULL PRIMARY KEY, LocationId INTEGER NOT NULL, PublicationLocationId INTEGER NOT NULL, Slot INTEGER NOT NULL, Title TEXT NOT NULL, Snippet TEXT, BlockType INTEGER NOT NULL DEFAULT 0, BlockIdentifier INTEGER, UNIQUE(PublicationLocationId, Slot));
    CREATE TABLE LastModified(LastModified TEXT NOT NULL);
    CREATE TABLE Tag(TagId INTEGER NOT NULL PRIMARY KEY, Type INTEGER NOT NULL, Name TEXT NOT NULL${five ? '' : ', ImageFilename TEXT'}, UNIQUE(Type, Name));
    CREATE TABLE TagMap(TagMapId INTEGER NOT NULL PRIMARY KEY, ${five ? 'Type INTEGER NOT NULL, TypeId INTEGER NOT NULL' : 'PlaylistItemId INTEGER, LocationId INTEGER, NoteId INTEGER'}, TagId INTEGER NOT NULL, Position INTEGER NOT NULL);
    INSERT INTO LastModified VALUES('2020-04-14T18:42:15+00:00');
    INSERT INTO Tag(TagId,Type,Name) VALUES(1,0,'Favorite'),(2,1,'Hope');
    INSERT INTO Location VALUES(1,40,24,NULL,NULL,0,'nwtsty',0,0,'Matthew 24'),(2,NULL,NULL,NULL,NULL,0,'nwtsty',0,1,NULL),(3,NULL,NULL,1102017187,NULL,0,'rr',0,0,NULL);
    INSERT INTO UserMark VALUES(1,3,1,0,'MARK-1',1);
    INSERT INTO BlockRange VALUES(1,2,14,2,7,1);
    INSERT INTO Note VALUES(1,'NOTE-1',1,1,'Надежда','Old note','2020-04-14T18:41:39+00:00',2,14),(2,'NOTE-2',NULL,NULL,'Free','No place','2019-01-02T03:04:05+00:00',0,NULL);
    INSERT INTO Bookmark VALUES(1,1,2,4,'Matthew 24','snippet',0,NULL);`);
  if (five) db.raw.exec("INSERT INTO TagMap VALUES(1,1,1,2,0),(2,0,3,1,0),(3,1,2,2,0)");
  else db.raw.exec(`CREATE TABLE PlaylistMedia(PlaylistMediaId INTEGER NOT NULL PRIMARY KEY, MediaType INTEGER NOT NULL, Label TEXT, Filename TEXT UNIQUE, LocationId INTEGER);
    CREATE TABLE PlaylistItem(PlaylistItemId INTEGER NOT NULL PRIMARY KEY, Label TEXT NOT NULL, AccuracyStatement INTEGER NOT NULL, StartTimeOffsetTicks INTEGER, EndTimeOffsetTicks INTEGER, EndAction INTEGER NOT NULL, ThumbnailFilename TEXT, PlaylistMediaId INTEGER NOT NULL);
    CREATE TABLE PlaylistItemChild(PlaylistItemChildId INTEGER NOT NULL PRIMARY KEY, BaseDurationTicks INTEGER NOT NULL, MarkerId INTEGER, MarkerLabel TEXT, MarkerStartTimeTicks INTEGER, MarkerEndTransitionDurationTicks INTEGER, PlaylistItemId INTEGER NOT NULL);
    INSERT INTO TagMap VALUES(1,NULL,NULL,1,2,0),(2,NULL,3,NULL,1,0),(3,NULL,NULL,2,2,1)`);
  if (version >= 8) db.raw.exec("CREATE TABLE InputField(LocationId INTEGER NOT NULL, TextTag TEXT NOT NULL, Value TEXT NOT NULL, PRIMARY KEY(LocationId, TextTag)); INSERT INTO InputField VALUES(3,'tt1','my answer')");
  db.raw.exec(`${sql}; PRAGMA user_version=${schema}`);
  const bytes = db.snapshot(); db.close();
  const m = { name: 'old', creationDate: '2020-04-14', version: 1, type: 0, userDataBackup: { lastModifiedDate: '2020-04-14T18:42:15+00:00', deviceName: device, databaseName: 'userData.db', hash: await sha256(bytes), schemaVersion: schema } };
  return writeZip([makeEntry('userData.db', bytes), makeEntry('manifest.json', new TextEncoder().encode(JSON.stringify(m))), ...Object.entries(files).map(([n, d]) => makeEntry(n, new Uint8Array(d)))]);
}
