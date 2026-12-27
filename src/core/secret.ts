// Password protected archives and copies without personal content.
import type { SqlJsStatic } from 'sql.js';
import type { Backup } from './backup';
import { fail } from './backup';
import { Db } from './db';
import { schemaSql } from './schema';
import { blobBytes, text, utf8, type Bytes } from './bytes';

// The file mark must never change, or older password copies stop opening.
const MAGIC = 'BSLOCK1\n', ROUNDS = 600000;

async function key(password: string, salt: Bytes, rounds: number): Promise<CryptoKey> {
  if (!crypto.subtle) throw fail('needsHttps');
  const raw = await crypto.subtle.importKey('raw', utf8(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: rounds, hash: 'SHA-256' }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Layout: magic 8, rounds 4 (little endian), salt 16, iv 12, AES-256-GCM data. The header is authenticated too. */
export async function lock(file: Blob, password: string): Promise<Blob> {
  const head = new Uint8Array(40);
  head.set(utf8(MAGIC)); new DataView(head.buffer).setUint32(8, ROUNDS, true);
  crypto.getRandomValues(head.subarray(12));
  const k = await key(password, head.slice(12, 28), ROUNDS);
  return new Blob([head, await crypto.subtle.encrypt({ name: 'AES-GCM', iv: head.slice(28, 40), additionalData: head }, k, await blobBytes(file))], { type: 'application/octet-stream' });
}

export async function isLocked(file: Blob): Promise<boolean> { return text(await blobBytes(file.slice(0, 8))) === MAGIC; }

export async function unlock(file: Blob, password: string): Promise<Blob> {
  if (file.size < 56) throw fail('damagedZip');
  const b = await blobBytes(file), head = b.slice(0, 40), rounds = new DataView(head.buffer).getUint32(8, true);
  if (rounds < 1000 || rounds > 10000000) throw fail('badPassword');
  const k = await key(password, head.slice(12, 28), rounds);
  try { return new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: head.slice(28, 40), additionalData: head }, k, b.subarray(40))]); } catch { throw fail('badPassword'); }
}

/** Removes tables that this app does not know and masks unknown columns: they could hold anything. */
export function strip(SQL: SqlJsStatic, db: Db) {
  const usual = new Db(SQL, null, false), name = (n: string) => '"' + n.replace(/"/g, '""') + '"';
  try {
    // Letters become x so that lengths and layout stay realistic. Vowel signs of Hindi, Hebrew and others are marks, not letters.
    db.raw.create_function('mask', (s: unknown) => (s == null ? null : String(s).replace(/\p{M}/gu, '').replace(/[\p{L}\p{N}]/gu, 'x')));
    usual.raw.exec(schemaSql());
    const known = usual.tables();
    for (const t of db.tables()) {
      if (/^(grdb_migrations|android_metadata)$/.test(t)) continue;
      if (known.indexOf(t) < 0) { db.raw.exec(`DROP TABLE ${name(t)}`); continue; }
      const cols = usual.columns(t).concat('Specialty', 'Edition');
      for (const c of db.columns(t)) if (cols.indexOf(c) < 0) db.raw.exec(`UPDATE ${name(t)} SET ${name(c)}=mask(${name(c)}) WHERE typeof(${name(c)}) IN ('text','blob')`);
    }
  } finally { usual.close(); }
}

/** A copy that keeps structure, places, colours and dates but none of the user's words, files or device name. */
export async function anonymous(SQL: SqlJsStatic, b: Backup) {
  const db = new Db(SQL, b.db.snapshot(), false);
  try {
    strip(SQL, db);
    db.raw.exec(`UPDATE Note SET Title=mask(Title),Content=mask(Content);
      UPDATE InputField SET Value=mask(Value) WHERE Value NOT IN ('0','1');
      UPDATE Bookmark SET Title=mask(Title),Snippet=mask(Snippet);
      UPDATE Location SET Title=NULL;
      UPDATE Tag SET Name=(CASE Type WHEN 2 THEN 'Playlist ' ELSE 'Tag ' END)||TagId WHERE Type<>0`);
    if (b.hasPlaylists()) db.raw.exec(`UPDATE PlaylistItem SET Label='Item '||PlaylistItemId, ThumbnailFilePath=NULL;
      UPDATE PlaylistItemMarker SET Label='Marker '||PlaylistItemMarkerId;
      DELETE FROM TagMap WHERE PlaylistItemId IN (SELECT PlaylistItemId FROM PlaylistItemIndependentMediaMap);
      DELETE FROM PlaylistItemMarkerBibleVerseMap WHERE PlaylistItemMarkerId IN (SELECT PlaylistItemMarkerId FROM PlaylistItemMarker WHERE PlaylistItemId IN (SELECT PlaylistItemId FROM PlaylistItemIndependentMediaMap));
      DELETE FROM PlaylistItemMarkerParagraphMap WHERE PlaylistItemMarkerId IN (SELECT PlaylistItemMarkerId FROM PlaylistItemMarker WHERE PlaylistItemId IN (SELECT PlaylistItemId FROM PlaylistItemIndependentMediaMap));
      DELETE FROM PlaylistItemMarker WHERE PlaylistItemId IN (SELECT PlaylistItemId FROM PlaylistItemIndependentMediaMap);
      DELETE FROM PlaylistItemLocationMap WHERE PlaylistItemId IN (SELECT PlaylistItemId FROM PlaylistItemIndependentMediaMap);
      CREATE TEMP TABLE g AS SELECT PlaylistItemId id FROM PlaylistItemIndependentMediaMap;
      DELETE FROM PlaylistItemIndependentMediaMap; DELETE FROM PlaylistItem WHERE PlaylistItemId IN (SELECT id FROM temp.g); DELETE FROM IndependentMedia`);
    return await b.save(SQL, { db: db.snapshot(), device: 'device', clean: true });
  } finally { db.close(); }
}
