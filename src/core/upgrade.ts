// Backups from older versions of JW Library. Their content is copied into an empty schema 14 database,
// so everything else in the app works with one structure. The file itself is never changed.
import type { SqlJsStatic } from 'sql.js';
import { Db, type Row } from './db';
import { entryBytes, safeName, type Entry } from './zip';
import { sha256, time, type Bytes } from './bytes';
import { schemaSql } from './schema';

/** What the interface tells about an old backup: its format and how many things had no place in the new one. */
export interface Old { from: number; skipped: number }

const KNOWN: { [table: string]: string[] } = {
  BlockRange: ['BlockRangeId,BlockType,Identifier,StartToken,EndToken,UserMarkId'],
  Bookmark: ['BookmarkId,LocationId,PublicationLocationId,Slot,Title,Snippet,BlockType,BlockIdentifier'],
  Location: ['LocationId,BookNumber,ChapterNumber,DocumentId,Track,IssueTagNumber,KeySymbol,MepsLanguage,Type,Title'],
  Note: ['NoteId,Guid,UserMarkId,LocationId,Title,Content,LastModified,BlockType,BlockIdentifier', 'NoteId,Guid,UserMarkId,LocationId,Title,Content,LastModified,Created,BlockType,BlockIdentifier'],
  Tag: ['TagId,Type,Name', 'TagId,Type,Name,ImageFilename'],
  TagMap: ['TagMapId,Type,TypeId,TagId,Position', 'TagMapId,PlaylistItemId,LocationId,NoteId,TagId,Position'],
  UserMark: ['UserMarkId,ColorIndex,LocationId,StyleIndex,UserMarkGuid,Version'],
  LastModified: ['LastModified'],
};
/** Tables that only some versions have. */
const MAYBE: { [table: string]: string[] } = {
  InputField: ['LocationId,TextTag,Value'],
  PlaylistMedia: ['PlaylistMediaId,MediaType,Label,Filename,LocationId'],
  PlaylistItem: ['PlaylistItemId,Label,AccuracyStatement,StartTimeOffsetTicks,EndTimeOffsetTicks,EndAction,ThumbnailFilename,PlaylistMediaId'],
  PlaylistItemChild: ['PlaylistItemChildId,BaseDurationTicks,MarkerId,MarkerLabel,MarkerStartTimeTicks,MarkerEndTransitionDurationTicks,PlaylistItemId'],
};
const LISTS = ['PlaylistMedia', 'PlaylistItem', 'PlaylistItemChild'];

/** True only when every table is built in a way we know. Anything else is refused, not guessed. */
export function known(db: Db): boolean {
  const have = db.tables().filter((t) => !/^(grdb_|android_)/.test(t)), sorted = (s: string) => s.split(',').sort().join();
  if (db.val("SELECT count(*) FROM main.sqlite_master WHERE type='table' AND sql LIKE 'create virtual%'")) return false;
  if (Object.keys(KNOWN).some((t) => have.indexOf(t) < 0)) return false;
  const lists = LISTS.filter((t) => have.indexOf(t) >= 0).length;
  if (lists && lists < LISTS.length) return false;
  return have.every((t) => (KNOWN[t] || MAYBE[t] || []).some((c) => sorted(c) === sorted(db.columns(t).join())));
}

const MIME: { [ext: string]: string } = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', bmp: 'image/bmp', mp4: 'video/mp4', m4v: 'video/x-m4v', mov: 'video/quicktime', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav' };
/** Length of a still picture when the backup does not say it: 4 seconds, as in JW Library. */
const STILL = 40000000;

export async function upgrade(SQL: SqlJsStatic, old: Db, entries: Entry[], from: number): Promise<{ bytes: Bytes; old: Old }> {
  const has = (t: string) => old.tables().indexOf(t) >= 0, lists = has('PlaylistItem'), fields = has('InputField');
  let skipped = 0;

  // Files of playlists are read first: the work inside the database cannot wait for them.
  const files: { [name: string]: { path: string; hash: string } } = Object.create(null), mediaRows = lists ? old.all('SELECT * FROM PlaylistMedia') : [], itemRows = lists ? old.all('SELECT * FROM PlaylistItem ORDER BY PlaylistItemId') : [];
  for (const name of mediaRows.map((m) => m.Filename).concat(itemRows.map((p) => p.ThumbnailFilename))) {
    if (!safeName(name) || files[name]) continue;
    const e = entries.filter((x) => x.name === name)[0];
    if (e) files[name] = { path: e.name, hash: await sha256(await entryBytes(e)) };
  }

  const db = new Db(SQL, null, false);
  try {
    db.raw.exec(schemaSql());
    db.raw.exec('BEGIN; DELETE FROM Tag');
    const put = (table: string, rows: Row[]) => {
      if (!rows.length) return;
      const cols = Object.keys(rows[0]);
      db.each(`INSERT INTO ${table}(${cols.join()}) VALUES(${cols.map(() => '?').join()})`, (function* () { for (const r of rows) yield cols.map((c) => r[c]); })());
    };

    // Places. The oldest formats could hold the same place many times, the new one allows it once.
    const place = new Map<number, number>(), first = new Map<string, Row>(), places: Row[] = [];
    for (const l of old.all('SELECT * FROM Location ORDER BY LocationId')) {
      const keys: string[] = [], key = (n: string, v: any[]) => keys.push(n + JSON.stringify(v));
      if (l.BookNumber != null && l.ChapterNumber != null && l.KeySymbol != null) key('b', [l.BookNumber, l.ChapterNumber, l.KeySymbol, l.MepsLanguage, l.Type]);
      if (l.KeySymbol != null && l.DocumentId != null && l.Track != null) key('d', [l.KeySymbol, l.IssueTagNumber, l.MepsLanguage, l.DocumentId, l.Track, l.Type]);
      if (!fields) key('a', [l.BookNumber, l.ChapterNumber, l.DocumentId, l.Track, l.IssueTagNumber, l.KeySymbol, l.MepsLanguage, l.Type]);
      const same = keys.map((k) => first.get(k)).filter(Boolean)[0];
      if (same) { if (!same.Title) same.Title = l.Title; place.set(l.LocationId, same.LocationId); continue; }
      keys.forEach((k) => first.set(k, l)); place.set(l.LocationId, l.LocationId); places.push(l);
    }
    put('Location', places);

    // Rows that point at nothing were invisible in JW Library and would only make the new file invalid.
    const marks = old.all('SELECT * FROM UserMark').filter((m) => place.has(m.LocationId)), markIds = new Set(marks.map((m) => m.UserMarkId));
    marks.forEach((m) => { m.LocationId = place.get(m.LocationId); });
    put('UserMark', marks);
    put('BlockRange', old.all('SELECT * FROM BlockRange').filter((r) => markIds.has(r.UserMarkId)));

    /** Without a known kind of block the position inside the page means nothing. The page itself stays. */
    const block = (r: Row) => { if ((r.BlockType !== 1 && r.BlockType !== 2) || r.BlockIdentifier == null) { r.BlockType = 0; r.BlockIdentifier = null; } };
    const notes = old.all('SELECT * FROM Note'), noteIds = new Set(notes.map((n) => n.NoteId));
    for (const n of notes) {
      n.LocationId = place.has(n.LocationId) ? place.get(n.LocationId) : null;
      if (!markIds.has(n.UserMarkId)) n.UserMarkId = null;
      // Old formats do not say when a note was made. Its last change is the closest date there is.
      if (n.Created == null) n.Created = n.LastModified;
      block(n);
    }
    put('Note', notes);

    const slots = new Set<string>(), marked: Row[] = [], late: Row[] = [];
    const slot = (b: Row, n: number) => { const k = b.PublicationLocationId + ':' + n; if (slots.has(k)) return false; slots.add(k); b.Slot = n; marked.push(b); return true; };
    for (const b of old.all('SELECT * FROM Bookmark ORDER BY BookmarkId')) {
      if (!place.has(b.LocationId) || !place.has(b.PublicationLocationId)) continue;
      b.LocationId = place.get(b.LocationId); b.PublicationLocationId = place.get(b.PublicationLocationId); block(b);
      if (!slot(b, b.Slot)) late.push(b);
    }
    // Joined places can bring two bookmarks to one of the ten slots of a publication.
    for (const b of late) { let n = 0; while (n < 10 && !slot(b, n)) n++; if (n === 10) skipped++; }
    put('Bookmark', marked);

    if (fields) {
      const seen = new Map<string, string>(), rows: Row[] = [];
      for (const f of old.all('SELECT * FROM InputField')) {
        if (!place.has(f.LocationId)) continue;
        f.LocationId = place.get(f.LocationId); const k = f.LocationId + ':' + f.TextTag;
        if (seen.has(k)) { if (seen.get(k) !== f.Value) skipped++; continue; }
        seen.set(k, f.Value); rows.push(f);
      }
      put('InputField', rows);
    }

    const tags = old.all('SELECT TagId,Type,Name FROM Tag'), good = tags.filter((t) => t.Type === 0 || t.Type === 1 || t.Type === 2), tagIds = new Set(good.map((t) => t.TagId));
    skipped += tags.length - good.length;
    put('Tag', good);
    if (!good.some((t) => t.Type === 0)) db.run("INSERT INTO Tag(Type,Name) VALUES(0,'Favorite')");

    const items = new Set<number>();
    if (lists) {
      const media: { [path: string]: number } = Object.create(null), byId = new Map(mediaRows.map((m) => [m.PlaylistMediaId, m]));
      const children = new Map<number, Row[]>();
      for (const c of old.all('SELECT * FROM PlaylistItemChild ORDER BY PlaylistItemChildId')) { const l = children.get(c.PlaylistItemId); if (l) l.push(c); else children.set(c.PlaylistItemId, [c]); }
      const file = (name: any, label: any, mime?: string): string | null => {
        const f = name && files[name]; if (!f) return null;
        if (!media[f.path]) media[f.path] = db.insert('INSERT INTO IndependentMedia(OriginalFilename,FilePath,MimeType,Hash) VALUES(?,?,?,?)', [label || name, f.path, MIME[(/\.([a-z0-9]+)$/i.exec(name) || ['', ''])[1].toLowerCase()] || mime || 'application/octet-stream', f.hash]);
        return f.path;
      };
      for (const p of itemRows) {
        const m = byId.get(p.PlaylistMediaId), at = m && place.get(m.LocationId), path = m && at == null ? file(m.Filename, m.Label) : null;
        if (!m || (at == null && !path)) { skipped++; continue; }
        const kids = children.get(p.PlaylistItemId) || [], whole = kids.filter((c) => c.MarkerId == null)[0], ticks = whole ? whole.BaseDurationTicks : null;
        db.run('INSERT INTO PlaylistItem(PlaylistItemId,Label,StartTrimOffsetTicks,EndTrimOffsetTicks,Accuracy,EndAction,ThumbnailFilePath) VALUES(?,?,?,?,?,?,?)',
          [p.PlaylistItemId, p.Label, p.StartTimeOffsetTicks, p.EndTimeOffsetTicks, p.AccuracyStatement === 2 ? 2 : 1, p.EndAction, file(p.ThumbnailFilename, null, 'image/jpeg')]);
        if (at != null) db.run('INSERT INTO PlaylistItemLocationMap VALUES(?,?,?,?)', [p.PlaylistItemId, at, m.MediaType, ticks]);
        else db.run('INSERT INTO PlaylistItemIndependentMediaMap VALUES(?,?,?)', [p.PlaylistItemId, media[path!], ticks || STILL]);
        for (const c of kids) if (c.MarkerId != null) db.run('INSERT OR IGNORE INTO PlaylistItemMarker(PlaylistItemId,Label,StartTimeTicks,DurationTicks,EndTransitionDurationTicks) VALUES(?,?,?,?,?)', [p.PlaylistItemId, c.MarkerLabel, c.MarkerStartTimeTicks, c.BaseDurationTicks, c.MarkerEndTransitionDurationTicks || 0]);
        items.add(p.PlaylistItemId);
      }
    }

    // The first format kept the kind of the tagged thing in a number: 0 is a place, 1 is a note.
    const next = new Map<number, number>(), linked = new Set<string>(), links: Row[] = [];
    for (const r of old.all('SELECT * FROM TagMap ORDER BY TagId,Position,TagMapId')) {
      if (!tagIds.has(r.TagId)) continue;
      const typed = 'TypeId' in r, note = typed ? (r.Type === 1 ? r.TypeId : null) : r.NoteId, loc = typed ? (r.Type === 0 ? r.TypeId : null) : r.LocationId, item = typed ? null : r.PlaylistItemId;
      if (typed && r.Type !== 0 && r.Type !== 1) { skipped++; continue; }
      if (note != null ? !noteIds.has(note) : loc != null ? !place.has(loc) : !items.has(item)) continue;
      const at = loc != null ? place.get(loc)! : null, k = r.TagId + (note != null ? ':n' + note : ':l' + at);
      if (item == null) { if (linked.has(k)) continue; linked.add(k); }
      const n = next.get(r.TagId) || 0; next.set(r.TagId, n + 1);
      links.push({ TagMapId: r.TagMapId, PlaylistItemId: item, LocationId: at, NoteId: note, TagId: r.TagId, Position: n });
    }
    put('TagMap', links);

    const when = (old.col('SELECT LastModified FROM LastModified') as string[]).sort((a, b) => time(b) - time(a))[0];
    if (when) db.run('UPDATE LastModified SET LastModified=?', [when]);
    db.raw.exec('COMMIT');
    if (db.all('PRAGMA foreign_key_check').length) throw new Error('foreign keys');
    return { bytes: db.snapshot(), old: { from, skipped } };
  } finally { db.close(); }
}
