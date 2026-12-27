// One editing session. The browser worker, the command line and native shells all talk to this class
// through call(name, args), so every platform has the same features.
import type { SqlJsStatic } from 'sql.js';
import { Backup, fail } from './backup';
import type { Db, Row } from './db';
import { Ops, type Replace } from './ops';
import { Query, type Filter, type Kind, type Sel } from './query';
import { Repair, similar } from './repair';
import { compare, filterItems, joinTwins, marksAt, putMarks, sign, take, type MarkSide, type TakeLog, type Item, type ItemFilter, type Policy } from './sync';
import { exportData, importNotes, parseNotes, type ExportArgs, type NewNote } from './convert';
import { anonymous, isLocked, lock, unlock } from './secret';
import { share, sharedTags } from './share';
import { demo, type DemoText } from './demo';
import { blobBytes, time, type Bytes } from './bytes';
import { entryBytes, type Entry } from './zip';

/** An added backup. One that was the main copy before keeps its edits: base, report and clean are put aside for the way back. */
interface Other { id: number; b: Backup; name: string; items?: Item[]; rev?: number; base?: number; report?: Report | null; clean?: boolean }
export interface Draft { name: string; source: Blob; db: Bytes; added: Entry[]; extra: string[]; dropped: string[]; when: number; steps: number }
export type Step =
  | { type: 'repair' } | { type: 'replace'; find: string; with: string } | { type: 'renameTag'; from: string; to: string }
  | { type: 'deleteTag'; name: string } | { type: 'recolor'; from: number; to: number } | { type: 'tagWhere'; text: string; tag: string } | { type: 'deleteEmpty' };
/** A text that differed between backups. The first version is the one the merge kept. */
interface Version { title: string; text: string; date: string; from: string; file: string }
interface Clash { kind: 'notes' | 'fields'; id: number; versions: Version[]; won?: boolean }
/** Highlights that cover the same words in different backups, by backup. Which of them stands in the file is read from the file, so undo needs nothing special. */
interface MarkVersion { from: string; file: string; date: number; marks: MarkSide[] }
interface MarkClash { at: number; loc?: Row; versions: MarkVersion[]; guids: Set<string> }
interface Report { marks: MarkClash[]; id: number; added: number; updated: number; skipped: number; files: number; clashes: Clash[]; edits: boolean; /** Undo steps there were before a merge that itself changed nothing. */ steps: number }
interface Pick { filter?: ItemFilter; pick?: number[]; except?: number[] }

interface Source { from: string; file: string; date: number }
const sourceKey = (s: Source) => [s.from, s.file, s.date].join('|');

const OPS = ['noteSave', 'noteCreate', 'notesDelete', 'notesTag', 'notesColor', 'notesMerge', 'replacePreview', 'replace', 'marksColor', 'marksDelete', 'bookmarkSave', 'bookmarksDelete', 'fieldSave', 'fieldsDelete',
  'tagCreate', 'tagRename', 'tagsMerge', 'tagsDelete', 'playlist', 'itemSave', 'itemMove', 'itemDelete', 'itemAdd', 'itemMedia', 'translate', 'sql'];

export class Studio {
  private b: Backup | null = null;
  private q!: Query;
  private ops!: Ops;
  private rep!: Repair;
  private others: Other[] = [];
  private nextId = 1;
  private own: { rev: number; items: Item[] } | null = null;
  private base = 0;
  /** State of the main copy that has been written to a file. */
  private kept = -1;
  private report: Report | null = null;
  private incoming: NewNote[] = [];
  /** Something from a file with a password is open. */
  private secret = false;
  constructor(private SQL: SqlJsStatic) {}

  private get cur(): Backup { if (!this.b) throw fail('nothingOpen'); return this.b; }

  async call(op: string, a: any = {}): Promise<any> {
    if (OPS.indexOf(op) >= 0) { this.cur; return (this.ops as any)[op](a); }
    const m = (this as any)['do_' + op];
    if (typeof m !== 'function') throw fail('unknownOperation', op);
    return m.call(this, a);
  }

  /** Sent with every answer so the interface never has to ask for it. */
  state(): Row | null {
    if (!this.b) return null;
    const h = this.b.db.history;
    const steps = h.steps + this.base;
    return { rev: this.b.db.rev, undo: h.undo, redo: h.redo, steps, lost: this.b.db.rev === this.kept ? 0 : steps, rest: this.others.reduce((n, o) => n + this.lost(o), 0) };
  }

  private steps(o: Other): number { return o.b.db.steps + (o.base || 0); }
  /** Edits of an added backup that are in no file. */
  private lost(o: Other): number { return o.clean ? 0 : this.steps(o); }
  /** The main copy has been written to a file. */
  do_kept() { this.kept = this.cur.db.rev; }

  private use(b: Backup, steps = 0) {
    this.do_close();
    this.b = b; this.base = steps; this.q = new Query(b); this.ops = new Ops(b, this.q); this.rep = new Repair(b, this.ops);
    return this.do_info();
  }

  private async plain(file: Blob, password?: string): Promise<Blob> {
    if (!(await isLocked(file))) return file;
    if (!password) throw fail('locked');
    return unlock(file, password);
  }

  async do_open(a: { file: Blob; name: string; password?: string }) {
    const info = this.use(await Backup.open(this.SQL, await this.plain(a.file, a.password), a.name));
    this.secret = await isLocked(a.file);
    return info;
  }
  async do_demo(a: { text: DemoText; scale?: number; lang?: number }) { return this.use(await Backup.open(this.SQL, await demo(this.SQL, a.text, a.scale, a.lang), 'Demo.jwlibrary')); }
  do_close() { if (this.b) this.b.db.close(); this.b = null; this.others.forEach((o) => o.b.db.close()); this.others = []; this.own = null; this.base = 0; this.kept = -1; this.incoming = []; this.report = null; this.secret = false; }
  do_info() {
    const b = this.cur;
    return { name: b.fileName, part: b.part, old: b.old, device: b.device, date: b.date, schema: b.schema, size: b.source ? b.source.size : 0, counts: this.q.counts() };
  }
  do_page(a: { kind: Kind; filter: Filter; offset: number; limit: number }) { return this.q.page(a.kind, a.filter || {}, a.offset || 0, a.limit || 100); }
  do_ids(a: { kind: Kind } & Sel) { return this.q.resolve(a.kind, a); }
  do_rows(a: { kind: Kind; ids: number[] }) { return this.q.rows(a.kind, a.ids, true); }
  do_periods(a: { kind: 'notes' | 'marks' | 'bookmarks' | 'fields'; filter?: Filter }) { return this.q.periods(a.kind, a.filter || {}); }
  do_facets(a: { kind: 'notes' | 'marks' | 'bookmarks' | 'fields' }) { return this.q.facets(a.kind); }
  do_counts() { return this.q.counts(); }
  do_stats() { return this.q.stats(); }
  do_note(a: { id: number }) {
    const n = this.q.rows('notes', [a.id], true)[0];
    if (!n) return null;
    const versions: Row[] = [];
    for (const o of this.others) { const v = o.b.db.one("SELECT ifnull(Title,'') title,ifnull(Content,'') content,LastModified modified FROM Note WHERE Guid=?", [n.guid]); if (v && (v.title !== (n.title || '') || v.content !== (n.content || ''))) versions.push({ ...v, from: o.name }); }
    return { ...n, versions };
  }
  do_undo() { return this.cur.db.undo(); }
  do_redo() { return this.cur.db.redo(); }

  // What changed since the file was opened
  private async ownItems(): Promise<Item[]> {
    const b = this.cur;
    if (!this.own || this.own.rev !== b.db.rev) {
      const base = await b.original(this.SQL);
      try { this.own = { rev: b.db.rev, items: compare(b, base, base.tables().indexOf('PlaylistItem') >= 0, true) }; } finally { base.close(); }
    }
    return this.own.items;
  }
  private view(items: Item[], a: { filter?: ItemFilter; offset?: number; limit?: number }) {
    const l = filterItems(items, a.filter || {}), kinds: Row = {}, states: Row = { here: 0, there: 0, diff: 0 };
    for (const x of items) { kinds[x.kind] = (kinds[x.kind] || 0) + 1; states[x.state]++; }
    const cut = (s?: string) => (s && s.length > 1200 ? s.slice(0, 1200) + '…' : s);
    return { total: l.length, all: items.length, kinds, states, rows: l.slice(a.offset || 0, (a.offset || 0) + (a.limit || 100)).map((x) => ({ ...x, here: cut(x.here), there: cut(x.there) })) };
  }
  private chosen(items: Item[], a: Pick): Item[] {
    const set: { [i: number]: true } = {};
    for (const i of a.pick || a.except || []) set[i] = true;
    const l = filterItems(items, a.filter || {});
    return a.pick ? items.filter((x) => set[x.i]) : l.filter((x) => !set[x.i]);
  }
  async do_changes(a: any) { return this.view(await this.ownItems(), a); }
  async do_revert(a: Pick) {
    const b = this.cur, items = this.chosen(await this.ownItems(), a), base = await b.original(this.SQL);
    const src = new Backup(base, b.manifest, b.fileName, null, null); src.pool = b.pool;
    try { return take(b, this.ops, src, items, 'restore', {}, 'revert'); } finally { base.close(); }
  }

  // Other backups: merge, selective copy, version history
  async do_otherOpen(a: { file: Blob; name: string; password?: string }) {
    this.cur;
    if (this.others.length >= 30) throw fail('tooMany');
    const b = await Backup.open(this.SQL, await this.plain(a.file, a.password), a.name, false);
    const o = { id: this.nextId++, b, name: a.name };
    this.others.push(o);
    if (await isLocked(a.file)) this.secret = true;
    return o.id;
  }
  do_others() {
    const seen: { [k: string]: string } = Object.create(null), now = this.state()!;
    const one = (id: number, b: Backup, name: string, steps: number, lost: number) => {
      // The same database was added twice. An edited copy is no longer the same as its file.
      const e = steps ? null : b.baseDb, k = e ? e.crc + '|' + e.size : '', same = (k && seen[k]) || '';
      if (k && !same && !steps) seen[k] = name;
      return { id, name, same, lost, part: b.part, old: b.old, device: b.device, date: b.date, made: b.made, schema: b.schema, size: b.source ? b.source.size : 0, counts: new Query(b).counts() };
    };
    const current = one(0, this.cur, this.cur.fileName, now.steps, now.lost);
    return { current, drafts: !this.secret, list: this.others.map((o) => one(o.id, o.b, o.name, this.steps(o), this.lost(o))).sort((x, y) => y.date - x.date) };
  }
  /** Makes another added backup the main one, each keeps its edits and its undo steps. Without an id: the newest format, then the latest changes, and only before the first edit. A file with shared notes is never chosen while there is a whole backup. */
  do_main(a: { id?: number }) {
    const was = this.cur, now = this.state()!;
    if (!a.id && now.steps) throw fail('mainEdited');
    let o: Other | undefined;
    if (a.id) o = this.other(a.id);
    else for (const x of this.others) { const y = o ? o.b : was; if (x.b.part !== y.part ? y.part : x.b.format > y.format || (x.b.format === y.format && x.b.date > y.date)) o = x; }
    if (o) {
      const b = o.b;
      b.db.track(); b.db.rev = Math.max(b.db.rev, was.db.rev) + 1;
      this.others = this.others.filter((x) => x !== o).concat([{ id: this.nextId++, b: was, name: was.fileName, base: this.base, report: this.report, clean: !now.lost }]);
      this.others.forEach((x) => { x.items = undefined; });
      this.b = b; this.own = null; this.base = o.base || 0; this.report = o.report || null; this.kept = o.clean ? b.db.rev : -1; this.incoming = []; this.q = new Query(b); this.ops = new Ops(b, this.q); this.rep = new Repair(b, this.ops);
    }
    return this.do_info();
  }
  /** Brings everything from all added backups into the main one as a single undo step. */
  do_mergeAll() {
    const b = this.cur, db = b.db, r: Report = { id: this.nextId++, added: 0, updated: 0, skipped: 0, files: 0, clashes: [], marks: [], edits: false, steps: db.steps };
    const by: { [k: string]: Clash } = Object.create(null), from = (n: string, x: Backup) => ({ from: x.device || n, file: n, date: x.made });
    // Newest first: what has no date is taken from the most recent backup.
    const list = this.others.slice().sort((x, y) => y.b.date - x.b.date);
    const fresh: number[] = [], origin: { [guid: string]: Source } = Object.create(null), main = from(b.fileName, b);
    db.group('merge', r.id, () => {
      for (const o of list) {
        const items = this.items(o).filter((x) => x.state !== 'here');
        let again = 0; // an item that two backups update is counted once
        for (const x of items) if (x.state === 'diff' && (x.kind === 'note' || x.kind === 'field') && this.clash(by, x, o.b.db, main, from(o.name, o.b))) again++;
        const log: TakeLog = { notes: fresh, hits: [], marks: [] }, t = take(b, this.ops, o.b, items, 'newest', {}, 'merge', log);
        this.markClashes(r.marks, log, main, from(o.name, o.b), origin);
        r.added += t.added; r.updated += t.updated - again; r.skipped += t.skipped; r.files++;
      }
      // Only after the last file: a note may still get a newer text, and then it is no twin.
      const n = db.tx('merge', () => joinTwins(db, this.ops, fresh)); r.added -= n; r.skipped += n;
    });
    r.clashes = Object.keys(by).map((k) => by[k]).filter((c) => c.versions.length > 1);
    r.edits = db.after(r.id) >= 0;
    this.report = r;
    return this.do_mergeReport({ limit: 1 });
  }
  /** Notes the texts of an item before the merge picks one of them. */
  private clash(by: { [k: string]: Clash }, x: Item, other: Db, here: Source, there: Source): boolean {
    const note = x.kind === 'note';
    const read = (db: Db, id: number, s: Source): Version => {
      const v = db.one(note ? "SELECT ifnull(Title,'') title,ifnull(Content,'') text,LastModified date FROM Note WHERE NoteId=?" : "SELECT '' title,Value text,'' date FROM InputField WHERE rowid=?", [id])!;
      return { title: v.title, text: v.text, date: v.date, from: s.from, file: s.file };
    };
    const blank = (v: Version) => !(v.title + v.text).trim(), same = (v: Version, w: Version) => v.title === w.title && v.text === w.text;
    const k = x.kind + x.a, mine = read(this.cur.db, x.a!, here), his = read(other, x.b!, there), old = by[k];
    // The same rule as in take(): the later note wins, an answer is replaced only when it is empty.
    const wins = note ? time(his.date) > time(mine.date) : blank(mine);
    const l = old ? old.versions : [mine];
    const all = (wins ? [his].concat(l) : l.concat([his])).filter((v) => !blank(v) || (note && v === (wins ? his : l[0])));
    by[k] = { kind: note ? 'notes' : 'fields', id: x.a!, versions: all.filter((v, i) => !all.slice(0, i).some((w) => same(v, w))), won: wins || !!(old && old.won) };
    return wins && !!(old && old.won);
  }
  /** Gathers highlights that touch each other into one question, with one answer for every backup. */
  private markClashes(list: MarkClash[], log: TakeLog, main: Source, other: Source, origin: { [guid: string]: Source }) {
    for (const h of log.hits) {
      const of: MarkClash[] = list.filter((c) => c.at === h.at && h.mine.some((m) => c.guids.has(m.guid)));
      const c: MarkClash = of[0] || { at: h.at, loc: h.loc, versions: [], guids: new Set() };
      if (!of.length) list.push(c);
      const put = (s: Source, m: MarkSide) => {
        c.guids.add(m.guid);
        let v = c.versions.filter((x) => x.file === s.file && x.from === s.from && x.date === s.date)[0];
        if (!v) c.versions.push((v = { ...s, marks: [] }));
        if (!v.marks.some((x) => x.guid === m.guid)) v.marks.push(m);
      };
      for (const x of of.slice(1)) { x.versions.forEach((v) => v.marks.forEach((m) => put(v, m))); list.splice(list.indexOf(x), 1); }
      for (const m of h.mine) put(origin[m.guid] || main, m);
      put(other, h.his);
    }
    for (const g of log.marks) origin[g] = other;
  }
  /** Takes highlights from one backup: for one place, or for all places where that backup differs. */
  do_markPick(a: { i?: number; source: string }) {
    const r = this.report, db = this.cur.db;
    if (!r) return 0;
    return db.tx('pickMarks', () => {
      let n = 0;
      for (const c of a.i == null ? r.marks : [r.marks[a.i]]) for (const v of c.versions) if (sourceKey(v) === a.source) n += putMarks(db, c.at, v.marks);
      return n;
    });
  }
  /** How many edits came after the merge, -1 when it has been undone. */
  private afterMerge(r: Report): number { const db = this.cur.db; return r.edits ? db.after(r.id) : db.steps - r.steps; }
  /** Result of the last joint merge. Null when there was none or it has been undone. */
  do_mergeReport(a: { limit?: number; marks?: number }) {
    const r = this.report, after = r && this.b ? this.afterMerge(r) : -1;
    if (!r || (after < 0 && r.edits)) return null;
    const markRows = r.marks.slice(0, a.marks || a.limit || 50).map((c, i) => {
      const now: { [s: string]: true } = Object.create(null); for (const m of marksAt(this.cur.db, c.at)) now[sign(m)] = true;
      return { i, loc: c.loc, versions: c.versions.map((v) => ({ key: sourceKey(v), from: v.from, file: v.file, date: v.date, on: v.marks.every((m) => now[sign(m)]), marks: v.marks.map((m) => ({ color: m.color, ranges: m.ranges.map((x) => [x.Identifier, x.StartToken, x.EndToken]) })) })) };
    });
    const sources: { [k: string]: Source } = {};
    for (const c of r.marks) for (const v of c.versions) sources[sourceKey(v)] = { from: v.from, file: v.file, date: v.date };
    const rows: Row[] = [];
    for (const c of r.clashes.slice(0, a.limit || 50)) {
      const n = this.q.rows(c.kind, [c.id], true)[0];
      if (!n) continue;
      const title = c.kind === 'notes' ? n.title || '' : '', text = c.kind === 'notes' ? n.content || '' : n.value;
      rows.push({ ...n, kind: c.kind, versions: c.versions.map((v) => ({ ...v, on: v.title === title && v.text === text })) });
    }
    return { added: r.added, updated: r.updated, skipped: r.skipped, files: r.files, clashes: r.clashes.length, after: Math.max(0, after), rows, marks: r.marks.length, markRows, sources: Object.keys(sources).map((k) => ({ key: k, ...sources[k] })) };
  }
  /** Takes the joint merge back, together with everything done after it. */
  do_mergeUndo() {
    const db = this.cur.db, r = this.report;
    if (!r) return 0;
    let n = 0;
    while (this.afterMerge(r) >= (r.edits ? 0 : 1)) { db.undo(); n++; }
    this.report = null;
    return n;
  }
  do_otherClose(a: { id: number }) { this.others = this.others.filter((o) => { if (o.id === a.id) o.b.db.close(); return o.id !== a.id; }); }
  private other(id: number): Other { const o = this.others.filter((x) => x.id === id)[0]; if (!o) throw fail('nothingOpen'); return o; }
  private items(o: Other): Item[] {
    if (!o.items || o.rev !== this.cur.db.rev) { o.items = compare(this.cur, o.b.db, o.b.hasPlaylists(), false); o.rev = this.cur.db.rev; }
    return o.items;
  }
  do_compare(a: any) { return this.view(this.items(this.other(a.id)), a); }
  do_take(a: Pick & { id: number; policy: Policy; own?: { [i: number]: Policy } }) { const o = this.other(a.id); return take(this.cur, this.ops, o.b, this.chosen(this.items(o), a), a.policy, a.own); }

  do_check() { this.cur; return this.rep.check(); }
  do_fix(a: { ids: string[] }) { return this.rep.fix(a); }
  do_similar(a: { level?: number }) {
    const g = similar(this.cur.db.all("SELECT NoteId id,lower(ifnull(Title,'')||' '||ifnull(Content,'')) t FROM Note") as any, a.level);
    return g.slice(0, 200).map((ids) => this.q.rows('notes', ids.slice(0, 20)));
  }

  /** Runs saved steps as one undoable action. */
  do_script(a: { steps: Step[] }) {
    const db = this.cur.db;
    return db.tx('script', () => a.steps.map((s) => {
      if (s.type === 'repair') return this.rep.fix({ ids: this.rep.check().checks.filter((c) => c.safe && c.id !== 'strayFiles').map((c) => c.id) });
      if (s.type === 'deleteEmpty') return this.rep.fix({ ids: ['emptyNotes'] });
      if (s.type === 'replace') return s.find ? this.ops.replace({ filter: {}, find: s.find, with: s.with } as Sel & Replace) : 0;
      if (s.type === 'recolor') return this.ops.marksColor({ filter: { color: s.from }, color: s.to });
      const id = (n: string) => db.val('SELECT TagId FROM Tag WHERE Type=1 AND Name=?', [n.trim()]);
      if (s.type === 'renameTag') { const t = id(s.from); return t && s.to.trim() ? (this.ops.tagRename({ id: t, name: s.to }), 1) : 0; }
      if (s.type === 'deleteTag') { const t = id(s.name); return t ? this.ops.tagsDelete({ ids: [t] }) : 0; }
      if (!s.text.trim() || !s.tag.trim()) return 0;
      return this.ops.notesTag({ filter: { q: s.text }, create: s.tag });
    }));
  }

  // Files out and in
  async do_save(a: { password?: string }) { const r = await this.cur.save(this.SQL); return a.password ? { ...r, blob: await lock(r.blob, a.password), name: r.name.replace(/\.jwlibrary$/, '') + '.locked' } : r; }
  do_anonymous() { return anonymous(this.SQL, this.cur); }
  do_shareInfo(a: Sel) { const ids = this.q.resolve('notes', a); return { notes: ids.length, tags: sharedTags(this.cur.db, ids) }; }
  /** A file with the chosen notes only. The backup itself stays as it is. */
  async do_share(a: Sel & { tags?: number[]; name?: string; password?: string }) {
    const r = await share(this.SQL, this.cur, this.q.resolve('notes', a), a.tags || [], a.name || 'LibKit notes');
    return a.password ? { ...r, blob: await lock(r.blob, a.password), name: r.name.replace(/\.jwlibrary$/, '') + '.locked' } : r;
  }
  do_export(a: ExportArgs) { return exportData(this.cur, this.q, a); }
  async do_importRead(a: { files: { name: string; file: Blob }[] }) {
    this.cur; this.incoming = [];
    for (const f of a.files) for (const n of parseNotes(f.name, await blobBytes(f.file))) this.incoming.push(n);
    return { total: this.incoming.length, sample: this.incoming.slice(0, 50) };
  }
  do_importRun(a: { tag?: string }) { const r = importNotes(this.cur, this.ops, this.incoming, a.tag && a.tag.trim()); this.incoming = []; return r; }
  async do_mediaFile(a: { path: string }) {
    const e = this.cur.pool[a.path];
    if (!e) return null;
    return e.method === 0 ? e.raw : new Blob([await entryBytes(e)]);
  }
  do_tables() { const db = this.cur.db; return db.tables().map((n) => ({ name: n, rows: db.val(`SELECT count(*) FROM "${n}"`), columns: db.columns(n) })); }

  /** Null after a file with a password was opened: its content is never stored unencrypted on the device. */
  do_draft(): Draft | null {
    const b = this.cur;
    if (this.secret) return null;
    return { name: b.fileName, source: b.source!, db: b.db.snapshot(), added: Object.keys(b.pool).map((k) => b.pool[k]), extra: b.extra, dropped: Object.keys(b.dropped).filter((k) => b.dropped[k]), when: Date.now(), steps: this.state()!.steps };
  }
  async do_resume(d: Draft) {
    const b = await Backup.open(this.SQL, d.source, d.name, true, d.db);
    // Files already in the source are read from it again, only new ones come from the draft.
    for (const e of d.added) if (!b.pool[e.name]) b.pool[e.name] = e;
    b.extra = d.extra; d.dropped.forEach((n) => { b.dropped[n] = true; });
    return this.use(b, d.steps);
  }
}
export { time };
