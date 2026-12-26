import initSqlJs from 'sql.js/dist/sql-wasm.js';
import { Studio, Db, readZip, entryBytes, writeZip, makeEntry, sha256 } from '../cli/core.mjs';

export const SQL = await initSqlJs();
export const TEXT = {
  notes: [['Утренняя мысль', 'Начать день спокойно', 0], ['Patience', 'Small steps every day add up to real progress', 1], ['Ideas', '', -1], ['Списък', 'Café résumé naïve', 0]],
  tags: ['Семья', 'Study'], playlist: 'Weekend', items: ['Sunrise', 'Lake'],
};
export async function open(scale = 1) { const s = new Studio(SQL); await s.call('demo', { text: TEXT, scale }); return s; }
export async function reopen(saved) { const s = new Studio(SQL); await s.call('open', { file: saved.blob, name: saved.name }); return s; }
/** Whole content of a backup as text, for exact comparison. */
export function dump(s) {
  const db = s.b.db, o = {};
  for (const t of db.tables()) if (t !== 'LastModified') o[t] = db.all(`SELECT * FROM "${t}"`).map((r) => JSON.stringify(r)).sort();
  return JSON.stringify(o);
}
/** Same content under schema 16, which moved a unique rule of Location into an index. */
export async function toSchema16(blob) {
  const z = await readZip(blob), db = new Db(SQL, await entryBytes(z.find((e) => e.name === 'userData.db')), false);
  const sql = db.val("SELECT sql FROM sqlite_master WHERE name='Location'").replace('UNIQUE(KeySymbol, IssueTagNumber, MepsLanguage, DocumentId, Track, Type),', '').replace('Title TEXT,', 'Title TEXT, Specialty TEXT, Edition TEXT,').replace(/CREATE TABLE "?Location"?/, 'CREATE TABLE L2');
  db.raw.exec(`${sql}; INSERT INTO L2 SELECT *,NULL,NULL FROM Location; DROP TABLE Location; ALTER TABLE L2 RENAME TO Location;
    CREATE UNIQUE INDEX IX_Location_Media ON Location(KeySymbol, IssueTagNumber, MepsLanguage, DocumentId, Track, Type, COALESCE(Specialty, ''), COALESCE(Edition, '')); PRAGMA user_version=16`);
  const bytes = db.snapshot(); db.close();
  const m = JSON.parse(new TextDecoder().decode(await entryBytes(z.find((e) => e.name === 'manifest.json'))));
  m.userDataBackup.schemaVersion = 16; m.userDataBackup.hash = await sha256(bytes);
  return writeZip([makeEntry('userData.db', bytes), makeEntry('manifest.json', new TextEncoder().encode(JSON.stringify(m))), ...z.filter((e) => !/userData|manifest/.test(e.name))]);
}
