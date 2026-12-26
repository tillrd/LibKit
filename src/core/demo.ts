// Artificial backup for the demo mode and for load tests. Contains no real person's data.
import type { SqlJsStatic } from 'sql.js';
import { Db } from './db';
import { makeEntry, writeZip } from './zip';
import { sha256, utf8, uuid, type Bytes } from './bytes';
import { schemaSql } from './schema';

export interface DemoText { notes: [title: string, content: string, tag: number][]; tags: string[]; playlist: string; items: string[] }

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==';
const png = () => { const s = atob(PNG), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b as Bytes; };

/** scale 1 is the demo; larger values make big libraries for performance tests. */
export async function demo(SQL: SqlJsStatic, t: DemoText, scale = 1, lang = 0): Promise<Blob> {
  const db = new Db(SQL, null, false);
  db.raw.exec(schemaSql());
  let seed = 7;
  const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >>> 8) % n; };
  const date = (i: number) => new Date(Date.UTC(2021, 0, 5) + i * 86400000 + rnd(80000) * 1000).toISOString().slice(0, 19) + 'Z';
  db.raw.exec('BEGIN');
  const lp = db.insert("INSERT INTO Location(KeySymbol,MepsLanguage,Type,IssueTagNumber) VALUES('nwt',?,1,0)", [lang]);
  const spots = [[1, 1], [19, 23], [19, 83], [20, 3], [23, 40], [40, 5], [40, 6], [40, 24], [43, 3], [43, 17], [45, 12], [46, 13], [50, 4], [58, 11], [59, 1], [66, 21]];
  const chapters: number[] = [];
  const total = scale > 1 ? 1000 : spots.length;
  for (let i = 0; i < total; i++) { const [b, c] = i < spots.length ? spots[i] : [1 + ((i * 7) % 66), 200 + i]; chapters.push(db.insert("INSERT INTO Location(BookNumber,ChapterNumber,KeySymbol,MepsLanguage,Type,IssueTagNumber) VALUES(?,?,'nwt',?,0,0)", [b, c, lang])); }
  const tags = t.tags.map((n) => db.insert('INSERT INTO Tag(Type,Name) VALUES(1,?)', [n]));
  const pos = tags.map(() => 0);
  const marks: any[][] = [], ranges: any[][] = [], notes: any[][] = [], maps: any[][] = [];
  const M = 40 * scale, N = scale > 1 ? 14 * scale : t.notes.length;
  for (let i = 1; i <= M; i++) { const a = rnd(12); marks.push([i, 1 + rnd(6), chapters[i % chapters.length], 0, uuid(), 1]); ranges.push([i, 2, 1 + Math.floor(i / chapters.length), a, a + 3 + rnd(9), i]); }
  for (let i = 1; i <= N; i++) {
    const [ti, co, tag] = t.notes[(i - 1) % t.notes.length], d = date(i % 1900), on = i % 4 !== 0 && i <= M;
    notes.push([i, uuid(), on ? i : null, on ? chapters[i % chapters.length] : null, scale > 1 ? `${ti} ${i}` : ti, scale > 1 ? `${co} ${i}` : co, d, d, on ? 2 : 0, on ? 1 + Math.floor(i / chapters.length) : null]);
    if (tag >= 0) maps.push([i, tags[tag], pos[tag]++]);
  }
  db.each('INSERT INTO UserMark VALUES(?,?,?,?,?,?)', marks); db.each('INSERT INTO BlockRange VALUES(?,?,?,?,?,?)', ranges);
  db.each('INSERT INTO Note VALUES(?,?,?,?,?,?,?,?,?,?)', notes); db.each('INSERT INTO TagMap(NoteId,TagId,Position) VALUES(?,?,?)', maps);
  db.each('INSERT INTO Bookmark(LocationId,PublicationLocationId,Slot,Title,Snippet,BlockType,BlockIdentifier) VALUES(?,?,?,?,?,2,?)', [[chapters[1], lp, 0, 'Psalm 23', null, 1], [chapters[6], lp, 1, 'Matthew 6', null, 9], [chapters[11], lp, 3, '1 Corinthians 13', null, 4]]);
  const files = [];
  const list = db.insert('INSERT INTO Tag(Type,Name) VALUES(2,?)', [t.playlist]), image = png();
  for (let i = 0; i < t.items.length; i++) {
    const path = uuid().toLowerCase() + '.png';
    const data = utf8(''); void data;
    const bytes = new Uint8Array(image.length + 1) as Bytes; bytes.set(image); bytes[image.length] = i;
    files.push(makeEntry(path, bytes, false));
    const m = db.insert('INSERT INTO IndependentMedia(OriginalFilename,FilePath,MimeType,Hash) VALUES(?,?,?,?)', [t.items[i] + '.png', path, 'image/png', await sha256(bytes)]);
    const p = db.insert('INSERT INTO PlaylistItem(Label,Accuracy,EndAction,ThumbnailFilePath) VALUES(?,1,1,?)', [t.items[i], path]);
    db.run('INSERT INTO PlaylistItemIndependentMediaMap VALUES(?,?,40000000)', [p, m]);
    db.run('INSERT INTO TagMap(PlaylistItemId,TagId,Position) VALUES(?,?,?)', [p, list, i]);
  }
  db.raw.exec("COMMIT; UPDATE LastModified SET LastModified=strftime('%Y-%m-%dT%H:%M:%SZ','now')");
  const bytes = db.snapshot(), modified = db.val('SELECT LastModified FROM LastModified');
  db.close();
  const manifest = { name: 'demo.jwlibrary', creationDate: modified, version: 1, type: 0, userDataBackup: { lastModifiedDate: modified, deviceName: 'Demo', databaseName: 'userData.db', hash: await sha256(bytes), schemaVersion: 14 } };
  return writeZip([makeEntry('userData.db', bytes), makeEntry('manifest.json', utf8(JSON.stringify(manifest))), ...files]);
}
