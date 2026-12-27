// Interface state, the link to the background worker and translations.
import { useEffect, useRef, useState } from 'preact/hooks';
import { isDoc, type Docs } from './doc';
import { fadeLang } from './motion';

export interface Info { name: string; /** Only notes that someone shared. */ part?: boolean; /** Came in an old format; skipped says how many items had no place in the new one. */ old?: { from: number; skipped: number } | null; device: string; date: number; schema: number; size: number; counts: { [k: string]: number } }
/** steps: edits of the open backup, lost: those that are in no file, rest: the same for the other added backups. */
export interface Step { rev: number; undo: string | null; redo: string | null; steps: number; lost: number; rest: number }
export interface Toast { text: string; error?: boolean; undo?: boolean; id: number }
interface State { info: Info | null; step: Step | null; route: string[]; lang: string; busy: boolean; toast: Toast | null; dialog: (() => any) | null; ready: boolean; moved?: boolean; back?: boolean; draftOff?: boolean; opened?: number; docs: Docs | null }

export const S: State = { info: null, step: null, route: [''], lang: 'en', busy: false, toast: null, dialog: null, ready: false, docs: null };
const subs: (() => void)[] = [];
let changes = 0;
export function set(p: Partial<State>) { Object.assign(S, p); changes++; subs.slice().forEach((f) => f()); }
export function useStore(): State {
  const [, tick] = useState(0), drawn = changes;
  // Something may change between drawing and listening, such as the long texts arriving.
  useEffect(() => { const f = () => tick((n) => n + 1); subs.push(f); if (drawn !== changes) f(); return () => { subs.splice(subs.indexOf(f), 1); }; }, []);
  return S;
}

// Local settings. Nothing from the backup is stored here except saved filters and scripts the person wrote.
export const local = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('bs.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('bs.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  clear() { try { Object.keys(localStorage).filter((k) => k.indexOf('bs.') === 0).forEach((k) => localStorage.removeItem(k)); } catch { /* private mode */ } },
};
/** Choices of the settings screen, all stored under one key. public/theme.js puts size, dense and still on the page before the first paint. */
export const PREFS = { size: 'normal', dense: false, still: false, first: 'notes', policy: 'newest', old: 30 };
export type Prefs = typeof PREFS;
export const FIRST = ['notes', 'marks', 'bookmarks', 'overview'];
export const pref = (): Prefs => ({ ...PREFS, ...local.get<Partial<Prefs>>('prefs', {}) });
export function setPref(p: Partial<Prefs>): Prefs { const n = { ...pref(), ...p }; local.set('prefs', n); window.dispatchEvent(new Event('theme')); return n; }
/** How much larger the text is than usual. The same numbers are in style.css. */
export const scale = () => ({ large: 1.125, huge: 1.25 } as { [k: string]: number })[pref().size] || 1;

// Translations
type Dict = { [k: string]: string } & { books?: any };
let en: Dict = {}, dict: Dict = {};
export let books: string[] = [];
export function t(key: string, p?: { [k: string]: string | number }): string {
  const s = dict[key] || en[key] || key;
  return p ? s.replace(/\{(\w+)\}/g, (m, k) => (p[k] === undefined ? m : typeof p[k] === 'number' ? num(p[k] as number) : String(p[k]))) : s;
}
export const has = (key: string) => !!(dict[key] || en[key]);
export const LANGS: { [code: string]: string } = {
  en: 'English', ar: 'العربية', bg: 'Български', bn: 'বাংলা', ca: 'Català', cs: 'Čeština', da: 'Dansk', de: 'Deutsch', el: 'Ελληνικά', es: 'Español', fi: 'Suomi', fr: 'Français', he: 'עברית', hi: 'हिन्दी', hr: 'Hrvatski', hu: 'Magyar', id: 'Bahasa Indonesia', it: 'Italiano', ja: '日本語', kk: 'Қазақ тілі', ko: '한국어', lt: 'Lietuvių', ms: 'Bahasa Melayu', nb: 'Norsk bokmål', nl: 'Nederlands', pl: 'Polski', 'pt-BR': 'Português (Brasil)', 'pt-PT': 'Português (Portugal)', ro: 'Română', ru: 'Русский', sk: 'Slovenčina', sl: 'Slovenščina', sv: 'Svenska', ta: 'தமிழ்', th: 'ไทย', tr: 'Türkçe', uk: 'Українська', ur: 'اردو', vi: 'Tiếng Việt', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文',
};
export const isRtl = (l: string) => /^(ar|he|ur)/.test(l);
export function matchLang(list: readonly string[]): string {
  const codes = Object.keys(LANGS);
  for (const raw of list) {
    const l = raw.toLowerCase();
    if (/^zh/.test(l)) return /hant|tw|hk|mo/.test(l) ? 'zh-Hant' : 'zh-Hans';
    if (/^(no|nn)/.test(l)) return 'nb';
    if (/^iw/.test(l)) return 'he';
    if (l === 'pt') return 'pt-BR';
    const hit = codes.filter((c) => c.toLowerCase() === l)[0] || codes.filter((c) => c.split('-')[0] === l.split('-')[0]).pop();
    if (hit) return hit;
  }
  return 'en';
}
async function json(l: string, kind = 'lang'): Promise<any> { const r = await fetch(`/engine/${kind}/${l}.json`); if (!r.ok) throw new Error(l); return r.json(); }
let asked = 0;
/** The words are loaded first, so the page never waits half changed. A closing menu gets the given time to leave. The last choice wins. */
export async function setLang(l: string, save = true, after = 0) {
  const me = ++asked;
  if (save && l === S.lang) return;
  const gone = new Promise((r) => (after ? setTimeout(r, after) : r(0)));
  let words: Dict;
  // Both files are asked for at the same time. public/theme.js has usually done that already.
  const base = Object.keys(en).length ? Promise.resolve(en) : json('en'), own: Promise<Dict | null> = l === 'en' ? base : json(l).catch(() => null);
  en = await base;
  const got = await own;
  if (got) words = got; else { words = en; l = 'en'; }
  // The long texts are needed at once only when one of their pages or the start page is open. Arriving later, they would push the footer down.
  const pages: Promise<Docs | null> = json(l, 'docs').catch(() => json('en', 'docs')).catch(() => null), docs = isDoc(here()) || !here() ? await pages : null;
  if (!docs) pages.then((d) => { if (d && me === asked) set({ docs: d }); });
  await gone;
  const change = () => {
    if (me !== asked) return;
    dict = words;
    books = (dict.books || en.books) as string[];
    fmt = {};
    document.documentElement.lang = l; document.documentElement.dir = isRtl(l) ? 'rtl' : 'ltr';
    document.title = t('app');
    if (save) local.set('lang', l);
    set(docs ? { lang: l, docs } : { lang: l });
    // The question about statistics is outside the app, see pages/_document.tsx
    document.querySelectorAll('#ask [data-t]').forEach((e) => { e.textContent = t(e.getAttribute('data-t')!); if (e.tagName === 'A') e.setAttribute('href', url('privacy')); });
    if (save && isDoc(here())) history.replaceState(history.state, '', url(here()) + location.hash);
  };
  if (me !== asked) return;
  if (save) fadeLang(change); else change();
}

let fmt: { [k: string]: any } = {};
export function num(n: number): string { return (fmt.n || (fmt.n = new Intl.NumberFormat(S.lang))).format(n); }
export function date(v: string | number | null | undefined, time = false): string {
  if (!v) return '';
  const d = new Date(typeof v === 'number' ? v : String(v).replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  if (isNaN(+d)) return '';
  const k = time ? 'dt' : 'd';
  return (fmt[k] || (fmt[k] = new Intl.DateTimeFormat(S.lang, time ? { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } : { year: 'numeric', month: 'short', day: 'numeric' }))).format(d);
}
export function size(b: number): string { const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (b >= 1000 && i < 3) { b /= 1000; i++; } return num(Math.round(b * (b < 10 && i ? 10 : 1)) / (b < 10 && i ? 10 : 1)) + '\u00a0' + u[i]; }

// Worker calls
let worker: Worker | null = null, next = 1, live = 0, busyTimer: any = 0;
const wait: { [id: number]: { ok: (v: any) => void; no: (e: any) => void } } = {};
const failAll = () => { for (const k in wait) { wait[k].no({ code: 'unexpected', info: '' }); delete wait[k]; } worker = null; };
function send(op: string, args: any): Promise<any> {
  if (!worker) {
    worker = new Worker('/engine/worker.js');
    worker.onmessage = (e) => {
      const { id, result, error, state } = e.data, w = wait[id];
      delete wait[id];
      const old = S.step;
      if (state === null ? old : !old || old.rev !== state.rev || old.steps !== state.steps || old.lost !== state.lost || old.rest !== state.rest) { set({ step: state }); if (state && old && old.rev !== state.rev) onEdit(); }
      if (w) error ? w.no(error) : w.ok(result);
    };
    worker.onerror = (e) => { e.preventDefault(); failAll(); };
  }
  return new Promise((ok, no) => { const id = next++; wait[id] = { ok, no }; worker!.postMessage({ id, op, args }); });
}
export async function call(op: string, args?: any, quiet = false): Promise<any> {
  if (!quiet && ++live === 1) busyTimer = setTimeout(() => set({ busy: true }), 250);
  try { return await send(op, args); } finally { if (!quiet && --live === 0) { clearTimeout(busyTimer); if (S.busy) set({ busy: false }); } }
}

// Text being typed is written to the database before anything else happens.
let flushFn: (() => Promise<any>) | null = null;
export function setFlush(f: (() => Promise<any>) | null) { flushFn = f; }
export async function flush() { const f = flushFn; if (f) await f(); }

let toastId = 0, toastTimer: any = 0;
export function toast(text: string, o: { error?: boolean; undo?: boolean } = {}) {
  clearTimeout(toastTimer);
  set({ toast: { text, id: ++toastId, ...o } });
  toastTimer = setTimeout(() => set({ toast: null }), o.error ? 9000 : 6000);
}
export function errorText(e: any): string {
  const code = e && e.code, key = 'err_' + code;
  return has(key) ? t(key) : t('err_unexpected') + (e && e.info ? ' (' + String(e.info).slice(0, 160) + ')' : '');
}
/** Runs an edit, reports trouble and offers undo. Returns undefined when it failed. */
export async function act(op: string, args: any, done?: string | ((r: any) => string)): Promise<any> {
  try {
    await flush();
    const r = await call(op, args);
    if (done) toast(typeof done === 'function' ? done(r) : done, { undo: true });
    return r === undefined ? null : r;
  } catch (e: any) { toast(e && e.code === 'SQLITE_ERROR' ? String(e.info) : errorText(e), { error: true }); return undefined; }
}
export async function undo(back = true) {
  await flush();
  const label = await act(back ? 'undo' : 'redo', {});
  if (label) toast(t(back ? 'undone' : 'redone', { what: has('do_' + label) ? t('do_' + label) : '' }));
}

/** Reads from the worker again whenever the data or the arguments change. */
export function useCall<T = any>(op: string | null, args?: any): [T | undefined, () => void, any] {
  const s = useStore(), [v, setV] = useState<{ v?: T; e?: any }>({}), [n, again] = useState(0), last = useRef(0);
  const key = op + JSON.stringify(args || null) + '|' + (s.step ? s.step.rev : -1) + '|' + n;
  useEffect(() => {
    if (!op) return;
    const me = ++last.current;
    call(op, args).then((r) => { if (me === last.current) setV({ v: r }); }, (e) => { if (me === last.current) { setV({ e }); toast(errorText(e), { error: true }); } });
    return () => { last.current++; };
  }, [key]);
  return [v.v, () => again((x) => x + 1), v.e];
}

// Draft kept on this device so that a closed tab loses nothing
let draftTimer: any = 0, cost = 0;
function onEdit() {
  if (S.draftOff || !local.get('draft', true)) return;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(writeDraft, Math.max(2500, cost * 10));
}
async function writeDraft() { draftTimer = 0; const at = Date.now(); try { await call('draftSave', undefined, true); cost = Date.now() - at; } catch { S.draftOff = true; } }
export function stopDraft() { clearTimeout(draftTimer); draftTimer = 0; }
/** Writes a waiting draft at once. */
export async function saveDraft() { if (draftTimer) { stopDraft(); await writeDraft(); } }

// Address: #/section/id. Search text is never put there. The pages about the app have addresses of their own, such as /ru/privacy:
// they can be shared, found by search engines and counted. Moving to them inside the app does not reload it, so an open file stays open.
const parts = () => location.pathname.split('/').filter(Boolean), docAt = () => { const p = parts().pop() || ''; return isDoc(p) ? p : ''; };
/** Where the editor lives: / or the start page of a language. */
const HOME = ((l) => '/' + (l && LANGS[l] ? l : ''))(parts()[0]);
export const url = (path: string) => (isDoc(path) ? (S.lang === 'en' ? '' : '/' + S.lang) + '/' + path : HOME + '#/' + path);
/** Attributes of a link to a screen. */
export const to = (path: string) => (isDoc(path) ? { href: url(path), 'data-doc': path } : { href: '#/' + path });
// Every entry of the browser's history carries its number, so the app knows which screen a step back leads to.
// An open dialog is an entry of its own: the back button or gesture closes it and the page underneath stays.
interface Stop { path: string; up: boolean }
let tapped = 0, linked = false, pos = -1, trail: Stop[] = [], boxed = false, leaving: any = 0, later: (() => void)[] = [];
/** What the screens remember while a file is open: filters, scroll positions, the note being sorted. */
export let keep: { [k: string]: any } = {};
const OLD: { [k: string]: string } = { 'about/privacy': 'privacy', 'about/terms': 'terms' };
const here = () => { const h = location.hash, d = docAt(), p = d && h.slice(0, 2) !== '#/' ? d : h.replace(/^#\/?/, ''); return OLD[p] || p; };
/** A link inside the app that the browser can't follow without loading the page again. */
export function follow(path: string, link: boolean) { if (!isDoc(path) && !docAt()) return false; put(path, link); return true; }
/** Screens slide only after a tap inside the app: with the browser's own back gesture the page has already moved. A link inside a screen offers the way back to it, the menu does not. */
export function tap(link = true) { tapped = Date.now(); linked = link; }
function show(up: boolean, back: boolean, moved: boolean) { tapped = 0; trail[pos] = { path: here(), up }; set({ moved, back, route: here().split('/') }); }
/** Follows links, the address bar and the browser's own buttons. */
export function readRoute() {
  const s = history.state, old = !!s && typeof s.i === 'number', moved = Date.now() - tapped < 400, up = old ? !!s.up : linked && moved;
  if (old) pos = s.i; else { pos++; trail = trail.slice(0, pos); }
  if (!old || (s.box && !boxed)) history.replaceState({ i: pos, up }, '');
  // Addresses from before these pages had their own
  if (isDoc(here()) && location.hash.slice(0, 2) === '#/') history.replaceState(history.state, '', url(here()));
  show(up, old, moved);
}
function put(path: string, up: boolean, back = false, swap = false) {
  if (leaving) { later.push(() => put(path, up, back, swap)); return; }
  if (!swap && here() === path) { set({}); return; }
  if (!swap) { pos++; trail = trail.slice(0, pos); }
  // The entry of a dialog that has just closed turns into the new screen.
  if (boxed || swap) history.replaceState({ i: pos, up }, '', url(path)); else history.pushState({ i: pos, up }, '', url(path));
  boxed = false; show(up, back, true);
  if (S.dialog) dialogOpened();
}
export function go(...p: (string | number)[]) { put(p.join('/'), true); }
/** Goes to a screen without offering a way back from it. */
export function jump(path: string) { put(path, false, true); }
/** A file has been opened: nothing before this moment is worth returning to. */
export function begin(info: Info, path: string) { keep = {}; trail = []; Object.assign(S, { info, toast: null, opened: (S.opened || 0) + 1 }); put(path, false, false, true); }

const ROOTS = ['', 'notes', 'marks', 'bookmarks', 'tags', 'more'], ONE: { [k: string]: string } = { notes: 'note', marks: 'mark', bookmarks: 'bookmark', fields: 'field' };
export interface Way { name: string; from: boolean; one: boolean; run: () => void }
/** The way back from this screen: to where the person came from, otherwise one level up. With list the item open next to the list is ignored. */
export function wayBack(list = false): Way | null {
  const [a, b] = S.route; let i = pos;
  if (list) while (i > 0 && trail[i] && trail[i].path !== a && trail[i].path.split('/')[0] === a) i--;
  const at = trail[i], was = trail[i - 1], n = i - 1 - pos, one = !!b && !list;
  const known = at && was && at.up && (!list || at.path === a) && !(one && was.path !== a && was.path.split('/')[0] === a);
  const name = (p: string) => { const [x, y] = p.split('/'), k = y && ONE[x] ? ONE[x] : x; return S.info && has(k) ? t(k) : t('back'); };
  if (known) return { name: name(was.path), from: was.path.split('/')[0] !== a, one, run: () => step(n) };
  const up = !S.info ? '' : one ? a : ROOTS.indexOf(a) < 0 ? 'more' : null;
  return up === null ? null : { name: name(up), from: !S.info, one, run: () => jump(up) };
}
function step(n: number) {
  if (boxed && !leaving) quit();
  if (leaving) { later.push(() => step(n)); return; }
  tap(); history.go(n);
}
/** Leaves an item that no longer exists. */
export function leaveItem() { const w = wayBack(); if (w) w.run(); }

export function dialogOpened() { if (!boxed && !leaving) { boxed = true; history.pushState({ i: pos, up: !!trail[pos] && trail[pos].up, box: true }, ''); } }
export function dialogClosed() { setTimeout(() => { if (boxed && !leaving && !S.dialog) quit(); }, 0); }
// Steps out of the entry of a closed dialog. Whatever wants to move meanwhile waits for it.
function quit() { leaving = setTimeout(left, 500); history.back(); }
function left() { clearTimeout(leaving); leaving = 0; boxed = false; const l = later; later = []; l.forEach((f) => f()); if (S.dialog) dialogOpened(); }
export function popped() {
  const box = !!history.state && !!history.state.box;
  if (leaving) left();
  else if (boxed && !box) { boxed = false; if (S.dialog) set({ dialog: null }); }
  else if (box && !S.dialog) { boxed = true; quit(); }
  if (!leaving && here() !== S.route.join('/')) readRoute();
}
/** Usually popped() has already shown the screen. */
export function hashed() { const s = history.state; if (!s || s.i !== pos || here() !== S.route.join('/')) readRoute(); }

export function download(blob: Blob, name: string) {
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
