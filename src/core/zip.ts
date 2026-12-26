// ZIP reader and writer built on Blob slices.
// Media is never inflated or loaded into memory: its compressed bytes are copied as they are.
import { inflateSync, deflateSync } from 'fflate';
import { blobBytes, text, utf8, type Bytes } from './bytes';

export interface Entry {
  name: string;
  method: number;
  crc: number;
  csize: number;
  size: number;
  /** Compressed bytes. */
  raw: Blob;
}

let table: Uint32Array | null = null;
export function crc32(d: Uint8Array): number {
  // Slicing-by-4 tables: about three times faster than the byte-at-a-time version.
  if (!table) {
    table = new Uint32Array(1024);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[i] = c;
    }
    for (let i = 0; i < 256; i++) for (let t = 1; t < 4; t++) table[t * 256 + i] = (table[(t - 1) * 256 + i] >>> 8) ^ table[table[(t - 1) * 256 + i] & 255];
  }
  const T = table, n = d.length, end = n & ~3;
  let c = -1, i = 0;
  for (; i < end; i += 4) {
    c ^= d[i] | (d[i + 1] << 8) | (d[i + 2] << 16) | (d[i + 3] << 24);
    c = T[768 + (c & 255)] ^ T[512 + ((c >>> 8) & 255)] ^ T[256 + ((c >>> 16) & 255)] ^ T[c >>> 24];
  }
  for (; i < n; i++) c = (c >>> 8) ^ T[(c ^ d[i]) & 255];
  return (c ^ -1) >>> 0;
}

const bad = (code: string) => Object.assign(new Error(code), { code });

/** The largest file that is unpacked into memory. */
const MAX_BYTES = 1e9;
/** False for names that could leave the folder an archive is unpacked into. */
export const safeName = (n: unknown): boolean => typeof n === 'string' && !!n && !/[\\\u0000-\u001f]|^\/|^[a-z]:|(^|\/)\.\.?(\/|$)/i.test(n);
/** Names that belong to the backup itself. No other file may use them, because programs disagree about which of two equal names counts. */
export const RESERVED = /^(manifest\.json|userdata\.db)$/i;

export async function readZip(file: Blob): Promise<Entry[]> {
  const tailAt = Math.max(0, file.size - 65557);
  const tail = await blobBytes(file.slice(tailAt));
  const tv = new DataView(tail.buffer);
  let e = tail.length - 22;
  while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw bad('notZip');
  let count = tv.getUint16(e + 10, true), size = tv.getUint32(e + 12, true), at = tv.getUint32(e + 16, true);
  if (at === 0xffffffff || count === 0xffff || size === 0xffffffff) {
    if (e < 20 || tv.getUint32(e - 20, true) !== 0x07064b50) throw bad('notZip');
    const rec = new DataView((await blobBytes(file.slice(u64(tv, e - 12), u64(tv, e - 12) + 56))).buffer);
    if (rec.getUint32(0, true) !== 0x06064b50) throw bad('notZip');
    count = u64(rec, 32); size = u64(rec, 40); at = u64(rec, 48);
  }
  if (count > 65534) throw bad('tooBig');
  const cd = await blobBytes(file.slice(at, at + size));
  const v = new DataView(cd.buffer);
  const list: { name: string; method: number; crc: number; csize: number; size: number; at: number }[] = [];
  for (let i = 0, p = 0; i < count; i++) {
    if (p + 46 > cd.length || v.getUint32(p, true) !== 0x02014b50) throw bad('damagedZip');
    if (v.getUint16(p + 8, true) & 1) throw bad('encryptedZip');
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    let us = v.getUint32(p + 24, true), cs = v.getUint32(p + 20, true), off = v.getUint32(p + 42, true);
    for (let x = p + 46 + nl; x + 4 <= p + 46 + nl + xl;) {
      const id = v.getUint16(x, true), sz = v.getUint16(x + 2, true);
      if (id === 1) {
        let q = x + 4;
        if (us === 0xffffffff) { us = u64(v, q); q += 8; }
        if (cs === 0xffffffff) { cs = u64(v, q); q += 8; }
        if (off === 0xffffffff) off = u64(v, q);
      }
      x += 4 + sz;
    }
    const name = text(cd.subarray(p + 46, p + 46 + nl));
    if (name.slice(-1) !== '/') list.push({ name, method: v.getUint16(p + 10, true), crc: v.getUint32(p + 16, true), csize: cs, size: us, at: off });
    p += 46 + nl + xl + cl;
  }
  const out: Entry[] = [], seen: { [n: string]: boolean } = Object.create(null);
  for (const f of list) {
    if (!safeName(f.name) || seen[f.name]) throw bad('damagedZip');
    seen[f.name] = true;
    const lh = new DataView((await blobBytes(file.slice(f.at, f.at + 30))).buffer);
    if (lh.byteLength < 30 || lh.getUint32(0, true) !== 0x04034b50) throw bad('damagedZip');
    const start = f.at + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    if (start + f.csize > file.size) throw bad('damagedZip');
    out.push({ name: f.name, method: f.method, crc: f.crc, csize: f.csize, size: f.size, raw: file.slice(start, start + f.csize) });
  }
  return out;
}

const u64 = (v: DataView, p: number) => v.getUint32(p, true) + v.getUint32(p + 4, true) * 4294967296;

export async function entryBytes(e: Entry, max = MAX_BYTES): Promise<Bytes> {
  // The sizes come from the file, so they are checked before any memory is taken. Deflate cannot pack tighter than 1032 to 1.
  if (e.size > max || e.csize > max) throw bad('tooBig');
  if (e.method === 0 ? e.size !== e.csize : e.method !== 8 || e.size > e.csize * 1032 + 1024) throw bad('damagedZip');
  const raw = await blobBytes(e.raw);
  if (e.method === 0) return raw;
  let d: Bytes;
  try { d = inflateSync(raw, { out: new Uint8Array(e.size) }) as Bytes; } catch { throw bad('damagedZip'); }
  if (d.length !== e.size || crc32(d) !== e.crc) throw bad('damagedZip');
  return d;
}

export function makeEntry(name: string, data: Bytes, compress = true): Entry {
  const c = compress ? (deflateSync(data, { level: data.length > 3e7 ? 3 : 6 }) as Bytes) : data;
  const use = compress && c.length < data.length;
  const raw = new Blob([use ? c : data]);
  return { name, method: use ? 8 : 0, crc: crc32(data), csize: raw.size, size: data.length, raw };
}

export function writeZip(entries: Entry[], when = new Date()): Blob {
  const parts: BlobPart[] = [], central: BlobPart[] = [];
  const tm = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const dt = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  let at = 0, cs = 0;
  for (const e of entries) {
    const n = utf8(e.name);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true);
    h.setUint16(8, e.method, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
    h.setUint32(14, e.crc, true); h.setUint32(18, e.csize, true); h.setUint32(22, e.size, true); h.setUint16(26, n.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true);
    c.setUint16(10, e.method, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true);
    c.setUint32(16, e.crc, true); c.setUint32(20, e.csize, true); c.setUint32(24, e.size, true); c.setUint16(28, n.length, true);
    c.setUint32(42, at, true);
    parts.push(h.buffer as ArrayBuffer, n, e.raw);
    central.push(c.buffer as ArrayBuffer, n);
    at += 30 + n.length + e.csize; cs += 46 + n.length;
    if (at > 0xfffffff0 || e.size > 0xfffffff0) throw bad('tooBig');
  }
  if (entries.length > 65534) throw bad('tooBig');
  const z = new DataView(new ArrayBuffer(22));
  z.setUint32(0, 0x06054b50, true); z.setUint16(8, entries.length, true); z.setUint16(10, entries.length, true);
  z.setUint32(12, cs, true); z.setUint32(16, at, true);
  return new Blob([...parts, ...central, z.buffer as ArrayBuffer], { type: 'application/octet-stream' });
}
