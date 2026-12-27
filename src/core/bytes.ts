// Small binary helpers that also work on browsers without Blob.arrayBuffer or crypto.randomUUID.

export type Bytes = Uint8Array<ArrayBuffer>;

export const utf8 = (s: string): Bytes => new TextEncoder().encode(s) as Bytes;
export const text = (b: Uint8Array): string => new TextDecoder('utf-8').decode(b);

export function blobBytes(b: Blob): Promise<Bytes> {
  if (typeof b.arrayBuffer === 'function') return b.arrayBuffer().then((x) => new Uint8Array(x));
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => no(r.error);
    r.readAsArrayBuffer(b);
  });
}

export function uuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  let s = '';
  for (let i = 0; i < 16; i++) s += (b[i] + 256).toString(16).slice(1) + (i === 3 || i === 5 || i === 7 || i === 9 ? '-' : '');
  return s.toUpperCase();
}

const K = /* @__PURE__ */ (() => {
  const k = new Uint32Array(64);
  let n = 0;
  for (let p = 2; n < 64; p++) {
    let prime = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) { prime = false; break; }
    if (prime) { const r = Math.pow(p, 1 / 3); k[n++] = ((r - Math.floor(r)) * 4294967296) >>> 0; }
  }
  return k;
})();

/** Plain JS SHA-256, used only where crypto.subtle is missing (http pages, very old browsers). */
export function sha256js(data: Uint8Array): string {
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const len = data.length, total = ((len + 72) >> 6) << 6;
  const tail = new Uint8Array(total - (len & ~63));
  tail.set(data.subarray(len & ~63));
  tail[len & 63] = 128;
  const tv = new DataView(tail.buffer);
  tv.setUint32(tail.length - 8, Math.floor(len / 536870912));
  tv.setUint32(tail.length - 4, (len << 3) >>> 0);
  const block = (d: Uint8Array, o: number) => {
    for (let i = 0; i < 16; i++, o += 4) w[i] = (d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3];
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      w[i] = (w[i - 16] + w[i - 7] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0;
    }
    let [a, b, c, dd, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g; g = f; f = e; e = (dd + t1) | 0; dd = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += dd; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  };
  for (let o = 0; o + 64 <= len; o += 64) block(data, o);
  for (let o = 0; o < tail.length; o += 64) block(tail, o);
  let s = '';
  for (let i = 0; i < 8; i++) s += (h[i] + 4294967296).toString(16).slice(1);
  return s;
}

export async function sha256(data: Bytes): Promise<string> {
  const subtle = typeof crypto !== 'undefined' && crypto.subtle;
  if (!subtle) return sha256js(data);
  const d = new Uint8Array(await subtle.digest('SHA-256', data));
  let s = '';
  for (let i = 0; i < d.length; i++) s += (d[i] + 256).toString(16).slice(1);
  return s;
}

/** Case and accent insensitive form used by search in every language. */
export function fold(s: unknown): string {
  if (s == null) return '';
  const t = String(s);
  // Pure ASCII needs no Unicode normalisation; this is the hot path on large libraries.
  // eslint-disable-next-line no-control-regex
  return /^[\x00-\x7f]*$/.test(t) ? t.toLowerCase() : t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Dates in backups come as Z, +00:00, +0000 and +0100. Date.parse in Safari rejects some of them. */
export function time(s: string | null | undefined): number {
  if (!s) return 0;
  const n = Date.parse(s.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  return isNaN(n) ? 0 : n;
}

/** The day of a moment, such as 2024-03-09, in the time zone of this device. */
export function day(s: string | null | undefined): string | null {
  const n = time(s), d = new Date(n), y = d.getFullYear();
  return n > 0 && y < 10000 ? y + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) : null;
}
/** Year and month, such as 2024-03. */
export function month(s: string | null | undefined): string | null { const d = day(s); return d && d.slice(0, -3); }

export const nowIso = (): string => new Date().toISOString().slice(0, 19) + 'Z';
