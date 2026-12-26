// Write side. Every public method is one undoable step.
import type { Backup } from './backup';
import type { Db } from './db';
import type { Query, Sel, Kind } from './query';
import { nowIso, sha256, uuid, type Bytes } from './bytes';
import { makeEntry } from './zip';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export interface Replace { find: string; with: string; regex?: boolean; matchCase?: boolean; title?: boolean }
export const pattern = (r: Replace): RegExp => new RegExp(r.regex ? r.find : esc(r.find), r.matchCase ? 'gu' : 'giu');

export class Ops {
  constructor(private b: Backup, private query: Query) {}
  private get db(): Db { return this.b.db; }
  private sel(kind: Kind, s: Sel): string { return this.db.ids(this.query.resolve(kind, s)); }

  // Notes
  noteSave(a: { id: number; title?: string; content?: string }) {
    return this.db.tx('editNote', () => {
      const n = this.db.one('SELECT Title t,Content c FROM Note WHERE NoteId=?', [a.id]);
      if (!n) return 0;
      const t = a.title === undefined ? n.t : a.title, c = a.content === undefined ? n.c : a.content;
      if ((t || '') === (n.t || '') && (c || '') === (n.c || '')) return 0;
      return this.db.run('UPDATE Note SET Title=?,Content=?,LastModified=? WHERE NoteId=?', [t, c, nowIso(), a.id]);
    });
  }
  noteCreate(a: { title?: string; content?: string; tags?: number[] }) {
    return this.db.tx('addNote', () => {
      const id = this.addNote(a.title || '', a.content || '', nowIso(), nowIso());
      for (const t of a.tags || []) this.tagOn(t, 'NoteId', id);
      return id;
    });
  }
  addNote(title: string, content: string, created: string, modified: string, guid = uuid()) {
    return this.db.insert('INSERT INTO Note(Guid,Title,Content,LastModified,Created,BlockType) VALUES(?,?,?,?,?,0)', [guid, title, content, modified, created]);
  }
  notesDelete(s: Sel) {
    return this.db.tx('deleteNotes', () => {
      const ids = this.sel('notes', s);
      const tags = this.db.col(`SELECT DISTINCT TagId FROM TagMap WHERE NoteId IN ${ids}`);
      this.db.run(`DELETE FROM TagMap WHERE NoteId IN ${ids}`);
      const n = this.db.run(`DELETE FROM Note WHERE NoteId IN ${ids}`);
      tags.forEach((t) => this.compact(t));
      return n;
    });
  }
  notesTag(a: Sel & { add?: number[]; remove?: number[]; create?: string }) {
    return this.db.tx('tagNotes', () => {
      const list = this.query.resolve('notes', a);
      const add = (a.add || []).slice();
      if (a.create && a.create.trim()) add.push(this.tagId(1, a.create.trim()));
      const ids = this.db.ids(list);
      for (const t of a.remove || []) { this.db.run(`DELETE FROM TagMap WHERE TagId=? AND NoteId IN ${ids}`, [t]); this.compact(t); }
      for (const t of add) {
        const at = this.next(t);
        this.db.run(`INSERT INTO TagMap(NoteId,TagId,Position) SELECT i.id,?,?+row_number() OVER (ORDER BY i.n) FROM temp._ids i WHERE NOT EXISTS(SELECT 1 FROM TagMap m WHERE m.TagId=? AND m.NoteId=i.id)`, [t, at - 1, t]);
      }
      return list.length;
    });
  }
  notesColor(a: Sel & { color: number }) {
    return this.db.tx('recolor', () => this.db.run(`UPDATE UserMark SET ColorIndex=? WHERE ColorIndex<>? AND UserMarkId IN (SELECT UserMarkId FROM Note WHERE NoteId IN ${this.sel('notes', a)})`, [a.color, a.color]));
  }
  notesMerge(a: Sel) {
    const ids = this.query.resolve('notes', a);
    if (ids.length < 2) return 0;
    return this.db.tx('mergeNotes', () => {
      const rows = this.query.rows('notes', ids, true), first = rows[0];
      const body = rows.map((r, i) => (i && r.title && r.title !== first.title ? r.title + '\n' : '') + (r.content || '')).filter((s) => s.trim()).join('\n\n');
      this.db.run('UPDATE Note SET Content=?,LastModified=? WHERE NoteId=?', [body, nowIso(), first.id]);
      const tags: { [t: string]: true } = {};
      for (const r of rows) for (const t of String(r.tags || '').split(',')) if (t) tags[t] = true;
      for (const t of Object.keys(tags)) this.tagOn(+t, 'NoteId', first.id);
      const rest = this.db.ids(ids.slice(1));
      this.db.run(`DELETE FROM TagMap WHERE NoteId IN ${rest}`);
      this.db.run(`DELETE FROM Note WHERE NoteId IN ${rest}`);
      Object.keys(tags).forEach((t) => this.compact(+t));
      return first.id;
    });
  }
  private hits(a: Sel & Replace) {
    let re: RegExp;
    try { re = pattern(a); } catch { throw Object.assign(new Error('badPattern'), { code: 'badPattern' }); }
    const out: { id: number; t: string; c: string; bt: string; bc: string; n: number }[] = [];
    if (!a.find) return out;
    const sub = a.regex ? a.with : a.with.replace(/\$/g, '$$$$');
    for (const r of this.db.all(`SELECT NoteId id,ifnull(Title,'') t,ifnull(Content,'') c FROM Note WHERE NoteId IN ${this.sel('notes', a)}`)) {
      const n = (a.title === false ? 0 : (r.t.match(re) || []).length) + (r.c.match(re) || []).length;
      if (n) out.push({ id: r.id, bt: r.t, bc: r.c, t: a.title === false ? r.t : r.t.replace(re, sub), c: r.c.replace(re, sub), n });
    }
    return out;
  }
  replacePreview(a: Sel & Replace) {
    const h = this.hits(a);
    return { notes: h.length, hits: h.reduce((s, x) => s + x.n, 0), sample: h.slice(0, 20).map((x) => ({ id: x.id, before: around(x.bt + '\n' + x.bc, a), after: around(x.t + '\n' + x.c, { ...a, find: a.with || a.find, regex: false }) })) };
  }
  replace(a: Sel & Replace) {
    return this.db.tx('replaceText', () => { const now = nowIso(); return this.db.each('UPDATE Note SET Title=?,Content=?,LastModified=? WHERE NoteId=?', this.hits(a).map((x) => [x.t, x.c, now, x.id])); });
  }

  // Highlights
  marksColor(a: Sel & { color: number }) { return this.db.tx('recolor', () => this.db.run(`UPDATE UserMark SET ColorIndex=? WHERE ColorIndex<>? AND UserMarkId IN ${this.sel('marks', a)}`, [a.color, a.color])); }
  marksDelete(s: Sel) {
    return this.db.tx('deleteMarks', () => {
      const ids = this.sel('marks', s);
      this.db.run(`UPDATE Note SET UserMarkId=NULL WHERE UserMarkId IN ${ids}`);
      this.db.run(`DELETE FROM BlockRange WHERE UserMarkId IN ${ids}`);
      return this.db.run(`DELETE FROM UserMark WHERE UserMarkId IN ${ids}`);
    });
  }

  // Bookmarks and form answers
  bookmarkSave(a: { id: number; title: string; snippet?: string; slot?: number }) {
    return this.db.tx('editBookmark', () => {
      const b = this.db.one('SELECT * FROM Bookmark WHERE BookmarkId=?', [a.id]);
      if (!b) return 0;
      if (a.slot != null && a.slot !== b.Slot) {
        const other = this.db.val('SELECT BookmarkId FROM Bookmark WHERE PublicationLocationId=? AND Slot=?', [b.PublicationLocationId, a.slot]);
        if (other) this.db.run('UPDATE Bookmark SET Slot=-1 WHERE BookmarkId=?', [other]);
        this.db.run('UPDATE Bookmark SET Slot=? WHERE BookmarkId=?', [a.slot, a.id]);
        if (other) this.db.run('UPDATE Bookmark SET Slot=? WHERE BookmarkId=?', [b.Slot, other]);
      }
      return this.db.run('UPDATE Bookmark SET Title=?,Snippet=? WHERE BookmarkId=?', [a.title, a.snippet || null, a.id]);
    });
  }
  bookmarksDelete(s: Sel) { return this.db.tx('deleteBookmarks', () => this.db.run(`DELETE FROM Bookmark WHERE BookmarkId IN ${this.sel('bookmarks', s)}`)); }
  fieldSave(a: { id: number; value: string }) { return this.db.tx('editField', () => this.db.run('UPDATE InputField SET Value=? WHERE rowid=? AND Value<>?', [a.value, a.id, a.value])); }
  fieldsDelete(s: Sel) { return this.db.tx('deleteFields', () => this.db.run(`DELETE FROM InputField WHERE rowid IN ${this.sel('fields', s)}`)); }

  // Tags. Type 0 is Favorites, 1 is a note tag, 2 is a playlist.
  tagId(type: number, name: string): number {
    return this.db.val('SELECT TagId FROM Tag WHERE Type=? AND Name=?', [type, name]) || this.db.insert('INSERT INTO Tag(Type,Name) VALUES(?,?)', [type, name]);
  }
  tagCreate(a: { name: string; type?: number }) { return this.db.tx('addTag', () => this.tagId(a.type || 1, a.name.trim())); }
  tagRename(a: { id: number; name: string }) {
    return this.db.tx('renameTag', () => {
      const t = this.db.one('SELECT Type,Name FROM Tag WHERE TagId=?', [a.id]);
      const name = a.name.trim();
      if (!t || !name || t.Name === name) return 0;
      const same = this.db.val('SELECT TagId FROM Tag WHERE Type=? AND Name=? AND TagId<>?', [t.Type, name, a.id]);
      if (same) { this.join(a.id, same); return same; }
      this.db.run('UPDATE Tag SET Name=? WHERE TagId=?', [name, a.id]);
      return a.id;
    });
  }
  tagsMerge(a: { ids: number[]; into: number }) { return this.db.tx('mergeTags', () => { for (const t of a.ids) if (t !== a.into) this.join(t, a.into); return a.into; }); }
  private join(from: number, to: number) {
    this.db.run('DELETE FROM TagMap WHERE TagId=? AND ((NoteId IS NOT NULL AND NoteId IN (SELECT NoteId FROM TagMap WHERE TagId=?)) OR (LocationId IS NOT NULL AND LocationId IN (SELECT LocationId FROM TagMap WHERE TagId=?)))', [from, to, to]);
    const at = this.next(to);
    const maps = this.db.col('SELECT TagMapId FROM TagMap WHERE TagId=? ORDER BY Position', [from]);
    this.db.each('UPDATE TagMap SET TagId=?,Position=? WHERE TagMapId=?', maps.map((m, i) => [to, at + i, m]));
    this.db.run('DELETE FROM Tag WHERE TagId=?', [from]);
  }
  tagsDelete(a: { ids: number[] }) {
    return this.db.tx('deleteTags', () => {
      const ids = this.db.ids(a.ids, '_tags');
      const items = this.b.hasPlaylists() ? this.db.col(`SELECT PlaylistItemId FROM TagMap WHERE PlaylistItemId IS NOT NULL AND TagId IN ${ids}`) : [];
      this.db.run(`DELETE FROM TagMap WHERE TagId IN ${ids}`);
      if (items.length) this.dropItems(items);
      return this.db.run(`DELETE FROM Tag WHERE Type<>0 AND TagId IN ${ids}`);
    });
  }
  next(tag: number): number { return this.db.val('SELECT ifnull(max(Position),-1)+1 FROM TagMap WHERE TagId=?', [tag]); }
  tagOn(tag: number, col: 'NoteId' | 'LocationId' | 'PlaylistItemId', id: number) {
    if (this.db.val(`SELECT 1 FROM TagMap WHERE TagId=? AND ${col}=?`, [tag, id])) return;
    this.db.run(`INSERT INTO TagMap(${col},TagId,Position) VALUES(?,?,?)`, [id, tag, this.next(tag)]);
  }
  /** Positions must stay unique, so they move through negative numbers. */
  order(tag: number, maps: number[]) {
    this.db.each('UPDATE TagMap SET Position=? WHERE TagMapId=? AND TagId=?', maps.map((m, i) => [-1 - i, m, tag]));
    this.db.run('UPDATE TagMap SET Position=-1-Position WHERE TagId=? AND Position<0', [tag]);
  }
  compact(tag: number) {
    if (this.db.val('SELECT count(*)=0 OR (min(Position)=0 AND max(Position)=count(*)-1) FROM TagMap WHERE TagId=?', [tag])) return;
    this.order(tag, this.db.col('SELECT TagMapId FROM TagMap WHERE TagId=? ORDER BY Position', [tag]));
  }

  // Playlists
  playlist(a: { id: number }) {
    return this.db.all(`SELECT p.PlaylistItemId id,m.TagMapId map,p.Label label,p.StartTrimOffsetTicks trimStart,p.EndTrimOffsetTicks trimEnd,p.EndAction endAction,p.ThumbnailFilePath thumb,
      i.IndependentMediaId media,i.OriginalFilename file,i.FilePath path,i.MimeType mime,x.DurationTicks ticks,lm.BaseDurationTicks baseTicks,lm.MajorMultimediaType major,
      l.BookNumber book,l.ChapterNumber chapter,l.DocumentId doc,l.Track track,l.IssueTagNumber issue,l.KeySymbol pub,l.MepsLanguage lang,l.Type ltype,l.Title ltitle,
      (SELECT count(*) FROM PlaylistItemMarker k WHERE k.PlaylistItemId=p.PlaylistItemId) markers
      FROM TagMap m JOIN PlaylistItem p ON p.PlaylistItemId=m.PlaylistItemId LEFT JOIN PlaylistItemIndependentMediaMap x ON x.PlaylistItemId=p.PlaylistItemId LEFT JOIN IndependentMedia i ON i.IndependentMediaId=x.IndependentMediaId
      LEFT JOIN PlaylistItemLocationMap lm ON lm.PlaylistItemId=p.PlaylistItemId LEFT JOIN Location l ON l.LocationId=lm.LocationId WHERE m.TagId=? GROUP BY m.TagMapId ORDER BY m.Position`, [a.id]);
  }
  itemSave(a: { id: number; label: string; trimStart: number | null; trimEnd: number | null; endAction: number }) {
    return this.db.tx('editPlaylist', () => this.db.run('UPDATE PlaylistItem SET Label=?,StartTrimOffsetTicks=?,EndTrimOffsetTicks=?,EndAction=? WHERE PlaylistItemId=?', [a.label.trim() || '—', a.trimStart, a.trimEnd, a.endAction, a.id]));
  }
  itemMove(a: { tag: number; map: number; to: number }) {
    return this.db.tx('editPlaylist', () => {
      const l = this.db.col('SELECT TagMapId FROM TagMap WHERE TagId=? ORDER BY Position', [a.tag]);
      const i = l.indexOf(a.map);
      if (i < 0) return 0;
      l.splice(Math.max(0, Math.min(l.length - 1, a.to)), 0, l.splice(i, 1)[0]);
      this.order(a.tag, l);
      return 1;
    });
  }
  itemDelete(a: { tag: number; ids: number[] }) {
    return this.db.tx('editPlaylist', () => {
      this.db.run(`DELETE FROM TagMap WHERE TagId=? AND PlaylistItemId IN ${this.db.ids(a.ids)}`, [a.tag]);
      this.dropItems(a.ids); this.compact(a.tag);
      return a.ids.length;
    });
  }
  /** Removes playlist items that no playlist uses, then media that nothing uses. */
  private dropItems(items: number[]) {
    const ids = this.db.ids(items, '_items');
    this.db.run(`DELETE FROM temp._items WHERE id IN (SELECT PlaylistItemId FROM TagMap WHERE PlaylistItemId IS NOT NULL)`);
    const mk = `(SELECT PlaylistItemMarkerId FROM PlaylistItemMarker WHERE PlaylistItemId IN ${ids})`;
    const media = this.db.all(`SELECT IndependentMediaId id FROM PlaylistItemIndependentMediaMap WHERE PlaylistItemId IN ${ids} UNION SELECT i.IndependentMediaId FROM PlaylistItem p JOIN IndependentMedia i ON i.FilePath=p.ThumbnailFilePath WHERE p.PlaylistItemId IN ${ids}`).map((r) => r.id);
    this.db.run(`DELETE FROM PlaylistItemMarkerBibleVerseMap WHERE PlaylistItemMarkerId IN ${mk}`);
    this.db.run(`DELETE FROM PlaylistItemMarkerParagraphMap WHERE PlaylistItemMarkerId IN ${mk}`);
    for (const t of ['PlaylistItemMarker', 'PlaylistItemIndependentMediaMap', 'PlaylistItemLocationMap', 'PlaylistItem']) this.db.run(`DELETE FROM ${t} WHERE PlaylistItemId IN ${ids}`);
    this.db.run(`DELETE FROM IndependentMedia WHERE IndependentMediaId IN ${this.db.ids(media, '_media')} AND IndependentMediaId NOT IN (SELECT IndependentMediaId FROM PlaylistItemIndependentMediaMap) AND FilePath NOT IN (SELECT ThumbnailFilePath FROM PlaylistItem WHERE ThumbnailFilePath IS NOT NULL)`);
  }
  private media(name: string, mime: string, data: Bytes, hash: string): { id: number; path: string } {
    const have = this.db.one('SELECT IndependentMediaId id,FilePath path FROM IndependentMedia WHERE Hash=?', [hash]);
    if (have && this.b.pool[have.path]) return have as { id: number; path: string };
    const ext = (/\.[a-z0-9]{1,5}$/i.exec(name) || [''])[0].toLowerCase();
    const path = uuid().toLowerCase() + ext;
    this.b.pool[path] = makeEntry(path, data, false);
    return { path, id: this.db.insert('INSERT INTO IndependentMedia(OriginalFilename,FilePath,MimeType,Hash) VALUES(?,?,?,?)', [name || path, path, mime || 'application/octet-stream', hash]) };
  }
  async itemAdd(a: { tag: number; name: string; mime: string; data: Bytes; ticks: number; thumb?: Bytes; thumbMime?: string }) {
    const hash = await sha256(a.data), th = a.thumb && (await sha256(a.thumb));
    return this.db.tx('editPlaylist', () => {
      const m = this.media(a.name, a.mime, a.data, hash);
      const t = a.thumb ? this.media(uuid().toLowerCase() + '_thumbnail', a.thumbMime || 'image/jpeg', a.thumb, th!) : null;
      const id = this.db.insert('INSERT INTO PlaylistItem(Label,Accuracy,EndAction,ThumbnailFilePath) VALUES(?,1,1,?)', [a.name.replace(/\.[^.]+$/, '') || a.name, t && t.path]);
      this.db.run('INSERT INTO PlaylistItemIndependentMediaMap(PlaylistItemId,IndependentMediaId,DurationTicks) VALUES(?,?,?)', [id, m.id, Math.round(a.ticks) || 40000000]);
      this.tagOn(a.tag, 'PlaylistItemId', id);
      return id;
    });
  }
  async itemMedia(a: { id: number; name: string; mime: string; data: Bytes; ticks: number; what: 'file' | 'cover' }) {
    const hash = await sha256(a.data);
    return this.db.tx('editPlaylist', () => {
      const m = this.media(a.name, a.mime, a.data, hash);
      if (a.what === 'cover') this.db.run('UPDATE PlaylistItem SET ThumbnailFilePath=? WHERE PlaylistItemId=?', [m.path, a.id]);
      else {
        this.db.run('DELETE FROM PlaylistItemIndependentMediaMap WHERE PlaylistItemId=?', [a.id]);
        this.db.run('INSERT INTO PlaylistItemIndependentMediaMap(PlaylistItemId,IndependentMediaId,DurationTicks) VALUES(?,?,?)', [a.id, m.id, Math.round(a.ticks) || 40000000]);
      }
      this.db.run('DELETE FROM IndependentMedia WHERE IndependentMediaId NOT IN (SELECT IndependentMediaId FROM PlaylistItemIndependentMediaMap) AND FilePath NOT IN (SELECT ThumbnailFilePath FROM PlaylistItem WHERE ThumbnailFilePath IS NOT NULL)');
      return m.id;
    });
  }

  /** Copies or moves Bible notes and bookmarks to another language. Highlights cannot follow: they point at word numbers. */
  translate(a: { from: number; to: number; move?: boolean; pub?: string }) {
    return this.db.tx('changeLanguage', () => {
      let notes = 0, bookmarks = 0, skipped = 0;
      const map: { [id: number]: number } = {};
      const cols = this.db.columns('Location').filter((c) => c !== 'LocationId');
      const target = (id: number): number => {
        if (map[id]) return map[id];
        const l = this.db.one('SELECT * FROM Location WHERE LocationId=?', [id])!;
        l.MepsLanguage = a.to; l.Title = null; if (a.pub) l.KeySymbol = a.pub;
        const f = this.db.val('SELECT LocationId FROM Location WHERE BookNumber IS ? AND ChapterNumber IS ? AND KeySymbol IS ? AND MepsLanguage IS ? AND Type=? AND DocumentId IS ? AND Track IS ?', [l.BookNumber, l.ChapterNumber, l.KeySymbol, l.MepsLanguage, l.Type, l.DocumentId, l.Track]);
        return (map[id] = f || this.db.insert(`INSERT INTO Location(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`, cols.map((c) => l[c])));
      };
      for (const n of this.db.all('SELECT n.* FROM Note n JOIN Location l ON l.LocationId=n.LocationId WHERE l.MepsLanguage=? AND l.BookNumber>0', [a.from])) {
        const loc = target(n.LocationId);
        if (a.move) this.db.run('UPDATE Note SET LocationId=?,UserMarkId=NULL WHERE NoteId=?', [loc, n.NoteId]);
        else {
          if (this.db.val('SELECT 1 FROM Note WHERE LocationId=? AND BlockIdentifier IS ? AND Title IS ? AND Content IS ?', [loc, n.BlockIdentifier, n.Title, n.Content])) { skipped++; continue; }
          const id = this.db.insert('INSERT INTO Note(Guid,LocationId,Title,Content,LastModified,Created,BlockType,BlockIdentifier) VALUES(?,?,?,?,?,?,?,?)', [uuid(), loc, n.Title, n.Content, n.LastModified, n.Created, n.BlockType, n.BlockIdentifier]);
          for (const t of this.db.col('SELECT TagId FROM TagMap WHERE NoteId=?', [n.NoteId])) this.tagOn(t, 'NoteId', id);
        }
        notes++;
      }
      for (const b of this.db.all('SELECT b.* FROM Bookmark b JOIN Location l ON l.LocationId=b.LocationId WHERE l.MepsLanguage=? AND l.BookNumber>0', [a.from])) {
        const loc = target(b.LocationId), pub = target(b.PublicationLocationId);
        if (this.db.val('SELECT 1 FROM Bookmark WHERE LocationId=? AND PublicationLocationId=? AND BlockIdentifier IS ?', [loc, pub, b.BlockIdentifier])) { skipped++; continue; }
        const slot = this.freeSlot(pub, b.Slot);
        if (slot < 0) { skipped++; continue; }
        if (a.move) this.db.run('UPDATE Bookmark SET LocationId=?,PublicationLocationId=?,Slot=? WHERE BookmarkId=?', [loc, pub, slot, b.BookmarkId]);
        else this.db.run('INSERT INTO Bookmark(LocationId,PublicationLocationId,Slot,Title,Snippet,BlockType,BlockIdentifier) VALUES(?,?,?,?,?,?,?)', [loc, pub, slot, b.Title, b.Snippet, b.BlockType, b.BlockIdentifier]);
        bookmarks++;
      }
      return { notes, bookmarks, skipped };
    });
  }
  /** A publication has ten bookmark slots, 0 to 9. */
  freeSlot(pub: number, want: number): number {
    const used = this.db.col('SELECT Slot FROM Bookmark WHERE PublicationLocationId=?', [pub]);
    if (used.indexOf(want) < 0) return want;
    for (let i = 0; i < 10; i++) if (used.indexOf(i) < 0) return i;
    return -1;
  }

  // Expert mode
  sql(a: { sql: string; max?: number }) {
    const reads = /^\s*(select|explain|pragma\s+(main\.)?(table_info|index_list|foreign_key_check|integrity_check|quick_check|user_version|table_list)\b(?!\s*=)|with\b(?![\s\S]*\b(insert|update|delete)\b))/i.test(a.sql);
    if (!reads && /\b(attach|detach|vacuum|begin|commit|rollback|savepoint|release|pragma|create|drop|alter)\b/i.test(a.sql.replace(/'(?:[^']|'')*'/g, "''"))) throw Object.assign(new Error('sqlBlocked'), { code: 'sqlBlocked' });
    const go = () => {
      const s = this.db.raw.prepare(a.sql);
      try {
        const rows: any[][] = [], max = a.max || 1000;
        let more = false;
        while (s.step()) { if (rows.length >= max) { more = true; break; } rows.push(s.get().map((v) => (v instanceof Uint8Array ? `[${v.length} B]` : v))); }
        return { columns: s.getColumnNames(), rows, more, changed: reads ? 0 : this.db.raw.getRowsModified() };
      } finally { s.free(); }
    };
    return reads ? go() : this.db.tx('sql', go);
  }
}

function around(s: string, r: Replace): string {
  let i = 0;
  try { i = s.search(pattern(r)); } catch { /* shown from the start */ }
  const from = Math.max(0, i - 40);
  return (from ? '…' : '') + s.slice(from, from + 140).replace(/\s+/g, ' ').trim() + (s.length > from + 140 ? '…' : '');
}
