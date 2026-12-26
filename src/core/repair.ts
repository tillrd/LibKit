// Health checks. Each one finds rows, shows examples and fixes them as a single undoable step.
import type { Backup } from './backup';
import type { Ops } from './ops';

export interface Check { id: string; level: 'error' | 'warn' | 'info'; count: number; sample: string[]; safe: boolean }
interface Rule { id: string; level: Check['level']; safe: boolean; find: string; show?: string; fix: (ids: string) => string[]; needs?: string }

const DUP_NOTE = "SELECT n.NoteId id FROM Note n JOIN (SELECT min(NoteId) k,Title t,Content c,LocationId l,BlockIdentifier b FROM Note WHERE trim(ifnull(Title,'')||ifnull(Content,''))<>'' GROUP BY Title,Content,LocationId,BlockIdentifier HAVING count(*)>1) d ON n.Title IS d.t AND n.Content IS d.c AND n.LocationId IS d.l AND n.BlockIdentifier IS d.b WHERE n.NoteId<>d.k";
const SIG = "(SELECT group_concat(s,';') FROM (SELECT BlockType||','||Identifier||','||ifnull(StartToken,'')||','||ifnull(EndToken,'') s FROM BlockRange r WHERE r.UserMarkId=u.UserMarkId ORDER BY 1))";
const USED = 'SELECT LocationId FROM UserMark UNION SELECT LocationId FROM Note WHERE LocationId IS NOT NULL UNION SELECT LocationId FROM Bookmark UNION SELECT PublicationLocationId FROM Bookmark UNION SELECT LocationId FROM InputField UNION SELECT LocationId FROM TagMap WHERE LocationId IS NOT NULL';
const DROP_MARK = (i: string) => [`UPDATE Note SET UserMarkId=NULL WHERE UserMarkId IN ${i}`, `DELETE FROM BlockRange WHERE UserMarkId IN ${i}`, `DELETE FROM UserMark WHERE UserMarkId IN ${i}`];

const RULES: Rule[] = [
  { id: 'lostNotePlace', level: 'error', safe: true, find: 'SELECT NoteId id FROM Note WHERE LocationId IS NOT NULL AND LocationId NOT IN (SELECT LocationId FROM Location)', show: 'SELECT ifnull(Title,Content) FROM Note WHERE NoteId=?', fix: (i) => [`UPDATE Note SET LocationId=NULL,BlockType=0,BlockIdentifier=NULL WHERE NoteId IN ${i}`] },
  { id: 'lostNoteMark', level: 'error', safe: true, find: 'SELECT NoteId id FROM Note WHERE UserMarkId IS NOT NULL AND UserMarkId NOT IN (SELECT UserMarkId FROM UserMark)', show: 'SELECT ifnull(Title,Content) FROM Note WHERE NoteId=?', fix: (i) => [`UPDATE Note SET UserMarkId=NULL WHERE NoteId IN ${i}`] },
  { id: 'lostRanges', level: 'error', safe: true, find: 'SELECT BlockRangeId id FROM BlockRange WHERE UserMarkId NOT IN (SELECT UserMarkId FROM UserMark)', fix: (i) => [`DELETE FROM BlockRange WHERE BlockRangeId IN ${i}`] },
  { id: 'lostMarks', level: 'error', safe: true, find: 'SELECT UserMarkId id FROM UserMark WHERE LocationId NOT IN (SELECT LocationId FROM Location)', fix: DROP_MARK },
  { id: 'lostBookmarks', level: 'error', safe: true, find: 'SELECT BookmarkId id FROM Bookmark WHERE LocationId NOT IN (SELECT LocationId FROM Location) OR PublicationLocationId NOT IN (SELECT LocationId FROM Location)', show: 'SELECT Title FROM Bookmark WHERE BookmarkId=?', fix: (i) => [`DELETE FROM Bookmark WHERE BookmarkId IN ${i}`] },
  { id: 'lostFields', level: 'error', safe: true, find: 'SELECT rowid id FROM InputField WHERE LocationId NOT IN (SELECT LocationId FROM Location)', show: 'SELECT Value FROM InputField WHERE rowid=?', fix: (i) => [`DELETE FROM InputField WHERE rowid IN ${i}`] },
  { id: 'lostTagLinks', level: 'error', safe: true, find: 'SELECT TagMapId id FROM TagMap WHERE TagId NOT IN (SELECT TagId FROM Tag) OR (NoteId IS NOT NULL AND NoteId NOT IN (SELECT NoteId FROM Note)) OR (LocationId IS NOT NULL AND LocationId NOT IN (SELECT LocationId FROM Location))', fix: (i) => [`DELETE FROM TagMap WHERE TagMapId IN ${i}`] },
  { id: 'lostPlaylistLinks', level: 'error', safe: true, needs: 'PlaylistItem', find: 'SELECT TagMapId id FROM TagMap WHERE PlaylistItemId IS NOT NULL AND PlaylistItemId NOT IN (SELECT PlaylistItemId FROM PlaylistItem)', fix: (i) => [`DELETE FROM TagMap WHERE TagMapId IN ${i}`] },
  { id: 'lostCovers', level: 'error', safe: true, needs: 'PlaylistItem', find: 'SELECT PlaylistItemId id FROM PlaylistItem WHERE ThumbnailFilePath IS NOT NULL AND ThumbnailFilePath NOT IN (SELECT FilePath FROM IndependentMedia)', show: 'SELECT Label FROM PlaylistItem WHERE PlaylistItemId=?', fix: (i) => [`UPDATE PlaylistItem SET ThumbnailFilePath=NULL WHERE PlaylistItemId IN ${i}`] },
  { id: 'emptyMarks', level: 'warn', safe: true, find: 'SELECT UserMarkId id FROM UserMark WHERE UserMarkId NOT IN (SELECT UserMarkId FROM BlockRange)', fix: DROP_MARK },
  { id: 'dupMarks', level: 'warn', safe: true, find: `WITH s AS (SELECT u.UserMarkId id,u.LocationId l,${SIG} g FROM UserMark u) SELECT s.id FROM s JOIN (SELECT l,g,min(id) k FROM s WHERE g IS NOT NULL GROUP BY l,g HAVING count(*)>1) d ON s.l=d.l AND s.g=d.g WHERE s.id<>d.k`, fix: (i) => [
    // Notes move to the highlight that stays.
    `UPDATE Note SET UserMarkId=(SELECT min(u.UserMarkId) FROM UserMark u JOIN UserMark o ON o.UserMarkId=Note.UserMarkId AND u.LocationId=o.LocationId WHERE u.UserMarkId NOT IN ${i} AND ${SIG} IS (SELECT group_concat(s,';') FROM (SELECT BlockType||','||Identifier||','||ifnull(StartToken,'')||','||ifnull(EndToken,'') s FROM BlockRange r WHERE r.UserMarkId=o.UserMarkId ORDER BY 1))) WHERE UserMarkId IN ${i}`,
    `DELETE FROM BlockRange WHERE UserMarkId IN ${i}`, `DELETE FROM UserMark WHERE UserMarkId IN ${i}`] },
  { id: 'dupNotes', level: 'warn', safe: true, find: DUP_NOTE, show: 'SELECT ifnull(nullif(Title,\'\'),Content) FROM Note WHERE NoteId=?', fix: (i) => [`DELETE FROM TagMap WHERE NoteId IN ${i}`, `DELETE FROM Note WHERE NoteId IN ${i}`] },
  { id: 'emptyNotes', level: 'info', safe: false, find: "SELECT NoteId id FROM Note WHERE trim(ifnull(Title,''))='' AND trim(ifnull(Content,''))=''", show: 'SELECT Created FROM Note WHERE NoteId=?', fix: (i) => [`DELETE FROM TagMap WHERE NoteId IN ${i}`, `DELETE FROM Note WHERE NoteId IN ${i}`] },
  { id: 'emptyFields', level: 'info', safe: false, find: "SELECT rowid id FROM InputField WHERE trim(Value)=''", fix: (i) => [`DELETE FROM InputField WHERE rowid IN ${i}`] },
  { id: 'unusedTags', level: 'info', safe: false, find: 'SELECT TagId id FROM Tag WHERE Type=1 AND TagId NOT IN (SELECT TagId FROM TagMap)', show: 'SELECT Name FROM Tag WHERE TagId=?', fix: (i) => [`DELETE FROM Tag WHERE TagId IN ${i}`] },
  { id: 'unusedMedia', level: 'info', safe: true, needs: 'IndependentMedia', find: 'SELECT IndependentMediaId id FROM IndependentMedia WHERE IndependentMediaId NOT IN (SELECT IndependentMediaId FROM PlaylistItemIndependentMediaMap) AND FilePath NOT IN (SELECT ThumbnailFilePath FROM PlaylistItem WHERE ThumbnailFilePath IS NOT NULL)', show: 'SELECT OriginalFilename FROM IndependentMedia WHERE IndependentMediaId=?', fix: (i) => [`DELETE FROM IndependentMedia WHERE IndependentMediaId IN ${i}`] },
  // Last: the fixes above can free more places.
  { id: 'unusedPlaces', level: 'info', safe: true, find: '', fix: (i) => [`DELETE FROM Location WHERE LocationId IN ${i}`] },
];

export class Repair {
  constructor(private b: Backup, private ops: Ops) {}
  private rules(): Rule[] {
    const have = this.b.db.tables(), pl = this.b.hasPlaylists();
    return RULES.filter((r) => !r.needs || have.indexOf(r.needs) >= 0).map((r) => (r.id === 'unusedPlaces' ? { ...r, find: `SELECT LocationId id FROM Location WHERE LocationId NOT IN (${USED}${pl ? ' UNION SELECT LocationId FROM PlaylistItemLocationMap' : ''})` } : r));
  }
  private gaps(): number[] { return this.b.db.col('SELECT TagId FROM TagMap GROUP BY TagId HAVING min(Position)<>0 OR max(Position)<>count(*)-1'); }
  private missing(): { id: number; name: string }[] {
    if (!this.b.hasPlaylists()) return [];
    return this.b.db.all('SELECT IndependentMediaId id,OriginalFilename name,FilePath p FROM IndependentMedia').filter((m) => !this.b.pool[m.p]).map((m) => ({ id: m.id, name: m.name }));
  }
  private strays(): string[] { return this.b.extra.filter((n) => n !== 'default_thumbnail.png' && !this.b.dropped[n]); }

  check(): { ok: boolean; checks: Check[] } {
    const db = this.b.db, checks: Check[] = [];
    const bad = db.col('PRAGMA main.quick_check(20)').filter((s) => s !== 'ok');
    if (bad.length) checks.push({ id: 'damage', level: 'error', count: bad.length, sample: bad.slice(0, 5), safe: false });
    for (const r of this.rules()) {
      const ids = db.col(r.find);
      if (ids.length) checks.push({ id: r.id, level: r.level, count: ids.length, safe: r.safe, sample: r.show ? ids.slice(0, 5).map((i) => String(db.val(r.show!, [i]) || '').slice(0, 90)).filter(Boolean) : [] });
    }
    const gaps = this.gaps(), missing = this.missing(), strays = this.strays();
    if (gaps.length) checks.push({ id: 'tagOrder', level: 'info', count: gaps.length, sample: [], safe: true });
    if (missing.length) checks.push({ id: 'missingFiles', level: 'warn', count: missing.length, sample: missing.slice(0, 5).map((m) => m.name), safe: false });
    if (strays.length) checks.push({ id: 'strayFiles', level: 'info', count: strays.length, sample: strays.slice(0, 5), safe: false });
    return { ok: !checks.some((c) => c.level !== 'info'), checks };
  }

  fix(a: { ids: string[] }): number {
    const db = this.b.db, drop = a.ids.indexOf('strayFiles') >= 0 ? this.strays() : [];
    const set = (v: boolean) => drop.forEach((n) => { this.b.dropped[n] = v; });
    const n = db.tx('repair', () => {
      let sum = drop.length;
      for (const r of this.rules()) {
        if (a.ids.indexOf(r.id) < 0) continue;
        const ids = db.col(r.find);
        if (!ids.length) continue;
        sum += ids.length;
        const t = db.ids(ids, '_fix');
        for (const s of r.fix(t)) db.run(s);
      }
      if (a.ids.indexOf('missingFiles') >= 0) {
        const m = this.missing(); sum += m.length;
        const t = db.ids(m.map((x) => x.id), '_miss');
        db.run(`UPDATE PlaylistItem SET ThumbnailFilePath=NULL WHERE ThumbnailFilePath IN (SELECT FilePath FROM IndependentMedia WHERE IndependentMediaId IN ${t})`);
        for (const r of db.all(`SELECT DISTINCT g.TagId tag,x.PlaylistItemId id FROM PlaylistItemIndependentMediaMap x JOIN TagMap g ON g.PlaylistItemId=x.PlaylistItemId WHERE x.IndependentMediaId IN ${t}`)) this.ops.itemDelete({ tag: r.tag, ids: [r.id] });
        db.run(`DELETE FROM PlaylistItemIndependentMediaMap WHERE IndependentMediaId IN ${t}`);
        db.run(`DELETE FROM IndependentMedia WHERE IndependentMediaId IN ${t}`);
      }
      // Any fix can leave gaps, so order is restored every time.
      const gaps = this.gaps();
      if (a.ids.indexOf('tagOrder') >= 0) sum += gaps.length;
      gaps.forEach((t) => this.ops.compact(t));
      return sum;
    }, drop.length ? { undo: () => set(false), redo: () => set(true) } : undefined);
    set(true);
    return n;
  }
}

/** Finds notes with nearly the same text. MinHash with banding keeps it linear on large libraries. */
export function similar(rows: { id: number; t: string }[], level = 0.6): number[][] {
  const H = 24, BAND = 3, seeds: number[] = [];
  for (let i = 0, s = 0x9e3779b9; i < H; i++) { s = Math.imul(s ^ (s >>> 15), 0x85ebca6b) >>> 0; seeds.push(s | 1); }
  const sets: number[][] = [], buckets: { [k: string]: number[] } = Object.create(null);
  rows.forEach((r, n) => {
    const w = (r.t.match(/[\p{L}\p{N}]+/gu) || []) as string[], set: { [h: number]: true } = {};
    // Scripts without spaces give one long word, so fall back to character pairs.
    const units = w.length >= 4 ? w.map((x, i) => x + ' ' + (w[i + 1] || '')) : r.t.length >= 8 ? r.t.replace(/\s+/g, '').split('').map((c, i, a) => c + (a[i + 1] || '')) : [];
    for (const u of units) { let h = 0x811c9dc5; for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u.charCodeAt(i), 0x01000193); set[h >>> 0] = true; }
    const hs = Object.keys(set).map(Number).sort((a, b) => a - b);
    sets.push(hs);
    if (hs.length < 3) return;
    const sig: number[] = [];
    for (let k = 0; k < H; k++) { let m = 0xffffffff; for (const h of hs) { let v = Math.imul(h ^ (h >>> 16), seeds[k]) >>> 0; v = (v ^ (v >>> 13)) >>> 0; if (v < m) m = v; } sig.push(m); }
    for (let b = 0; b < H; b += BAND) { const k = b + ':' + sig.slice(b, b + BAND).join(','); (buckets[k] || (buckets[k] = [])).push(n); }
  });
  const near = (a: number[], b: number[]) => { let i = 0, j = 0, c = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { c++; i++; j++; } else if (a[i] < b[j]) i++; else j++; } return c / (a.length + b.length - c); };
  const parent = rows.map((_, i) => i);
  const root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (const k in buckets) { const l = buckets[k]; for (let i = 1; i < l.length; i++) { const a = root(l[0]), b = root(l[i]); if (a !== b && near(sets[l[0]], sets[l[i]]) >= level) parent[b] = a; } }
  const groups: { [r: number]: number[] } = {};
  rows.forEach((r, i) => { const g = root(i); (groups[g] || (groups[g] = [])).push(r.id); });
  return Object.keys(groups).map((g) => groups[+g]).filter((g) => g.length > 1).sort((a, b) => b.length - a.length);
}
