// A small backup that holds only chosen notes, made to be given to another person.
import type { SqlJsStatic } from 'sql.js';
import { fail, SHARED, type Backup } from './backup';
import { Db } from './db';
import { strip } from './secret';

/** Tags of the chosen notes with the number of these notes in each. */
export function sharedTags(db: Db, notes: number[]) {
  return db.all(`SELECT t.TagId id,t.Name name,count(*) count FROM TagMap m JOIN Tag t ON t.TagId=m.TagId WHERE t.Type=1 AND m.NoteId IN ${db.ids(notes)} GROUP BY t.TagId ORDER BY fold(t.Name)`);
}

/** Keeps the notes, their places, the highlights they belong to and the given tags. Everything else is deleted, and the database is written anew so that no deleted text stays in free pages. */
export async function share(SQL: SqlJsStatic, b: Backup, notes: number[], tags: number[], name: string) {
  const db = new Db(SQL, b.db.snapshot(), false);
  try {
    strip(SQL, db);
    const n = db.ids(notes, '_keep'), t = db.ids(tags, '_tags'), have = db.tables();
    for (const x of ['PlaylistItemMarkerBibleVerseMap', 'PlaylistItemMarkerParagraphMap', 'PlaylistItemMarker', 'PlaylistItemLocationMap', 'PlaylistItemIndependentMediaMap', 'PlaylistItem', 'IndependentMedia', 'Bookmark', 'InputField']) if (have.indexOf(x) >= 0) db.raw.exec(`DELETE FROM ${x}`);
    db.raw.exec(`DELETE FROM Note WHERE NoteId NOT IN ${n};
      DELETE FROM TagMap WHERE NoteId IS NULL OR NoteId NOT IN ${n} OR TagId NOT IN ${t} OR TagId NOT IN (SELECT TagId FROM Tag WHERE Type=1);
      DELETE FROM Tag WHERE Type<>0 AND TagId NOT IN (SELECT TagId FROM TagMap);
      DELETE FROM UserMark WHERE UserMarkId NOT IN (SELECT UserMarkId FROM Note WHERE UserMarkId IS NOT NULL);
      DELETE FROM BlockRange WHERE UserMarkId NOT IN (SELECT UserMarkId FROM UserMark);
      DELETE FROM Location WHERE LocationId NOT IN (SELECT LocationId FROM Note WHERE LocationId IS NOT NULL UNION SELECT LocationId FROM UserMark)`);
    if (!db.val('SELECT count(*) FROM Note')) throw fail('unexpected');
    // Gaps in the order would tell how many other notes a tag has. Going up, a free number is always below the taken ones.
    const at: { [tag: number]: number } = {};
    db.each('UPDATE TagMap SET Position=? WHERE TagMapId=?', db.all('SELECT TagMapId id,TagId tag FROM TagMap ORDER BY TagId,Position').map((r) => [(at[r.tag] = r.tag in at ? at[r.tag] + 1 : 0), r.id]));
    const broken = db.all('PRAGMA main.foreign_key_check');
    if (broken.length) throw fail('brokenLinks', String(broken.length));
    return await b.save(SQL, { db: db.snapshot(), device: SHARED, clean: true, name });
  } finally { db.close(); }
}
