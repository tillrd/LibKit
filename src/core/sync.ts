// Comparing two backups and copying chosen items between them.
// The same code shows "what changed", merges files, copies selected items and restores old versions.
import type { Backup } from './backup';
import type { Db, Row } from './db';
import type { Ops } from './ops';
import { fold, nowIso, time, uuid } from './bytes';
import { RESERVED, safeName } from './zip';

export type ItemKind = 'note' | 'mark' | 'bookmark' | 'field' | 'tag' | 'playlist';
export type Policy = 'newest' | 'mine' | 'theirs' | 'both' | 'restore';
export interface Item {
  i: number; kind: ItemKind; key: string; state: 'here' | 'there' | 'diff';
  /** Row ids on each side. */
  a?: number; b?: number;
  title: string; here?: string; there?: string; color?: number; colorThere?: number; tags?: string; newer?: 'here' | 'there';
  loc?: Row;
}
export interface ItemFilter { kind?: ItemKind; state?: Item['state']; q?: string; color?: number; tag?: string }

const lk = (l: string) => `ifnull(${l}.BookNumber,0)||'|'||ifnull(${l}.ChapterNumber,0)||'|'||ifnull(${l}.DocumentId,0)||'|'||ifnull(${l}.Track,0)||'|'||${l}.IssueTagNumber||'|'||ifnull(${l}.KeySymbol,'')||'|'||ifnull(${l}.MepsLanguage,-1)||'|'||${l}.Type`;
const LC = 'l.BookNumber book,l.ChapterNumber chapter,l.DocumentId doc,l.Track track,l.IssueTagNumber issue,l.KeySymbol pub,l.MepsLanguage lang,l.Type ltype,l.Title ltitle';
const pickLoc = (r: Row): Row => ({ book: r.book, chapter: r.chapter, doc: r.doc, track: r.track, issue: r.issue, pub: r.pub, lang: r.lang, ltype: r.ltype, ltitle: r.ltitle, btype: r.btype, block: r.block });

export function compare(here: Backup, other: Db, otherHasPlaylists: boolean, sameFile: boolean): Item[] {
  const db = here.db, out: Item[] = [];
  const push = (x: Omit<Item, 'i'>) => { out.push({ i: out.length, ...x }); };
  db.attached(other, () => {
    // Notes
    const N = (s: string, id: string) => `SELECT n.NoteId id,n.Guid key,ifnull(n.Title,'') t,ifnull(n.Content,'') c,n.LastModified m,n.BlockType btype,n.BlockIdentifier block,u.ColorIndex color,${LC},(SELECT group_concat(g.Name,', ') FROM ${s}.TagMap x JOIN ${s}.Tag g ON g.TagId=x.TagId WHERE x.NoteId=n.NoteId) tags
      FROM ${s}.Note n LEFT JOIN ${s}.Location l ON l.LocationId=n.LocationId LEFT JOIN ${s}.UserMark u ON u.UserMarkId=n.UserMarkId WHERE n.NoteId IN (${id})`;
    const only = (t: string, id: string, g: string, a: string, b: string) => `SELECT ${id} FROM ${a}.${t} WHERE ${g} NOT IN (SELECT ${g} FROM ${b}.${t})`;
    for (const [s, o, st] of [['main', 'src', 'here'], ['src', 'main', 'there']] as const) {
      for (const r of db.all(N(s, only('Note', 'NoteId', 'Guid', s, o)))) push({ kind: 'note', key: r.key, state: st, [st === 'here' ? 'a' : 'b']: r.id, title: r.t, [st]: r.c, color: r.color == null ? undefined : r.color, tags: r.tags || '', loc: pickLoc(r) } as Omit<Item, 'i'>);
    }
    const T = (s: string) => `SELECT n.Guid||char(1)||g.Name k FROM ${s}.TagMap x JOIN ${s}.Note n ON n.NoteId=x.NoteId JOIN ${s}.Tag g ON g.TagId=x.TagId`;
    const changed: { [g: string]: true } = Object.create(null);
    for (const q of [`${T('main')} EXCEPT ${T('src')}`, `${T('src')} EXCEPT ${T('main')}`]) for (const k of db.col(q)) changed[(k as string).split('\x01')[0]] = true;
    for (const g of db.col(`SELECT a.Guid FROM main.Note a JOIN src.Note b ON a.Guid=b.Guid LEFT JOIN main.UserMark u ON u.UserMarkId=a.UserMarkId LEFT JOIN src.UserMark v ON v.UserMarkId=b.UserMarkId LEFT JOIN main.Location l ON l.LocationId=a.LocationId LEFT JOIN src.Location k ON k.LocationId=b.LocationId
      WHERE ifnull(a.Title,'')<>ifnull(b.Title,'') OR ifnull(a.Content,'')<>ifnull(b.Content,'') OR u.ColorIndex IS NOT v.ColorIndex OR a.BlockIdentifier IS NOT b.BlockIdentifier ${sameFile ? `OR ${lk('l')} IS NOT ${lk('k')}` : ''}`)) changed[g] = true;
    const guids = Object.keys(changed);
    if (guids.length) {
      db.raw.exec('CREATE TEMP TABLE IF NOT EXISTS _keys(k TEXT PRIMARY KEY); DELETE FROM temp._keys');
      db.each('INSERT OR IGNORE INTO temp._keys VALUES(?)', guids.map((g) => [g]));
      const side = (s: string) => { const m: { [k: string]: Row } = Object.create(null); for (const r of db.all(N(s, `SELECT NoteId FROM ${s}.Note WHERE Guid IN (SELECT k FROM temp._keys)`))) m[r.key] = r; return m; };
      const A = side('main'), B = side('src');
      for (const g of guids) {
        const a = A[g], b = B[g];
        if (!a || !b) continue;
        const full = (r: Row) => (r.t ? r.t + '\n' : '') + r.c + (r.tags ? '\n[' + r.tags + ']' : '');
        push({ kind: 'note', key: g, state: 'diff', a: a.id, b: b.id, title: a.t || b.t, here: full(a), there: full(b), color: a.color == null ? undefined : a.color, colorThere: b.color == null ? undefined : b.color, tags: b.tags || a.tags || '', newer: time(a.m) >= time(b.m) ? 'here' : 'there', loc: pickLoc(a) });
      }
    }
    // Highlights
    const M = (s: string, id: string) => `SELECT u.UserMarkId id,u.UserMarkGuid key,u.ColorIndex color,(SELECT BlockType FROM ${s}.BlockRange r WHERE r.UserMarkId=u.UserMarkId LIMIT 1) btype,(SELECT min(Identifier) FROM ${s}.BlockRange r WHERE r.UserMarkId=u.UserMarkId) block,${LC} FROM ${s}.UserMark u JOIN ${s}.Location l ON l.LocationId=u.LocationId WHERE u.UserMarkId IN (${id})`;
    for (const [s, o, st] of [['main', 'src', 'here'], ['src', 'main', 'there']] as const)
      for (const r of db.all(M(s, only('UserMark', 'UserMarkId', 'UserMarkGuid', s, o)))) push({ kind: 'mark', key: r.key, state: st, [st === 'here' ? 'a' : 'b']: r.id, title: '', color: r.color, loc: pickLoc(r) } as Omit<Item, 'i'>);
    const R = (s: string) => `SELECT u.UserMarkGuid g,r.BlockType,r.Identifier,r.StartToken,r.EndToken FROM ${s}.BlockRange r JOIN ${s}.UserMark u ON u.UserMarkId=r.UserMarkId`;
    const same = 'IN (SELECT UserMarkGuid FROM main.UserMark INTERSECT SELECT UserMarkGuid FROM src.UserMark)';
    const md: { [g: string]: true } = Object.create(null);
    for (const g of db.col('SELECT a.UserMarkGuid FROM main.UserMark a JOIN src.UserMark b ON a.UserMarkGuid=b.UserMarkGuid WHERE a.ColorIndex<>b.ColorIndex')) md[g] = true;
    for (const q of [`SELECT g FROM (${R('main')} EXCEPT ${R('src')}) WHERE g ${same}`, `SELECT g FROM (${R('src')} EXCEPT ${R('main')}) WHERE g ${same}`]) for (const g of db.col(q)) md[g] = true;
    for (const g of Object.keys(md)) {
      const a = db.one(M('main', `SELECT UserMarkId FROM main.UserMark WHERE UserMarkGuid=?`), [g])!, b = db.one(M('src', `SELECT UserMarkId FROM src.UserMark WHERE UserMarkGuid=?`), [g])!;
      push({ kind: 'mark', key: g, state: 'diff', a: a.id, b: b.id, title: '', color: a.color, colorThere: b.color, loc: pickLoc(a) });
    }
    // Small tables are compared in memory.
    const both = (kind: ItemKind, sql: (s: string) => string, view: (r: Row) => string, many = false) => {
      const side = (s: string) => { const m: { [k: string]: Row } = Object.create(null); for (const r of db.all(sql(s))) { let k = r.key; for (let n = 2; many && m[k]; n++) k = r.key + '\x01' + n; m[k] = r; } return m; };
      const A = side('main'), B = side('src');
      for (const k in A) {
        const a = A[k], b = B[k];
        if (!b) push({ kind, key: k, state: 'here', a: a.id, title: a.title || '', here: view(a), loc: a.pub !== undefined ? pickLoc(a) : undefined });
        else if (view(a) !== view(b)) push({ kind, key: k, state: 'diff', a: a.id, b: b.id, title: a.title || b.title || '', here: view(a), there: view(b), loc: a.pub !== undefined ? pickLoc(a) : undefined });
      }
      for (const k in B) if (!A[k]) push({ kind, key: k, state: 'there', b: B[k].id, title: B[k].title || '', there: view(B[k]), loc: B[k].pub !== undefined ? pickLoc(B[k]) : undefined });
    };
    both('bookmark', (s) => `SELECT b.BookmarkId id,b.Slot||'#'||${lk('p')} key,b.Title title,b.Snippet snippet,${lk('l')} place,b.BlockType btype,b.BlockIdentifier block,${LC} FROM ${s}.Bookmark b JOIN ${s}.Location l ON l.LocationId=b.LocationId JOIN ${s}.Location p ON p.LocationId=b.PublicationLocationId`, (r) => `${r.title}\n${r.snippet || ''}\n${r.chapter || ''}${r.block ? ':' + r.block : ''}`.trim());
    both('field', (s) => `SELECT i.rowid id,i.TextTag||'#'||${lk('l')} key,i.Value v,${LC} FROM ${s}.InputField i JOIN ${s}.Location l ON l.LocationId=i.LocationId`, (r) => r.v);
    both('tag', (s) => `SELECT TagId id,Type||'#'||Name key,Name title FROM ${s}.Tag`, () => '');
    if (otherHasPlaylists && here.hasPlaylists()) {
      both('playlist', (s) => `SELECT p.PlaylistItemId id,g.Name||'#'||p.Label||'#'||ifnull(p.StartTrimOffsetTicks,'')||'#'||ifnull(p.EndTrimOffsetTicks,'')||'#'||ifnull((SELECT i.Hash FROM ${s}.PlaylistItemIndependentMediaMap x JOIN ${s}.IndependentMedia i ON i.IndependentMediaId=x.IndependentMediaId WHERE x.PlaylistItemId=p.PlaylistItemId LIMIT 1),'')||'#'||ifnull((SELECT ${lk('l')} FROM ${s}.PlaylistItemLocationMap x JOIN ${s}.Location l ON l.LocationId=x.LocationId WHERE x.PlaylistItemId=p.PlaylistItemId LIMIT 1),'') key,
        p.Label title,g.Name list,p.EndAction e FROM ${s}.TagMap m JOIN ${s}.PlaylistItem p ON p.PlaylistItemId=m.PlaylistItemId JOIN ${s}.Tag g ON g.TagId=m.TagId ORDER BY m.TagId,m.Position`, (r) => r.list, true); // the same item may stand in a list more than once
    }
  });
  return out;
}

export function filterItems(items: Item[], f: ItemFilter): Item[] {
  const q = fold(f.q || '').trim(), tag = fold(f.tag || '').trim();
  return items.filter((x) => (!f.kind || x.kind === f.kind) && (!f.state || x.state === f.state) && (f.color == null || x.color === f.color || x.colorThere === f.color)
    && (!tag || fold(x.tags).split(', ').indexOf(tag) >= 0) && (!q || fold([x.title, x.here, x.there, x.tags, x.loc && x.loc.ltitle, x.loc && x.loc.pub].join('\n')).indexOf(q) >= 0));
}

export interface TakeResult { added: number; updated: number; removed: number; skipped: number }

/** A highlight with all that is needed to put it back: its words and the notes that belong to it. */
export interface MarkSide { guid: string; color: number; style: number; version: number; ranges: Row[]; notes: string[] }
/** Highlights that cannot both stay: they cover the same words, or one was changed in two places. */
export interface MarkHit { at: number; loc?: Row; mine: MarkSide[]; his: MarkSide }
/** What a joint merge wants to know about each file. */
export interface TakeLog { notes: number[]; hits: MarkHit[]; marks: string[] }

const side = (db: Db, s: string, id: number): MarkSide => {
  const u = db.one(`SELECT * FROM ${s}.UserMark WHERE UserMarkId=?`, [id])!;
  return { guid: u.UserMarkGuid, color: u.ColorIndex, style: u.StyleIndex, version: u.Version, ranges: db.all(`SELECT BlockType,Identifier,StartToken,EndToken FROM ${s}.BlockRange WHERE UserMarkId=? ORDER BY 1,2,3,4`, [id]), notes: db.col(`SELECT Guid FROM ${s}.Note WHERE UserMarkId=?`, [id]) };
};
/** Two highlights with the same sign look the same to the reader. */
export const sign = (m: MarkSide) => m.color + JSON.stringify(m.ranges);
/** Highlights of the open backup that touch the same words. */
function touching(db: Db, l: number, ranges: Row[], except = 0): number[] {
  const o: number[] = [];
  for (const r of ranges)
    for (const u of db.col('SELECT r.UserMarkId FROM main.UserMark u JOIN main.BlockRange r ON r.UserMarkId=u.UserMarkId WHERE u.LocationId=? AND u.UserMarkId<>? AND r.BlockType=? AND r.Identifier=? AND ifnull(r.StartToken,0)<=ifnull(?,1e9) AND ifnull(r.EndToken,1e9)>=ifnull(?,0)', [l, except, r.BlockType, r.Identifier, r.EndToken, r.StartToken])) if (o.indexOf(u) < 0) o.push(u);
  return o;
}
export function marksAt(db: Db, l: number): MarkSide[] { return db.col('SELECT UserMarkId FROM main.UserMark WHERE LocationId=?', [l]).map((id) => side(db, 'main', id)); }
/** Puts highlights in the place of those that cover the same words. */
export function putMarks(db: Db, l: number, marks: MarkSide[]): number {
  if (!db.val('SELECT 1 FROM Location WHERE LocationId=?', [l])) return 0;
  let n = 0;
  const done: number[] = []; // highlights of one backup may overlap each other, and all of them stay
  for (const m of marks) {
    const old = touching(db, l, m.ranges).filter((id) => done.indexOf(id) < 0), same = db.val('SELECT UserMarkId FROM UserMark WHERE UserMarkGuid=?', [m.guid]);
    const equal = old.filter((id) => sign(side(db, 'main', id)) === sign(m))[0];
    if (equal) { done.push(equal); continue; }
    if (same && old.indexOf(same) < 0) old.push(same);
    const tmp = db.insert('INSERT INTO UserMark(ColorIndex,LocationId,StyleIndex,UserMarkGuid,Version) VALUES(?,?,?,?,?)', [m.color, l, m.style, uuid(), m.version]); done.push(tmp);
    for (const r of m.ranges) db.run('INSERT INTO BlockRange(BlockType,Identifier,StartToken,EndToken,UserMarkId) VALUES(?,?,?,?,?)', [r.BlockType, r.Identifier, r.StartToken, r.EndToken, tmp]);
    const ids = db.ids(old, '_hit');
    db.run(`UPDATE Note SET UserMarkId=? WHERE UserMarkId IN ${ids}`, [tmp]);
    db.run(`DELETE FROM BlockRange WHERE UserMarkId IN ${ids}`); db.run(`DELETE FROM UserMark WHERE UserMarkId IN ${ids}`);
    db.run('UPDATE UserMark SET UserMarkGuid=? WHERE UserMarkId=?', [m.guid, tmp]);
    for (const g of m.notes) db.run('UPDATE Note SET UserMarkId=? WHERE Guid=? AND LocationId=?', [tmp, g, l]);
    n++;
  }
  return n;
}

/** Added notes that say the same at the same place as another note go into it, with their tags. Such twins come from notes that were made or imported on each device. */
export function joinTwins(db: Db, ops: Ops, added: number[]): number {
  if (!added.length) return 0;
  const fresh = new Set(added), first = new Map<string, Row>(), gone: number[] = [];
  for (const r of db.all("SELECT NoteId id,ifnull(Title,'') t,ifnull(Content,'') c,LocationId l,BlockType k,BlockIdentifier b,UserMarkId um FROM main.Note ORDER BY NoteId")) {
    if (!(r.t + r.c).trim()) continue;
    const key = [r.l, r.k, r.b, r.t.length, r.t, r.c].join('|'), twin = first.get(key);
    if (!twin) { first.set(key, r); continue; }
    if (!fresh.has(r.id)) continue;
    for (const t of db.col('SELECT TagId FROM main.TagMap WHERE NoteId=? ORDER BY TagId', [r.id])) ops.tagOn(t, 'NoteId', twin.id);
    if (twin.um == null && r.um != null) { twin.um = r.um; db.run('UPDATE main.Note SET UserMarkId=? WHERE NoteId=?', [r.um, twin.id]); }
    gone.push(r.id);
  }
  return gone.length ? ops.notesDelete({ ids: gone }) : 0;
}

export function take(here: Backup, ops: Ops, other: Backup, items: Item[], policy: Policy, own: { [i: number]: Policy } = {}, label = 'merge', log?: TakeLog): TakeResult {
  const db = here.db, res: TakeResult = { added: 0, updated: 0, removed: 0, skipped: 0 };
  if (!items.length) return res;
  const added: number[] = [];
  return db.attached(other.db, () => db.tx(label, () => {
    const cols = (t: string) => { const o = db.columns(t, 'src'); return db.columns(t).filter((c) => o.indexOf(c) >= 0); };
    const cache: { [t: string]: string[] } = {};
    /** Copies one row, replacing the given columns. */
    const copy = (t: string, r: Row, set: Row, drop: string): number => {
      const c = (cache[t] || (cache[t] = cols(t))).filter((x) => x !== drop);
      return db.insert(`INSERT INTO main.${t}(${c.join(',')}) VALUES(${c.map(() => '?').join(',')})`, c.map((x) => (x in set ? set[x] : r[x])));
    };
    // Locations are matched by meaning, never by id.
    const byKey: { [k: string]: number } = Object.create(null), byBook: { [k: string]: number } = Object.create(null), locs: { [id: number]: number } = {};
    const bk = (r: Row) => [r.BookNumber, r.ChapterNumber, r.KeySymbol, r.MepsLanguage, r.Type].join('|');
    for (const r of db.all(`SELECT l.LocationId id,${lk('l')} k,BookNumber,ChapterNumber,KeySymbol,MepsLanguage,Type FROM main.Location l`)) { byKey[r.k] = r.id; if (r.BookNumber && r.ChapterNumber) byBook[bk(r)] = r.id; }
    const loc = (id: number | null): number | null => {
      if (id == null) return null;
      if (locs[id]) return locs[id];
      const r = db.one(`SELECT l.*,${lk('l')} k FROM src.Location l WHERE LocationId=?`, [id]);
      if (!r) return null;
      const f = byKey[r.k] || (r.BookNumber && r.ChapterNumber && byBook[bk(r)]);
      const n = f || copy('Location', r, {}, 'LocationId');
      byKey[r.k] = n; if (r.BookNumber && r.ChapterNumber) byBook[bk(r)] = n;
      return (locs[id] = n);
    };
    const overlaps = (src: number, l: number, except: number): number[] => touching(db, l, db.all('SELECT * FROM src.BlockRange WHERE UserMarkId=?', [src]), except);
    const hits = (mine: number[], src: number, at: number, where?: Row) => {
      if (!log) return;
      const his = side(db, 'src', src), l = mine.map((id) => side(db, 'main', id));
      if (l.length > 1 || sign(l[0]) !== sign(his)) log.hits.push({ at, loc: where, mine: l, his });
    };
    const ranges = (src: number, dst: number) => { for (const r of db.all('SELECT * FROM src.BlockRange WHERE UserMarkId=?', [src])) copy('BlockRange', r, { UserMarkId: dst }, 'BlockRangeId'); };
    const fresh: { [id: number]: boolean } = {};
    const mark = (id: number, p: Policy, count = false, where?: Row): number | null => {
      const r = db.one('SELECT * FROM src.UserMark WHERE UserMarkId=?', [id]);
      if (!r) return null;
      const have = db.one('SELECT UserMarkId id,ColorIndex c FROM main.UserMark WHERE UserMarkGuid=?', [r.UserMarkGuid]);
      const l = loc(r.LocationId)!;
      if (have) {
        if (p === 'theirs' || p === 'restore') {
          db.run('UPDATE main.UserMark SET ColorIndex=?,LocationId=?,StyleIndex=? WHERE UserMarkId=?', [r.ColorIndex, l, r.StyleIndex, have.id]);
          const sig = (s: string, i: number) => JSON.stringify(db.all(`SELECT BlockType,Identifier,StartToken,EndToken FROM ${s}.BlockRange WHERE UserMarkId=? ORDER BY 1,2,3`, [i]));
          if (sig('main', have.id) !== sig('src', id)) { db.run('DELETE FROM main.BlockRange WHERE UserMarkId=?', [have.id]); ranges(id, have.id); }
          if (count) res.updated++;
        } else if (count) { res.skipped++; hits([have.id], id, db.val('SELECT LocationId FROM main.UserMark WHERE UserMarkId=?', [have.id]), where); }
        return have.id;
      }
      // Highlights may not cover the same words twice. Restoring puts back exactly what the file had.
      // Overlaps that already exist inside the other file are kept as they are.
      const hit = p === 'restore' ? [] : overlaps(id, l, 0).filter((u) => !fresh[u]);
      if (hit.length) {
        if (p !== 'theirs') { if (count) { res.skipped++; hits(hit, id, l, where); } return hit[0]; }
        const n = copy('UserMark', r, { LocationId: l }, 'UserMarkId'); fresh[n] = true;
        const ids = db.ids(hit, '_hit');
        db.run(`UPDATE main.Note SET UserMarkId=? WHERE UserMarkId IN ${ids}`, [n]);
        db.run(`DELETE FROM main.BlockRange WHERE UserMarkId IN ${ids}`); db.run(`DELETE FROM main.UserMark WHERE UserMarkId IN ${ids}`);
        ranges(id, n); if (count) res.updated++;
        return n;
      }
      const n = copy('UserMark', r, { LocationId: l }, 'UserMarkId'); fresh[n] = true;
      ranges(id, n); if (count) res.added++; if (log) log.marks.push(r.UserMarkGuid);
      return n;
    };
    const tags = (src: number, dst: number, exact: boolean) => {
      const want = db.all('SELECT t.Type,t.Name FROM src.TagMap m JOIN src.Tag t ON t.TagId=m.TagId WHERE m.NoteId=?', [src]).map((t) => ops.tagId(t.Type, t.Name));
      if (exact) for (const t of db.col('SELECT TagId FROM main.TagMap WHERE NoteId=?', [dst])) if (want.indexOf(t) < 0) { db.run('DELETE FROM main.TagMap WHERE NoteId=? AND TagId=?', [dst, t]); ops.compact(t); }
      for (const t of want) ops.tagOn(t, 'NoteId', dst);
    };
    const files: { [p: string]: string } = {};
    const media = (path: string | null): { id: number; path: string } | null => {
      if (!path) return null;
      const r = db.one('SELECT * FROM src.IndependentMedia WHERE FilePath=?', [path]);
      if (!r) return null;
      const have = db.one('SELECT IndependentMediaId id,FilePath path FROM main.IndependentMedia WHERE Hash=?', [r.Hash]);
      if (have) { files[path] = have.path; return have as { id: number; path: string }; }
      let to = path;
      // A file must never take the place of the database or the manifest.
      if (!safeName(to) || RESERVED.test(to) || to.toLowerCase() === here.dbName.toLowerCase() || db.val('SELECT 1 FROM main.IndependentMedia WHERE FilePath=?', [to]) || (here.pool[to] && other.pool[path] && here.pool[to].crc !== other.pool[path].crc)) to = uuid().toLowerCase() + (/\.[a-z0-9]{1,8}$/i.exec(path) || [''])[0];
      if (other.pool[path]) here.pool[to] = { ...other.pool[path], name: to };
      return { path: to, id: copy('IndependentMedia', r, { FilePath: to }, 'IndependentMediaId') };
    };

    const gone: { [k in ItemKind]?: number[] } = {};
    // Bookmarks swap slots, so items to delete go first.
    for (const x of items) if (x.state === 'here') { if ((own[x.i] || policy) === 'restore') (gone[x.kind] || (gone[x.kind] = [])).push(x.a!); else res.skipped++; }
    if (gone.note) res.removed += ops.notesDelete({ ids: gone.note });
    if (gone.mark) res.removed += ops.marksDelete({ ids: gone.mark });
    if (gone.bookmark) res.removed += ops.bookmarksDelete({ ids: gone.bookmark });
    if (gone.field) res.removed += ops.fieldsDelete({ ids: gone.field });
    if (gone.tag) res.removed += ops.tagsDelete({ ids: gone.tag });
    if (gone.playlist) for (const id of gone.playlist) { const t = db.val('SELECT TagId FROM main.TagMap WHERE PlaylistItemId=?', [id]); if (t) res.removed += ops.itemDelete({ tag: t, ids: [id] }); }

    const rank: { [k in ItemKind]: number } = { tag: 0, mark: 1, note: 2, bookmark: 3, field: 4, playlist: 5 };
    for (const x of items.filter((y) => y.state !== 'here').sort((p, q) => rank[p.kind] - rank[q.kind] || p.i - q.i)) {
      const p = own[x.i] || policy;
      if (x.kind === 'mark') { mark(x.b!, p, true, x.loc); continue; }
      if (x.kind === 'tag') { const [t, ...n] = x.key.split('#'); ops.tagId(+t, n.join('#')); res.added++; continue; }
      if (x.kind === 'note') {
        const r = db.one('SELECT * FROM src.Note WHERE NoteId=?', [x.b!])!;
        const mine = db.one('SELECT NoteId id,LastModified m,UserMarkId um FROM main.Note WHERE Guid=?', [r.Guid]);
        const wins = p === 'theirs' || p === 'restore' || (p === 'newest' && mine && time(r.LastModified) > time(mine.m));
        if (mine && p !== 'both' && !wins) {
          if (p === 'newest') tags(x.b!, mine.id, false);
          res.skipped++; continue;
        }
        const um = r.UserMarkId == null ? null : mark(r.UserMarkId, p === 'restore' ? p : wins ? 'theirs' : p);
        const set: Row = { LocationId: loc(r.LocationId), UserMarkId: um };
        if (mine && p !== 'both') {
          db.run('UPDATE main.Note SET Title=?,Content=?,LastModified=?,Created=?,LocationId=?,UserMarkId=?,BlockType=?,BlockIdentifier=? WHERE NoteId=?', [r.Title, r.Content, r.LastModified, r.Created, set.LocationId, um == null && p !== 'restore' ? mine.um : um, r.BlockType, r.BlockIdentifier, mine.id]);
          tags(x.b!, mine.id, p === 'restore'); res.updated++;
        } else {
          if (mine) set.Guid = uuid();
          const id = copy('Note', r, set, 'NoteId'); tags(x.b!, id, false); res.added++;
          if (!mine && p !== 'restore') added.push(id);
        }
        continue;
      }
      if (x.kind === 'field') {
        const r = db.one('SELECT * FROM src.InputField WHERE rowid=?', [x.b!])!, l = loc(r.LocationId)!;
        const have = db.one('SELECT rowid id,Value v FROM main.InputField WHERE LocationId=? AND TextTag=?', [l, r.TextTag]);
        if (!have) { db.run('INSERT INTO main.InputField(LocationId,TextTag,Value) VALUES(?,?,?)', [l, r.TextTag, r.Value]); res.added++; }
        // Answers have no date. "Both" keeps both texts; "newest" only fills an empty answer.
        else if (p === 'theirs' || p === 'restore' || !have.v.trim()) { db.run('UPDATE main.InputField SET Value=? WHERE rowid=?', [r.Value, have.id]); res.updated++; }
        else if (p === 'both' && have.v !== r.Value) { db.run('UPDATE main.InputField SET Value=? WHERE rowid=?', [have.v + '\n\n' + r.Value, have.id]); res.updated++; }
        else res.skipped++;
        continue;
      }
      if (x.kind === 'bookmark') {
        const r = db.one('SELECT * FROM src.Bookmark WHERE BookmarkId=?', [x.b!])!;
        const l = loc(r.LocationId)!, pub = loc(r.PublicationLocationId)!;
        const at = db.val('SELECT BookmarkId FROM main.Bookmark WHERE PublicationLocationId=? AND Slot=?', [pub, r.Slot]);
        const twin = db.val('SELECT BookmarkId FROM main.Bookmark WHERE LocationId=? AND PublicationLocationId=? AND BlockIdentifier IS ?', [l, pub, r.BlockIdentifier]);
        if (at && (p === 'theirs' || p === 'restore')) { db.run('UPDATE main.Bookmark SET LocationId=?,Title=?,Snippet=?,BlockType=?,BlockIdentifier=? WHERE BookmarkId=?', [l, r.Title, r.Snippet, r.BlockType, r.BlockIdentifier, at]); res.updated++; continue; }
        const slot = twin && p !== 'restore' ? -1 : ops.freeSlot(pub, r.Slot);
        if (slot < 0 || (at && p === 'mine')) { res.skipped++; continue; }
        copy('Bookmark', r, { LocationId: l, PublicationLocationId: pub, Slot: slot }, 'BookmarkId'); res.added++;
        continue;
      }
      // Playlist item
      const r = db.one('SELECT * FROM src.PlaylistItem WHERE PlaylistItemId=?', [x.b!])!;
      const th = media(r.ThumbnailFilePath);
      const id = copy('PlaylistItem', r, { ThumbnailFilePath: th && th.path }, 'PlaylistItemId');
      for (const m of db.all('SELECT x.*,i.FilePath FROM src.PlaylistItemIndependentMediaMap x JOIN src.IndependentMedia i ON i.IndependentMediaId=x.IndependentMediaId WHERE PlaylistItemId=?', [x.b!])) db.run('INSERT INTO main.PlaylistItemIndependentMediaMap(PlaylistItemId,IndependentMediaId,DurationTicks) VALUES(?,?,?)', [id, media(m.FilePath)!.id, m.DurationTicks]);
      for (const m of db.all('SELECT * FROM src.PlaylistItemLocationMap WHERE PlaylistItemId=?', [x.b!])) db.run('INSERT INTO main.PlaylistItemLocationMap(PlaylistItemId,LocationId,MajorMultimediaType,BaseDurationTicks) VALUES(?,?,?,?)', [id, loc(m.LocationId), m.MajorMultimediaType, m.BaseDurationTicks]);
      for (const m of db.all('SELECT * FROM src.PlaylistItemMarker WHERE PlaylistItemId=?', [x.b!])) {
        const k = copy('PlaylistItemMarker', m, { PlaylistItemId: id }, 'PlaylistItemMarkerId');
        for (const v of db.all('SELECT * FROM src.PlaylistItemMarkerBibleVerseMap WHERE PlaylistItemMarkerId=?', [m.PlaylistItemMarkerId])) db.run('INSERT INTO main.PlaylistItemMarkerBibleVerseMap VALUES(?,?)', [k, v.VerseId]);
        for (const v of db.all('SELECT * FROM src.PlaylistItemMarkerParagraphMap WHERE PlaylistItemMarkerId=?', [m.PlaylistItemMarkerId])) db.run('INSERT INTO main.PlaylistItemMarkerParagraphMap(PlaylistItemMarkerId,MepsDocumentId,ParagraphIndex,MarkerIndexWithinParagraph) VALUES(?,?,?,?)', [k, v.MepsDocumentId, v.ParagraphIndex, v.MarkerIndexWithinParagraph]);
      }
      ops.tagOn(ops.tagId(2, x.there!), 'PlaylistItemId', id); res.added++;
    }
    if (log) added.forEach((n) => { log.notes.push(n); }); else { const n = joinTwins(db, ops, added); res.added -= n; res.skipped += n; }
    if (label === 'merge' && policy !== 'restore') db.run('UPDATE main.LastModified SET LastModified=?', [nowIso()]);
    return res;
  }));
}
