// Background thread: loads SQLite and answers calls from the interface.
import type { SqlJsStatic } from 'sql.js';
import { Studio, type Draft } from './studio';

declare const self: any;
declare function importScripts(u: string): void;
const base = self.location.href.replace(/[^/]*$/, '');

async function engine(): Promise<SqlJsStatic> {
  if (typeof WebAssembly === 'object') {
    try { importScripts(base + 'sql-wasm.js'); return await self.initSqlJs({ locateFile: (f: string) => base + f }); } catch { /* use the plain JS build */ }
  }
  importScripts(base + 'sql-asm.js');
  return self.initSqlJs({ locateFile: (f: string) => base + f });
}

let ready: Promise<Studio> | null = null;
const studio = () => ready || (ready = engine().then((s) => new Studio(s)));

function store<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((ok, no) => {
    // Name from before the app was called LibKit. Kept so that saved drafts are still found.
    const r = indexedDB.open('backup-studio', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('draft'); };
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction('draft', mode), q = fn(t.objectStore('draft'));
      t.oncomplete = () => { r.result.close(); ok(q.result); };
      t.onerror = t.onabort = () => { r.result.close(); no(t.error || q.error); };
    };
  });
}

const local: { [op: string]: (s: Studio, a: any) => Promise<any> } = {
  ping: async () => typeof WebAssembly === 'object',
  // Calls run one at a time, so the snapshot cannot see a half finished edit.
  draftSave: async (s) => { const d = s.do_draft(); if (!d) return 0; await store('readwrite', (o) => o.put(d, 'current')); return d.when; },
  draftInfo: async () => { const d = await store<Draft | undefined>('readonly', (o) => o.get('current')); return d ? { name: d.name, when: d.when, steps: d.steps } : null; },
  draftOpen: async (s) => { const d = await store<Draft | undefined>('readonly', (o) => o.get('current')); return d ? s.do_resume(d) : null; },
  draftClear: async () => { await store('readwrite', (o) => o.delete('current')); },
};

let queue: Promise<unknown> = Promise.resolve();
self.onmessage = (e: MessageEvent) => {
  const { id, op, args } = e.data;
  queue = queue.then(async () => {
    let s: Studio | null = null;
    try {
      s = await studio();
      const result = local[op] ? await local[op](s, args) : await s.call(op, args);
      self.postMessage({ id, result, state: s.state() });
    } catch (x: any) {
      self.postMessage({ id, error: { code: x && x.code ? String(x.code) : 'unexpected', info: x && x.info ? x.info : String((x && x.message) || x) }, state: s ? s.state() : null });
    }
  });
};
