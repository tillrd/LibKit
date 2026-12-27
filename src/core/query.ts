// Read side: filtered id lists are computed once and cached, pages are then read by id.
import type { Db, Row } from './db';
import type { Backup } from './backup';
import { fold, time } from './bytes';

export type Kind = 'notes' | 'marks' | 'bookmarks' | 'fields' | 'tags' | 'media';
export interface Filter {
  q?: string; tag?: number; color?: number; lang?: number; pub?: string; year?: number; book?: number;
  /** Book numbers whose localised name matches the search text. The interface fills this in. */
  books?: number[];
  /** A year or a month, 2024 or 2024-03: notes by the day they were created, the rest by the issue of the magazine. */
  when?: string;
  /** First and last day on which a note was created, such as 2024-03-09. Both days are included. */
  since?: string; until?: string;
  only?: 'untagged' | 'empty' | 'untitled' | 'attached' | 'free' | 'withNote';
  sort?: 'new' | 'old' | 'place' | 'title' | 'created';
  ids?: number[];
}
export interface Sel { ids?: number[]; filter?: Filter; except?: number[] }

/** Common words that say nothing about the subject. The list covers the most used languages and is only a filter for the statistics. */
const STOP: { [w: string]: true } = Object.create(null);
'aber about algo also anche auch aunque aussi avec because been being cada cette come comme como cosa could cuando cómo dans dass debemos degli della delle dello desde dich does donde durch each eine einem einen einer eines elas eles ella ellas elle elles ellos entre eran essa esse essere esta estas este esto estos está están estão faire fazer from fueron haben había hacer hasta have here into isso isto jako jego jest just kann kiedy która które który können leur leurs like loro mais mehr mich more może muito must même nach nella nelle nicht nosotros nossa nosso nostra nostro notre nous nuestra nuestras nuestro nuestros oder only oraz other otra otras otro otros para perché pero peut plus pode podem podemos porque pour przez puede pueden quand quando questa queste questi questo quien quienes sans sein seine should sich sind sino sobre solo some sono sont także también também temos than that their them then there these they this those tiene tienen toda todas todo todos tous tout toute toutes tutte tutti tutto tylko unser unsere very votre vous wenn werden were what when where which while will wird with would your être über żeby более були було бути была были было быть весь всем всех даже если есть його когда коли которая которое которые который которых между меня могут може может можно нами наша наше нашей наши наших него нему ними нужно очень перед после потому поэтому своей свои своих свой свою себе себя также також тебе тебя того тоже только тому тільки цього цьому чего чему через чтобы этим этих этого этой этом этот який якщо'.split(' ').forEach((w) => { STOP[w] = true; });
/** Letters of alphabets that put spaces between words. Built once; no \p, which old browsers cannot read. */
const WORD = /[a-z\u00df-\u024f\u0370-\u03ff\u0400-\u052f\u0531-\u0587\u05d0-\u05ea\u0620-\u064a\u0671-\u06d3\u0900-\u0963\u0980-\u09e3\u0b80-\u0bcd\uac00-\ud7a3\u1e00-\u1fff\u0300-\u036f]+/g;
export const LOC = 'l.BookNumber book,l.ChapterNumber chapter,l.DocumentId doc,l.Track track,l.IssueTagNumber issue,l.KeySymbol pub,l.MepsLanguage lang,l.Type ltype,l.Title ltitle';
const PLACE = 'l.BookNumber IS NULL,l.BookNumber,l.ChapterNumber,l.KeySymbol,l.IssueTagNumber,l.DocumentId';

/** Only notes have a date of their own in the backup. Everything else can be placed by the issue of its magazine. */
const ISSUE = "CASE WHEN l.IssueTagNumber BETWEEN 19000000 AND 21991231 THEN printf('%04d-%02d',l.IssueTagNumber/10000,max(1,min(12,l.IssueTagNumber/100%100))) END";
type Dated = 'notes' | 'marks' | 'bookmarks' | 'fields';
const WHEN: { [k in Dated]: string } = { notes: 'month(n.Created)', marks: ISSUE, bookmarks: ISSUE, fields: ISSUE };

export class Query {
  private cache: { [k: string]: number[] } = {};
  private rev = -1;
  constructor(private b: Backup) {}
  private get db(): Db { return this.b.db; }

  ids(kind: Kind, f: Filter = {}): number[] {
    if (this.rev !== this.db.rev) { this.cache = {}; this.rev = this.db.rev; }
    const key = kind + JSON.stringify(f);
    return this.cache[key] || (this.cache[key] = this.compute(kind, f));
  }

  resolve(kind: Kind, s: Sel): number[] {
    if (s.ids) return s.ids;
    const no: { [i: number]: boolean } = {};
    for (const i of s.except || []) no[i] = true;
    return this.ids(kind, s.filter).filter((i) => !no[i]);
  }

  private compute(kind: Kind, f: Filter): number[] {
    const w: string[] = [], p: any[] = [];
    const add = (s: string, ...v: any[]) => { w.push(s); p.push(...v); };
    const needle = fold(f.q || '').trim();
    const loc = () => {
      if (f.lang != null) add('l.MepsLanguage=?', f.lang);
      if (f.pub) add('l.KeySymbol=?', f.pub);
      if (f.book) add('l.BookNumber=?', f.book);
      if (f.when) add(f.when.length > 4 ? WHEN[kind as Dated] + '=?' : `substr(${WHEN[kind as Dated]},1,4)=?`, f.when);
    };
    const search = (cols: string[]) => {
      if (!needle) return;
      const parts = cols.map((c) => { p.push(needle); return `has(${c},?)`; });
      if (f.books && f.books.length && kind !== 'tags' && kind !== 'media') parts.push(`l.BookNumber IN (${f.books.map(Number).join(',')})`);
      w.push('(' + parts.join(' OR ') + ')');
    };
    const end = (order: string) => (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY ' + order;
    if (f.ids) w.push(`x.id IN ${this.db.ids(f.ids, '_filter')}`);
    if (kind === 'notes') {
      loc();
      if (f.tag != null) add('EXISTS(SELECT 1 FROM TagMap t WHERE t.NoteId=n.NoteId AND t.TagId=?)', f.tag);
      if (f.color != null) add('u.ColorIndex=?', f.color);
      if (f.since) add('day(n.Created)>=?', f.since);
      if (f.until) add('day(n.Created)<=?', f.until);
      if (f.year) add('substr(n.Created,1,4)=?', String(f.year));
      if (f.only === 'untagged') add('NOT EXISTS(SELECT 1 FROM TagMap t WHERE t.NoteId=n.NoteId)');
      if (f.only === 'empty') add("trim(ifnull(n.Title,''))='' AND trim(ifnull(n.Content,''))=''");
      if (f.only === 'untitled') add("trim(ifnull(n.Title,''))=''");
      if (f.only === 'attached') add('n.LocationId IS NOT NULL');
      if (f.only === 'free') add('n.LocationId IS NULL');
      search(['n.Title', 'n.Content', 'l.Title', 'l.KeySymbol']);
      const o = { new: 'ms(n.LastModified) DESC,n.NoteId DESC', old: 'ms(n.LastModified),n.NoteId', created: 'ms(n.Created) DESC,n.NoteId DESC', title: "ifnull(n.Title,'')='',fold(n.Title),n.NoteId", place: PLACE + ',n.BlockIdentifier,n.NoteId' };
      return this.db.col(`SELECT n.NoteId FROM Note n LEFT JOIN Location l ON l.LocationId=n.LocationId LEFT JOIN UserMark u ON u.UserMarkId=n.UserMarkId${end(o[f.sort || (f.when ? 'created' : 'new')]).replace('x.id', 'n.NoteId')}`, p);
    }
    if (kind === 'marks') {
      loc();
      if (f.color != null) add('u.ColorIndex=?', f.color);
      if (f.only === 'withNote') add('EXISTS(SELECT 1 FROM Note n WHERE n.UserMarkId=u.UserMarkId)');
      search(['l.Title', 'l.KeySymbol']);
      const o = f.sort === 'new' ? 'u.UserMarkId DESC' : PLACE + ',u.UserMarkId';
      return this.db.col(`SELECT u.UserMarkId FROM UserMark u JOIN Location l ON l.LocationId=u.LocationId${end(o).replace('x.id', 'u.UserMarkId')}`, p);
    }
    if (kind === 'bookmarks') {
      loc();
      search(['b.Title', 'b.Snippet', 'l.KeySymbol']);
      return this.db.col(`SELECT b.BookmarkId FROM Bookmark b JOIN Location l ON l.LocationId=b.LocationId${end('l.KeySymbol,l.MepsLanguage,b.PublicationLocationId,b.Slot').replace('x.id', 'b.BookmarkId')}`, p);
    }
    if (kind === 'fields') {
      loc();
      if (f.only === 'empty') add("trim(i.Value)=''");
      search(['i.Value', 'l.Title', 'l.KeySymbol']);
      return this.db.col(`SELECT i.rowid FROM InputField i JOIN Location l ON l.LocationId=i.LocationId${end('l.KeySymbol,l.IssueTagNumber,l.DocumentId,i.rowid').replace('x.id', 'i.rowid')}`, p);
    }
    if (kind === 'tags') {
      search(['Name']);
      return this.db.col(`SELECT TagId FROM Tag${end('Type,fold(Name)').replace('x.id', 'TagId')}`, p);
    }
    if (!this.b.hasPlaylists()) return [];
    search(['OriginalFilename']);
    return this.db.col(`SELECT IndependentMediaId FROM IndependentMedia${end('IndependentMediaId').replace('x.id', 'IndependentMediaId')}`, p);
  }

  page(kind: Kind, f: Filter, offset: number, limit: number): { total: number; rows: Row[] } {
    const ids = this.ids(kind, f);
    return { total: ids.length, rows: this.rows(kind, ids.slice(offset, offset + limit)) };
  }

  rows(kind: Kind, ids: number[], full = false): Row[] {
    if (!ids.length) return [];
    const list = ids.map(Number).join(',');
    const cut = full ? 'n.Content' : 'substr(n.Content,1,240)';
    const sql: { [k in Kind]: string } = {
      notes: `SELECT n.NoteId id,n.Guid guid,n.Title title,${cut} content,n.LastModified modified,n.Created created,n.BlockType btype,n.BlockIdentifier block,n.UserMarkId mark,u.ColorIndex color,
        (SELECT group_concat(t.TagId) FROM TagMap m JOIN Tag t ON t.TagId=m.TagId WHERE m.NoteId=n.NoteId) tags,${LOC}
        FROM Note n LEFT JOIN Location l ON l.LocationId=n.LocationId LEFT JOIN UserMark u ON u.UserMarkId=n.UserMarkId WHERE n.NoteId IN (${list})`,
      marks: `SELECT u.UserMarkId id,u.ColorIndex color,(SELECT min(Identifier) FROM BlockRange r WHERE r.UserMarkId=u.UserMarkId) block,(SELECT max(Identifier) FROM BlockRange r WHERE r.UserMarkId=u.UserMarkId) blockEnd,
        (SELECT BlockType FROM BlockRange r WHERE r.UserMarkId=u.UserMarkId LIMIT 1) btype,(SELECT count(*) FROM BlockRange r WHERE r.UserMarkId=u.UserMarkId) ranges,(SELECT NoteId FROM Note n WHERE n.UserMarkId=u.UserMarkId LIMIT 1) note,${LOC}
        FROM UserMark u JOIN Location l ON l.LocationId=u.LocationId WHERE u.UserMarkId IN (${list})`,
      bookmarks: `SELECT b.BookmarkId id,b.Slot slot,b.Title title,b.Snippet snippet,b.BlockType btype,b.BlockIdentifier block,${LOC} FROM Bookmark b JOIN Location l ON l.LocationId=b.LocationId WHERE b.BookmarkId IN (${list})`,
      fields: `SELECT i.rowid id,i.TextTag field,i.Value value,${LOC} FROM InputField i JOIN Location l ON l.LocationId=i.LocationId WHERE i.rowid IN (${list})`,
      tags: `SELECT t.TagId id,t.Type type,t.Name name,(SELECT count(*) FROM TagMap m WHERE m.TagId=t.TagId) count FROM Tag t WHERE t.TagId IN (${list})`,
      media: `SELECT IndependentMediaId id,OriginalFilename name,FilePath path,MimeType mime,Hash hash,${this.b.hasPlaylists() ? '(SELECT count(*) FROM PlaylistItemIndependentMediaMap m WHERE m.IndependentMediaId=i.IndependentMediaId)+(SELECT count(*) FROM PlaylistItem p WHERE p.ThumbnailFilePath=i.FilePath)' : '0'} uses FROM IndependentMedia i WHERE IndependentMediaId IN (${list})`,
    };
    const by: { [id: number]: Row } = {};
    for (const r of this.db.all(sql[kind])) {
      if (kind === 'media') { const e = this.b.pool[r.path]; r.size = e ? e.size : null; }
      by[r.id] = r;
    }
    return ids.map((i) => by[i]).filter(Boolean);
  }

  /** How many items of a list fall in each month. A chosen month does not narrow this, so the others stay in reach. */
  periods(kind: Dated, f: Filter = {}): { v: string; n: number }[] {
    const rest = { ...f }; delete rest.when; delete rest.sort;
    const [id, from] = { notes: ['n.NoteId', 'Note n'], marks: ['u.UserMarkId', 'UserMark u'], bookmarks: ['b.BookmarkId', 'Bookmark b'], fields: ['i.rowid', 'InputField i'] }[kind];
    const join = kind === 'notes' ? '' : ` JOIN Location l ON l.LocationId=${from.slice(-1)}.LocationId`;
    const some = Object.keys(rest).some((k) => (rest as any)[k] != null) ? ` WHERE ${id} IN ${this.db.ids(this.ids(kind, rest), '_when')}` : '';
    return this.db.all(`SELECT ${WHEN[kind]} v,count(*) n FROM ${from}${join}${some} GROUP BY 1 HAVING v IS NOT NULL ORDER BY 1`) as { v: string; n: number }[];
  }

  /** Values offered in the filter menus, limited to what the backup really contains. */
  facets(kind: 'notes' | 'marks' | 'bookmarks' | 'fields'): Row {
    const src = { notes: 'Note x', marks: 'UserMark x', bookmarks: 'Bookmark x', fields: 'InputField x' }[kind];
    const join = `${src} JOIN Location l ON l.LocationId=x.LocationId`;
    const g = (c: string, from = join, extra = '') => this.db.all(`SELECT ${c} v,count(*) n FROM ${from} WHERE ${c} IS NOT NULL ${extra} GROUP BY 1 ORDER BY 2 DESC LIMIT 400`);
    return {
      pubs: g('l.KeySymbol'), langs: g('l.MepsLanguage'), books: g('l.BookNumber', join, 'AND l.BookNumber>0').sort((a, b) => a.v - b.v),
      colors: kind === 'marks' ? g('x.ColorIndex', src) : kind === 'notes' ? g('u.ColorIndex', 'Note x JOIN UserMark u ON u.UserMarkId=x.UserMarkId') : [],
    };
  }

  counts(): Row {
    const n = (t: string, w = '') => this.db.val(`SELECT count(*) FROM ${t}${w}`);
    const pl = this.b.hasPlaylists();
    return { notes: n('Note'), marks: n('UserMark'), bookmarks: n('Bookmark'), fields: n('InputField'), tags: n('Tag', ' WHERE Type<2'), playlists: pl ? n('Tag', ' WHERE Type=2') : 0, media: pl ? n('IndependentMedia') : 0 };
  }

  /** Counts about study habits. Highlights have no date in the backup, so magazines are placed by issue month. */
  private study(): Row {
    const a = (s: string) => this.db.all(s), v = (s: string) => this.db.val(s) || 0;
    const M = 'FROM UserMark u JOIN Location l ON l.LocationId=u.LocationId';
    const day: { [d: string]: number } = {}, month: { [m: string]: number } = {}, week = [0, 0, 0, 0, 0, 0, 0], hours: number[] = [];
    for (let i = 0; i < 24; i++) hours.push(0);
    // The day, weekday and hour follow the time zone of this device.
    for (const r of a("SELECT Created c,count(*) n FROM Note WHERE Created<>'' GROUP BY 1")) {
      const x = new Date(time(r.c)); if (!(x.getTime() > 0)) continue;
      const m = x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2), d = m + '-' + ('0' + x.getDate()).slice(-2);
      day[d] = (day[d] || 0) + r.n; month[m] = (month[m] || 0) + r.n; week[x.getDay()] += r.n; hours[x.getHours()] += r.n;
    }
    let busiest: Row | null = null;
    for (const d of Object.keys(day).sort()) if (!busiest || day[d] > busiest.n) busiest = { v: d, n: day[d] };
    const words: { [w: string]: number } = Object.create(null); let answerWords = 0;
    const scan = (text: string) => { const l = text.toLowerCase().match(WORD); if (l) for (const w of l) if (w.length > 3 && !STOP[w]) words[w] = (words[w] || 0) + 1; };
    for (const s of this.db.col("SELECT ifnull(Title,'')||' '||ifnull(Content,'') FROM Note") as string[]) scan(s);
    for (const s of this.db.col('SELECT Value FROM InputField') as string[]) { scan(s); const x = s.trim(); if (x) answerWords += x.split(/\s+/).length; }
    return {
      months: Object.keys(month).sort().map((m) => ({ v: m, n: month[m] })), week, hours, busiest, noteDays: Object.keys(day).length,
      issues: a(`SELECT substr(l.IssueTagNumber,1,4)||'-'||substr(l.IssueTagNumber,5,2) v,l.MepsLanguage lang,count(*) n ${M} WHERE l.IssueTagNumber>=19000000 GROUP BY 1,2 ORDER BY 1`),
      article: this.db.one(`SELECT ${LOC},count(*) n ${M} WHERE l.DocumentId>0 GROUP BY l.DocumentId,l.MepsLanguage ORDER BY n DESC LIMIT 1`) || null,
      articles: v(`SELECT count(DISTINCT l.DocumentId) ${M} WHERE l.DocumentId>0`),
      verses: v(`SELECT count(DISTINCT l.BookNumber*1000000+l.ChapterNumber*1000+r.Identifier) ${M} JOIN BlockRange r ON r.UserMarkId=u.UserMarkId WHERE l.BookNumber>0 AND r.BlockType=2`),
      chapters: a(`SELECT l.BookNumber book,l.ChapterNumber chapter,count(*) n ${M} WHERE l.BookNumber>0 AND l.ChapterNumber>0 GROUP BY 1,2 ORDER BY 3 DESC,1,2 LIMIT 8`),
      answers: a('SELECT substr(l.IssueTagNumber,1,4) v,sum(length(f.Value)) n FROM InputField f JOIN Location l ON l.LocationId=f.LocationId WHERE l.IssueTagNumber>=19000000 GROUP BY 1 HAVING n>0 ORDER BY 1'), answerWords,
      longest: this.db.one("SELECT NoteId id,Title title,length(Content) n FROM Note WHERE trim(ifnull(Content,''))<>'' ORDER BY 3 DESC LIMIT 1") || null,
      noText: v("SELECT count(*) FROM Note WHERE trim(ifnull(Content,''))=''"),
      top: Object.keys(words).filter((w) => words[w] > 1).sort((x, y) => words[y] - words[x] || (x < y ? -1 : 1)).slice(0, 10).map((w) => ({ v: w, n: words[w] })),
    };
  }
  stats(): Row {
    const a = (s: string) => this.db.all(s);
    let mediaSize = 0;
    const files: Row[] = [];
    if (this.b.hasPlaylists()) for (const m of a('SELECT IndependentMediaId id,OriginalFilename name,FilePath path FROM IndependentMedia')) { const e = this.b.pool[m.path]; if (e) { mediaSize += e.csize; files.push({ id: m.id, name: m.name, size: e.csize }); } }
    files.sort((x, y) => y.size - x.size);
    return {
      ...this.study(),
      colors: a('SELECT ColorIndex v,count(*) n FROM UserMark GROUP BY 1 ORDER BY 1'),
      books: a('SELECT BookNumber v,sum(m) marks,sum(n) notes FROM (SELECT l.BookNumber,1 m,0 n FROM UserMark u JOIN Location l ON l.LocationId=u.LocationId WHERE l.BookNumber>0 UNION ALL SELECT l.BookNumber,0,1 FROM Note x JOIN Location l ON l.LocationId=x.LocationId WHERE l.BookNumber>0) GROUP BY 1'),
      pubs: a('SELECT l.KeySymbol v,count(*) n FROM UserMark u JOIN Location l ON l.LocationId=u.LocationId WHERE l.KeySymbol IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 10'),
      words: this.db.val("SELECT sum(length(trim(ifnull(Content,'')))-length(replace(trim(ifnull(Content,'')),' ',''))+(trim(ifnull(Content,''))<>'')) FROM Note") || 0,
      dbSize: this.db.val('SELECT page_count*page_size FROM pragma_page_count(),pragma_page_size()'), mediaSize, files: files.slice(0, 20),
    };
  }
}
