// Opening and saving .jwlibrary files.
import type { SqlJsStatic } from 'sql.js';
import { Db } from './db';
import { entryBytes, makeEntry, readZip, RESERVED, safeName, writeZip, type Entry } from './zip';
import { known, upgrade, type Old } from './upgrade';
import { nowIso, sha256, text, time, utf8, type Bytes } from './bytes';

export const fail = (code: string, info = ''): Error => Object.assign(new Error(info ? `${code}: ${info}` : code), { code, info });

export interface Manifest {
  name?: string; creationDate?: string; version?: number; type?: number;
  userDataBackup?: { lastModifiedDate?: string; databaseName?: string; deviceName?: string; hash?: string; schemaVersion?: number };
  [k: string]: unknown;
}

/** Stands in the place of the device name in files with shared notes. JW Library shows such a name but gives it no meaning. */
export const SHARED = 'LibKit notes';

export const MIN_SCHEMA = 13, MAX_SCHEMA = 16;
/** The oldest format that can be brought to a newer one, and the one it becomes. */
const OLD_SCHEMA = 5, NEW_SCHEMA = 14;
const NEED = ['BlockRange', 'Bookmark', 'InputField', 'Location', 'Note', 'Tag', 'TagMap', 'UserMark'];

/** The two kinds of triggers JW Library makes: one keeps the change date, the other protects it. */
const DATE_TRIGGER = /^CREATE TRIGGER "?\w+"? (AFTER )?(INSERT|UPDATE|DELETE) ON "?\w+"? BEGIN UPDATE "?LastModified"? SET "?LastModified"? ?= ?strftime ?\('[^']*', ?'now'\) ?; ?END$/i;
const GUARD_TRIGGER = /^CREATE TRIGGER "?\w+"? BEFORE (INSERT|DELETE) ON "?LastModified"? BEGIN SELECT RAISE ?\( ?(FAIL|ABORT) ?, ?'[^']*' ?\) ?; ?END$/i;

/** A database can carry code that runs on every edit and drops or changes notes unseen. Only the usual triggers stay. */
function disarm(db: Db) {
  for (const r of db.all("SELECT name,type,sql FROM main.sqlite_master WHERE type IN ('trigger','table')")) {
    const sql = String(r.sql || '').replace(/\s+/g, ' ').trim();
    if (r.type === 'trigger') { if (!DATE_TRIGGER.test(sql) && !GUARD_TRIGGER.test(sql)) db.raw.exec(`DROP TRIGGER main."${String(r.name).replace(/"/g, '""')}"`); }
    // ON CONFLICT IGNORE inside a table would skip rows without an error.
    else if (NEED.indexOf(r.name) >= 0 && /\bconflict\b|^create virtual/i.test(sql)) throw fail('badDatabase', r.name);
  }
}

export class Backup {
  /** Every file seen in this session by its name in the archive. Deleted media stays here so undo works. */
  pool: { [name: string]: Entry } = Object.create(null);
  /** Files that no table mentions, such as default_thumbnail.png. They are passed through. */
  extra: string[] = [];
  dropped: { [name: string]: boolean } = Object.create(null);

  /** Set when the file came in an old format and was brought to a newer one. */
  old: Old | null = null;

  constructor(public db: Db, public manifest: Manifest, public fileName: string, public source: Blob | null, public baseDb: Entry | null) {}

  static async open(SQL: SqlJsStatic, file: Blob, fileName: string, track = true, replaceDb?: Bytes): Promise<Backup> {
    const entries = await readZip(file);
    const byName = (n: string) => entries.filter((e) => e.name === n)[0];
    const mf = byName('manifest.json');
    if (!mf) throw fail('notBackup');
    let manifest: Manifest;
    try { manifest = JSON.parse(text(await entryBytes(mf, 4e6)).replace(/^\uFEFF/, '')); } catch { throw fail('badManifest'); }
    if (!manifest || typeof manifest !== 'object') throw fail('badManifest');
    const dbName = (manifest.userDataBackup && manifest.userDataBackup.databaseName) || 'userData.db';
    if (!safeName(dbName) || /\/|^manifest\.json$/i.test(dbName)) throw fail('badManifest');
    const dbe = byName(dbName) || entries.filter((e) => /\.db$/i.test(e.name))[0];
    if (!dbe || !manifest.userDataBackup) throw fail('notBackup');
    if (entries.some((e) => e !== mf && e !== dbe && (RESERVED.test(e.name) || e.name.toLowerCase() === dbName.toLowerCase()))) throw fail('damagedZip');
    let first = await entryBytes(dbe), base = dbe, old: Old | null = null;
    const sqlite = (d: Bytes) => { if (d.length < 100 || text(d.subarray(0, 15)) !== 'SQLite format 3') throw fail('badDatabase'); };
    sqlite(first);
    // The version is a number in the header, so a usual file is not opened twice for it.
    const v = new DataView(first.buffer, first.byteOffset).getInt32(60);
    if (v < MIN_SCHEMA) {
      let was: Db | null = null;
      try {
        was = new Db(SQL, first, false);
        if (v < OLD_SCHEMA || !known(was)) throw fail('oldSchema', String(v));
        const up = await upgrade(SQL, was, entries, v);
        first = up.bytes; old = up.old; base = makeEntry(dbName, first);
        manifest.userDataBackup = { ...manifest.userDataBackup, schemaVersion: NEW_SCHEMA };
      } catch (e) { throw (e as any).code ? e : fail('badDatabase', String(e)); } finally { if (was) was.close(); }
    }
    const bytes = replaceDb || first;
    sqlite(bytes);
    let db: Db;
    try { db = new Db(SQL, bytes, track); } catch (e) { throw fail('badDatabase', String(e)); }
    try {
      const have = db.tables();
      const missing = NEED.filter((n) => have.indexOf(n) < 0);
      if (missing.length) throw fail('badDatabase', missing.join(', '));
      const v = db.val('PRAGMA user_version');
      if (v < MIN_SCHEMA) throw fail('oldSchema', String(v));
      if (v > MAX_SCHEMA) throw fail('newSchema', String(v));
      disarm(db);
      if (have.indexOf('IndependentMedia') >= 0 && !db.col('SELECT FilePath FROM IndependentMedia').every(safeName)) throw fail('badDatabase', 'FilePath');
    } catch (e) { db.close(); throw (e as any).code ? e : fail('badDatabase', String(e)); }
    const b = new Backup(db, manifest, fileName, file, base);
    b.old = old;
    const used: { [n: string]: boolean } = Object.create(null);
    if (b.hasPlaylists()) for (const p of db.col('SELECT FilePath FROM IndependentMedia')) used[p] = true;
    for (const e of entries) {
      if (e === mf || e === dbe) continue;
      b.pool[e.name] = e;
      if (!used[e.name]) b.extra.push(e.name);
    }
    return b;
  }

  hasPlaylists() { return this.db.tables().indexOf('IndependentMedia') >= 0; }
  get dbName(): string { return (this.manifest.userDataBackup && this.manifest.userDataBackup.databaseName) || 'userData.db'; }
  get schema(): number { return this.db.val('PRAGMA main.user_version'); }
  /** The format of the file, before any upgrade. */
  get format(): number { return this.old ? this.old.from : this.schema; }
  get device(): string { return (this.manifest.userDataBackup && this.manifest.userDataBackup.deviceName) || ''; }
  /** Only notes that someone shared, not a whole backup. */
  get part(): boolean { return this.device === SHARED; }
  get date(): number { return time(this.db.val('SELECT LastModified FROM LastModified LIMIT 1') || this.manifest.creationDate); }

  /** When the backup file was made. The date above is the last change inside it. */
  get made(): number { return time(this.manifest.creationDate) || this.date; }

  async original(SQL: SqlJsStatic): Promise<Db> { return new Db(SQL, await entryBytes(this.baseDb!), false); }

  /** Builds a backup file and opens it again to prove that it is readable. A clean one leaves out everything the app does not know. */
  async save(SQL: SqlJsStatic, opts: { db?: Bytes; device?: string; clean?: boolean; name?: string } = {}): Promise<{ blob: Blob; name: string; hash: string }> {
    if (!opts.db) {
      const broken = this.db.all('PRAGMA main.foreign_key_check');
      if (broken.length) throw fail('brokenLinks', String(broken.length));
    }
    const bytes = opts.db || this.db.snapshot();
    const hash = await sha256(bytes);
    const probe = new Db(SQL, bytes, false);
    const u = this.manifest.userDataBackup!, dbName = opts.clean ? 'userData.db' : this.dbName;
    const files: Entry[] = [], seen: { [n: string]: boolean } = Object.create(null);
    seen[dbName] = seen['manifest.json'] = true;
    let modified: string;
    try {
      if (probe.val('PRAGMA quick_check') !== 'ok') throw fail('exportCheck');
      modified = probe.val('SELECT LastModified FROM LastModified LIMIT 1') || nowIso();
      const paths = probe.tables().indexOf('IndependentMedia') < 0 ? [] : (probe.col('SELECT FilePath FROM IndependentMedia') as string[]);
      const extra = opts.clean ? this.extra.filter((n) => n === 'default_thumbnail.png') : this.extra;
      for (const n of paths.concat(extra)) if (this.pool[n] && !this.dropped[n] && !seen[n]) { seen[n] = true; files.push(this.pool[n]); }
    } finally { probe.close(); }

    const now = nowIso();
    const device = opts.device == null ? u.deviceName || 'device' : opts.device;
    const d = new Date(), day = `${d.getFullYear()}-${('0' + (d.getMonth() + 1)).slice(-2)}-${('0' + d.getDate()).slice(-2)}`;
    const safe = (s: string) => s.replace(/[^\p{L}\p{M}\p{N} _.,（），、،-]/gu, '').trim();
    const name = opts.name ? `${safe(opts.name) || 'LibKit'} ${day}.jwlibrary` : `UserdataBackup_${day}_${safe(device) || 'device'}.jwlibrary`;
    // Dates keep the notation the app used in this file, e.g. +0000 on iOS and Z elsewhere.
    const like = (sample: string | undefined, iso: string) => (/\+0000$/.test(sample || '') ? iso.replace(/(\.\d+)?Z$/, '+0000') : iso);
    const manifest: Manifest = {
      ...(opts.clean ? { version: this.manifest.version, type: this.manifest.type } : this.manifest), name, creationDate: like(this.manifest.creationDate, now),
      userDataBackup: { ...(opts.clean ? { schemaVersion: u.schemaVersion } : u), lastModifiedDate: like(u.lastModifiedDate, modified), hash, databaseName: dbName, deviceName: device },
    };
    const blob = writeZip([makeEntry(dbName, bytes), makeEntry('manifest.json', utf8(JSON.stringify(manifest))), ...files]);

    const back = await readZip(blob);
    const again = await entryBytes(back.filter((e) => e.name === dbName)[0]);
    if ((await sha256(again)) !== hash || back.length !== files.length + 2) throw fail('exportCheck');
    return { blob, name, hash };
  }
}
