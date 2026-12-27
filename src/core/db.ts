// Thin layer over SQLite with grouped undo and redo.
// Undo uses temporary triggers that write inverse SQL, so it covers every edit, bulk ones included,
// and never reaches the exported file.
import type { SqlJsStatic, Database } from 'sql.js';
import { day, fold, month, time, type Bytes } from './bytes';

export type Row = Record<string, any>;
type Val = string | number | null | Uint8Array;
interface Hook { undo(): void; redo(): void }
interface Group { label: string; from: number; to: number; hook?: Hook; id?: number }

const SKIP = /^(sqlite_|LastModified$|grdb_|android_|_)/;
const q = (n: string) => '"' + n.replace(/"/g, '""') + '"';

export class Db {
  raw: Database;
  rev = 0;
  private done: Group[] = [];
  private undone: Group[] = [];
  private depth = 0;
  private tracked = false;

  constructor(private sql: SqlJsStatic, bytes?: Bytes | null, track = true) {
    if (bytes && bytes.length > 20 && bytes[18] === 2) {
      // WAL databases cannot be opened in memory. The flag is safe to clear: the file is complete.
      bytes = bytes.slice(); bytes[18] = bytes[19] = 1;
    }
    this.raw = new sql.Database(bytes || undefined);
    this.raw.exec('PRAGMA journal_mode=MEMORY; PRAGMA synchronous=OFF; PRAGMA temp_store=MEMORY; PRAGMA foreign_keys=OFF; PRAGMA trusted_schema=OFF; PRAGMA cache_size=-32000');
    this.raw.create_function('fold', (s: unknown) => fold(s));
    this.raw.create_function('has', (s: unknown, needle: string) => (fold(s).indexOf(needle) < 0 ? 0 : 1));
    this.raw.create_function('ms', (s: string) => time(s));
    this.raw.create_function('day', (s: string) => day(s));
    this.raw.create_function('month', (s: string) => month(s));
    if (track && bytes) this.track();
  }

  get file(): string { return (this.raw as unknown as { filename: string }).filename; }

  track() {
    if (this.tracked) return;
    this.tracked = true;
    this.raw.exec('PRAGMA recursive_triggers=ON; CREATE TEMP TABLE IF NOT EXISTS _undo(seq INTEGER PRIMARY KEY, sql TEXT)');
    for (const { name, sql } of this.all("SELECT name, sql FROM main.sqlite_master WHERE type='table'")) {
      if (SKIP.test(name)) continue;
      const info = this.all(`PRAGMA main.table_info(${q(name)})`);
      const cols = info.map((c) => c.name as string);
      const pk = info.filter((c) => c.pk);
      const noRowid = /WITHOUT\s+ROWID\s*$/i.test(sql);
      const alias = pk.length === 1 && /^INTEGER$/i.test(pk[0].type);
      const where = (r: string) => noRowid
        ? pk.map((c) => `${q(c.name).replace(/'/g, "''")}='||quote(${r}.${q(c.name)})||'`).join(' AND ')
        : `rowid='||${r}.rowid||'`;
      const lit = (s: string) => s.replace(/'/g, "''");
      const ins = (noRowid || alias ? '' : 'rowid,') + cols.map(q).join(',');
      const vals = (noRowid || alias ? '' : "'||old.rowid||',") + cols.map((c) => `'||quote(old.${q(c)})||'`).join(',');
      const sets = cols.map((c) => `${lit(q(c))}='||quote(old.${q(c)})||'`).join(',');
      const t = lit(q(name));
      this.raw.exec(
        `CREATE TEMP TRIGGER ${q('_i' + name)} AFTER INSERT ON main.${q(name)} BEGIN INSERT INTO _undo(sql) VALUES('DELETE FROM ${t} WHERE ${where('new')}'); END;` +
        `CREATE TEMP TRIGGER ${q('_u' + name)} AFTER UPDATE ON main.${q(name)} BEGIN INSERT INTO _undo(sql) VALUES('UPDATE ${t} SET ${sets} WHERE ${where('new')}'); END;` +
        `CREATE TEMP TRIGGER ${q('_d' + name)} AFTER DELETE ON main.${q(name)} BEGIN INSERT INTO _undo(sql) VALUES('INSERT INTO ${t}(${lit(ins)}) VALUES(${vals})'); END;`);
    }
  }

  all(sql: string, p?: Val[]): Row[] {
    const s = this.raw.prepare(sql);
    try {
      if (p) s.bind(p);
      const out: Row[] = [];
      let names: string[] | null = null;
      while (s.step()) {
        if (!names) names = s.getColumnNames();
        const v = s.get(), r: Row = {};
        for (let i = 0; i < v.length; i++) r[names[i]] = v[i];
        out.push(r);
      }
      return out;
    } finally { s.free(); }
  }

  /** First column of every row: used for id lists, avoids one object per row. */
  col(sql: string, p?: Val[]): any[] {
    const s = this.raw.prepare(sql);
    try {
      if (p) s.bind(p);
      const out: any[] = [];
      while (s.step()) out.push(s.get()[0]);
      return out;
    } finally { s.free(); }
  }

  one(sql: string, p?: Val[]): Row | undefined { return this.all(sql, p)[0]; }
  val(sql: string, p?: Val[]): any { return this.col(sql, p)[0]; }
  run(sql: string, p?: Val[]): number { this.raw.run(sql, p as any); return this.raw.getRowsModified(); }
  insert(sql: string, p?: Val[]): number { this.raw.run(sql, p as any); return this.val('SELECT last_insert_rowid()'); }

  /** Runs one statement for many parameter sets. Preparing once matters on 100 000 rows. */
  each(sql: string, sets: Iterable<Val[]>): number {
    const s = this.raw.prepare(sql);
    let n = 0;
    try { for (const p of sets) { s.run(p as any); n++; } } finally { s.free(); }
    return n;
  }

  /** Puts ids into a temp table so any selection size works in one SQL statement. */
  ids(list: number[], name = '_ids'): string {
    this.raw.exec(`CREATE TEMP TABLE IF NOT EXISTS ${name}(id INTEGER PRIMARY KEY, n INTEGER); DELETE FROM temp.${name}`);
    this.each(`INSERT OR IGNORE INTO temp.${name}(id,n) VALUES(?,?)`, list.map((id, i) => [id, i]));
    return `(SELECT id FROM temp.${name})`;
  }

  private mark(): number { return this.val('SELECT ifnull(max(seq),0) FROM temp._undo'); }

  tx<T>(label: string, fn: () => T, hook?: Hook): T {
    if (this.depth) return fn();
    const from = this.mark();
    this.raw.exec('BEGIN');
    this.depth++;
    let out: T;
    try { out = fn(); this.raw.exec('COMMIT'); } catch (e) { try { this.raw.exec('ROLLBACK'); } catch { /* already rolled back */ } throw e; } finally { this.depth--; this.rev++; }
    const to = this.mark();
    if (to > from || hook) {
      this.undone = [];
      this.done.push({ label, from, to, hook });
      if (this.done.length > 200) this.raw.run('DELETE FROM temp._undo WHERE seq<=?', [this.done.shift()!.to]);
    }
    return out;
  }

  /** Joins all edits made inside into one undo step. After an error none of them stays. Edits with a hook cannot be joined. */
  group<T>(label: string, id: number, fn: () => T): T {
    const last = this.done[this.done.length - 1], start = () => (last ? this.done.indexOf(last) + 1 : 0);
    let out: T;
    try { out = fn(); } catch (e) {
      if (this.done.length > start()) { while (this.done.length > start()) this.undo(); this.undone = []; }
      throw e;
    }
    const l = this.done.splice(start());
    if (l.length) this.done.push({ label, id, from: l[0].from, to: l[l.length - 1].to });
    return out;
  }
  /** How many edits were made after a joined step, or -1 when it was undone. */
  after(id: number): number { for (let i = this.done.length - 1; i >= 0; i--) if (this.done[i].id === id) return this.done.length - 1 - i; return -1; }

  private replay(src: Group[], dst: Group[], dir: 'undo' | 'redo'): string | null {
    const g = src.pop();
    if (!g) return null;
    const list = this.col('SELECT sql FROM temp._undo WHERE seq>? AND seq<=? ORDER BY seq DESC', [g.from, g.to]);
    const from = this.mark();
    this.raw.exec('BEGIN');
    try { for (const s of list) this.raw.run(s); this.raw.exec('COMMIT'); } catch (e) { this.raw.exec('ROLLBACK'); src.push(g); throw e; }
    const to = this.mark();
    if (g.hook) g.hook[dir]();
    dst.push({ label: g.label, from, to, hook: g.hook, id: g.id });
    this.rev++;
    return g.label;
  }

  undo() { return this.replay(this.done, this.undone, 'undo'); }
  redo() { return this.replay(this.undone, this.done, 'redo'); }
  get steps() { return this.done.length; }
  get history() { return { undo: this.done.length ? this.done[this.done.length - 1].label : null, redo: this.undone.length ? this.undone[this.undone.length - 1].label : null, steps: this.done.length }; }

  /** Compact copy of the database without closing the working connection. */
  snapshot(): Bytes {
    const o = new this.sql.Database();
    try {
      this.raw.run(`VACUUM INTO '${(o as unknown as { filename: string }).filename}'`);
      return o.export() as Bytes;
    } finally { o.close(); }
  }

  attached<T>(other: Db, fn: (alias: string) => T): T {
    this.raw.exec(`ATTACH '${other.file}' AS src`);
    try { return fn('src'); } finally { this.raw.exec('DETACH src'); }
  }

  columns(table: string, schema = 'main'): string[] { return this.col(`SELECT name FROM pragma_table_info('${table}','${schema}')`); }
  tables(): string[] { return this.col("SELECT name FROM main.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"); }
  close() { this.raw.close(); }
}
