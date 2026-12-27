// Small shared pieces: icons, buttons, dialogs, colours and the virtual list.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { calm, leave, play, sheet } from './motion';
import { call, dialogClosed, dialogOpened, keep, num, S, scale, set, t, useStore, wayBack } from './state';

const P: { [k: string]: string } = {
  fold: 'M7 10l5 5 5-5',
  info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5.500M12 7.500h.01',
  alert: 'M12 4l9 16H3zM12 10v4.500M12 17.200h.01',
  note: 'M5 4h14v12l-4 4H5zM15 20v-4h4M8.5 9h7M8.5 12.5h4', mark: 'M4 20h16M7 16l9-12 4 3-9 12H7z', bookmark: 'M7 4h10v16l-5-4-5 4z', tag: 'M4 4h8l8 8-8 8-8-8zM8 8h.01',
  field: 'M4 7h16v10H4zM8 10v4', play: 'M4 6h11M4 11h11M4 16h7M16 13l5 3-5 3z', media: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 4M15 9h.01', more: 'M5 11a1 1 0 100 2 1 1 0 000-2zM12 11a1 1 0 100 2 1 1 0 000-2zM19 11a1 1 0 100 2 1 1 0 000-2z',
  chart: 'M5 20V11M12 20V4M19 20v-6', merge: 'M7 4v6c0 4 10 2 10 7v3M17 4v3M7 14v6', check: 'M5 12.5l4.5 4.5L19 7.5', health: 'M3 12h5l2-6 4 12 2-6h5', changes: 'M12 4v8M8 8h8M8 18h8', undo: 'M9 5L4 10l5 5M4 10h10a6 6 0 010 12h-3', redo: 'M15 5l5 5-5 5M20 10H10a6 6 0 000 12h3',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5', filter: 'M4 6h16M7 12h10M10 18h4', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
  open: 'M4 7V5h6l2 2h8v12H4z', out: 'M12 4v11M7 9l5-5 5 5M5 20h14', send: 'M4 11l16-7-6 16-3.500-6.500zM10.500 13.500L20 4', link: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5', help: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.500 9.500a2.500 2.500 0 114 2c-1 .8-1.500 1.200-1.500 2.200M12 16.800h.01', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3', cards: 'M7 7h13v13H7zM4 16V4h12', twin: 'M4 4h11v11H4zM9 15v5h11V9h-5', script: 'M6 4l12 8-12 8z', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', moon: 'M20 14.500A8.500 8.500 0 019.500 4 8.500 8.500 0 1020 14.500z', globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18', file: 'M6 3h8l4 4v14H6zM14 3v4h4', edit: 'M4 20h4L20 8l-4-4L4 16z',
};
export const Icon = ({ n }: { n: string }) => <svg class={'ic' + (/back|next|undo|redo/.test(n) ? ' flip' : '')} viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d={P[n] || ''} /></svg>;

type BtnProps = { icon?: string; label?: string; kind?: 'main' | 'ghost' | 'danger'; children?: ComponentChildren; class?: string; disabled?: boolean; type?: 'button' | 'submit'; onClick?: (e: MouseEvent) => void; [k: string]: any };
/** Without children the label is only spoken and shown as a hint. */
export function Btn({ icon, label, kind, children, class: c, ...p }: BtnProps) {
  return <button type="button" class={`btn ${kind || ''} ${children ? '' : 'sq'} ${c || ''}`} aria-label={children ? undefined : label} title={label} {...p}>{icon && <Icon n={icon} key={icon} />}{children && <span>{children}</span>}</button>;
}

export const colorName = (c: number) => t('color' + c);
export const COLORS = [1, 2, 3, 4, 5, 6];
export const Dot = ({ c }: { c: number | null | undefined }) => (c == null ? null : <i class={'dot c' + c} role="img" aria-label={colorName(c)} title={colorName(c)} />);
export function Swatches({ value, onPick }: { value?: number | null; onPick: (c: number) => void }) {
  return <div class="swatches" role="group" aria-label={t('color')}>{COLORS.map((c) => <button key={c} type="button" class={'swatch c' + c} aria-pressed={value === c} aria-label={colorName(c)} title={colorName(c)} onClick={() => onPick(c)}>{value === c && <Icon n="check" />}</button>)}</div>;
}

export function Select({ label, value, options, onChange, hide }: { label: string; value: string | number; options: [string | number, string][]; onChange: (v: string) => void; hide?: boolean }) {
  return <label class="field"><span class={hide ? 'sr' : ''}>{label}</span><select value={String(value)} onChange={(e) => onChange(e.currentTarget.value)}>{options.map(([v, n]) => <option key={v} value={String(v)}>{n}</option>)}</select></label>;
}
export function Text({ label, value, onInput, hint, area, ...p }: { label: string; value: string; onInput: (v: string) => void; hint?: string; area?: boolean; [k: string]: any }) {
  const props = { value, dir: 'auto', autocomplete: 'off', onInput: (e: any) => onInput(e.currentTarget.value), ...p } as any;
  return <label class="field"><span>{label}</span>{area ? <textarea rows={4} {...props} /> : <input type="text" {...props} />}{hint && <small>{hint}</small>}</label>;
}
export function Check({ label, checked, onChange, hint }: { label: ComponentChildren; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return <label class="check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} /><span>{label}{hint && <small>{hint}</small>}</span></label>;
}
export function Radio({ name, options, value, onChange, label }: { name: string; label: string; options: [string, string, string?][]; value: string; onChange: (v: string) => void }) {
  return <fieldset class="radios"><legend>{label}</legend>{options.map(([v, n, h]) => <label class="check" key={v}><input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /><span>{n}{h && <small>{h}</small>}</span></label>)}</fieldset>;
}
export function Pick({ label, multiple, onFiles, kind, accept, icon }: { label: string; multiple?: boolean; kind?: 'main'; accept?: string; icon?: string; onFiles: (f: File[]) => void }) {
  // No accept filter for backups: iOS greys out files with an extension it does not know.
  const ref = useRef<HTMLInputElement>(null);
  return <span class="pick"><Btn icon={icon || 'plus'} kind={kind} onClick={() => ref.current!.click()}>{label}</Btn><input ref={ref} class="hide" type="file" tabIndex={-1} aria-hidden="true" multiple={multiple} accept={accept} onChange={(e) => { const f = Array.prototype.slice.call(e.currentTarget.files || []); e.currentTarget.value = ''; if (f.length) onFiles(f); }} /></span>;
}
export const Warn = ({ children }: { children: ComponentChildren }) => <p class="alert"><Icon n="alert" /><span>{children}</span></p>;
export const Empty = ({ text, children }: { text: string; children?: ComponentChildren }) => <div class="empty"><p>{text}</p>{children}</div>;
/** The way back, named after the screen it leads to. One level up is offered only on small screens, where the menu does not show it. */
export function Back({ list }: { list?: boolean }) {
  useStore(); const w = wayBack(list);
  return w && <Btn class={'backto' + (w.from || (w.one && !ITEMS.test(S.route[0])) ? '' : ' only-narrow')} icon="back" kind="ghost" aria-label={w.name === t('back') ? w.name : t('back') + ': ' + w.name} onClick={w.run}>{w.name}</Btn>;
}
const ITEMS = /^(notes|marks|bookmarks|fields)$/;
export function Page({ title, intro, children, wide }: { title: string; intro?: string; children: ComponentChildren; wide?: boolean }) {
  return <div class="scroll" {...useScroll()}><div class={'page' + (wide ? ' wide' : '')}><Back /><h1>{title}</h1>{intro && <p class="intro">{intro}</p>}{children}</div></div>;
}
/** Remembers how far a screen was scrolled. */
export function useScroll() {
  const box = useRef<HTMLDivElement>(null), at = useRef('page ' + S.route.join('/')).current, want = useRef<number>((S.back && keep[at]) || 0);
  // After a step back the page is where it was, as soon as it is long enough again.
  useLayoutEffect(() => { const el = box.current!; if (want.current && el.scrollHeight - el.clientHeight >= want.current - 1) { el.scrollTop = want.current; want.current = 0; } });
  return { ref: box, onScroll: (e: any) => { want.current = 0; keep[at] = e.currentTarget.scrollTop; } };
}

// Dialogs
export function open(d: () => any) { set({ dialog: d }); dialogOpened(); }
export function close() { set({ dialog: null }); dialogClosed(); }
/** `menu` hangs the dialog under the header, that many pixels from the end of the line. On a phone it is a usual sheet. */
export function Dialog({ title, children, actions, wide, menu }: { menu?: number; title: string; children?: ComponentChildren; actions?: ComponentChildren; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  // Before paint, so that the first typed letter already lands in the dialog.
  useLayoutEffect(() => {
    const back = document.activeElement as HTMLElement | null, el = box.current!;
    const list = () => Array.prototype.filter.call(el.querySelectorAll('button,input,select,textarea,a[href]'), (x: any) => !x.disabled && x.offsetParent && x.tabIndex >= 0) as HTMLElement[];
    // A disabled button cannot take the focus, and without focus Escape would not close the dialog.
    (el.querySelector('[data-focus]:not(:disabled)') as HTMLElement || el).focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      if (e.key !== 'Tab') return;
      const l = list(), first = l[0], last = l[l.length - 1], a = document.activeElement;
      if (e.shiftKey && (a === first || a === el)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    };
    el.addEventListener('keydown', key);
    // On a phone the sheet follows a finger that pulls its top edge down
    const head = el.querySelector('.head') as HTMLElement; let from = -1, y = 0, at = 0;
    const down = (e: TouchEvent) => { from = sheet() && e.touches.length === 1 ? e.touches[0].clientY : -1; y = 0; at = Date.now(); };
    const pull = (e: TouchEvent) => { if (from < 0) return; y = Math.max(0, e.touches[0].clientY - from); if (e.cancelable) e.preventDefault(); el.style.animation = 'none'; el.style.transform = `translateY(${y}px)`; };
    const drop = () => { if (from < 0) return; from = -1; if (y > 110 || (y > 24 && y / (Date.now() - at) > 0.6)) { close(); return; } if (y) play(el, [{ transform: `translateY(${y}px)` }, { transform: 'none' }], 260); el.style.transform = ''; };
    head.addEventListener('touchstart', down, { passive: true }); head.addEventListener('touchmove', pull, { passive: false }); head.addEventListener('touchend', drop); head.addEventListener('touchcancel', drop);
    return () => {
      // The closed dialog slides away on its own, the page underneath can be used at once.
      const shade = el.parentElement!, body = el.querySelector('.body')!, top = body.scrollTop, tint = getComputedStyle(shade).backgroundColor;
      if (!S.dialog && !calm()) Promise.resolve().then(() => {
        el.removeAttribute('role'); el.removeAttribute('aria-modal'); el.style.animation = shade.style.animation = 'none';
        leave(shade, document.body, [[shade, [{ backgroundColor: tint }, { backgroundColor: 'rgba(0,0,0,0)' }]], [el, sheet() ? [{ transform: `translateY(${y}px)` }, { transform: 'translateY(105%)' }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }]]], sheet() ? 260 : 150);
        body.scrollTop = top;
      });
      el.removeEventListener('keydown', key); if (back && document.body.contains(back)) back.focus(); };
  }, []);
  return <div class={'shade' + (menu === undefined ? '' : ' menu')} onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div ref={box} class={'dialog' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} style={menu === undefined ? undefined : { marginInlineEnd: sheet() ? 0 : menu + 'px' }}>
      <div class="head"><h2>{title}</h2><Btn icon="x" label={t('close')} kind="ghost" onClick={close} /></div>
      <div class="body">{children}</div>{actions && <footer>{actions}</footer>}
    </div></div>;
}
export function confirm(title: string, text: string, yes: string, run: () => void) {
  open(() => <Dialog title={title} actions={<><Btn onClick={close}>{t('cancel')}</Btn><Btn kind="danger" data-focus onClick={() => { close(); run(); }}>{yes}</Btn></>}><p>{text}</p></Dialog>);
}
/** Asks for one line of text. */
export function ask(title: string, label: string, value: string, yes: string, run: (v: string) => void, type = 'text') {
  function Ask() {
    const [v, setV] = useState(value);
    const ok = () => { if (v.trim()) { close(); run(v); } };
    return <Dialog title={title} actions={<><Btn onClick={close}>{t('cancel')}</Btn><Btn kind="main" disabled={!v.trim()} onClick={ok}>{yes}</Btn></>}><form onSubmit={(e) => { e.preventDefault(); ok(); }}><Text label={label} value={v} onInput={setV} data-focus type={type} name="value" /></form></Dialog>;
  }
  open(() => <Ask />);
}

// Virtual list. Only visible rows exist, so its cost does not depend on the size of the library.
export interface Picked { all: boolean; ids: { [id: number]: true } }
export const none: Picked = { all: false, ids: {} };
export const pickedCount = (p: Picked, total: number) => { const n = Object.keys(p.ids).length; return p.all ? total - n : n; };
export const toSel = (p: Picked, filter: any) => { const ids = Object.keys(p.ids).map(Number); return p.all ? { filter, except: ids } : { ids }; };
const CHUNK = 60, MAX = 8e6;
interface Snap { total: number; rows: { [id: string]: { i: number; y: number; el: HTMLElement } } }
interface Cache { key: string; total: number; chunks: { [i: number]: any[] } }

export function List({ op, args, height: usual, row, onTotal, label, empty }: { op: string; args: any; height: number; label: string; row: (r: any, i: number) => ComponentChildren; onTotal?: (n: number) => void; empty: ComponentChildren }) {
  const [height] = useState(() => Math.round(usual * scale()));
  const base = op + JSON.stringify(args), want = useRef<number>(keep['list ' + base] || 0);
  const s = useStore(), box = useRef<HTMLDivElement>(null), [top, setTop] = useState(want.current), [view, setView] = useState(600), [, tick] = useState(0);
  const key = base + '|' + (s.step ? s.step.rev : 0);
  const cache = useRef<Cache>({ key: '', total: -1, chunks: {} }), asked = useRef<{ [k: string]: true }>({}), latest = useRef(key), focus = useRef(-1), prev = useRef(base), snap = useRef<Snap | null>(null), placed = useRef(0);
  latest.current = key;
  useLayoutEffect(() => {
    const el = box.current!, m = () => setView(el.clientHeight);
    m(); window.addEventListener('resize', m);
    const timer = setInterval(m, 1000);
    return () => { window.removeEventListener('resize', m); clearInterval(timer); };
  }, []);
  useEffect(() => { if (prev.current !== base) { prev.current = base; want.current = 0; box.current!.scrollTop = 0; setTop(0); } }, [base]);
  const c = cache.current, total = Math.max(0, c.total), full = total * height, tall = Math.min(full, MAX);
  // Past the browser's height limit the scrollbar is compressed and rows are placed relative to it.
  const real = full > MAX ? (top / Math.max(1, tall - view)) * (full - view) : top, shift = top - real;
  placed.current = shift;
  // A list opens where it was left.
  useLayoutEffect(() => { if (want.current && c.total > 0) { const el = box.current!; el.scrollTop = want.current; want.current = 0; setTop(el.scrollTop); } });
  const from = Math.max(0, Math.floor(real / height) - 6), to = Math.min(total, Math.ceil((real + view) / height) + 6);
  // After an edit, rows that stay glide to their new place, removed ones fade and restored ones appear.
  const remember = () => {
    const old = cache.current; snap.current = null;
    if (calm() || old.key.indexOf(base + '|') !== 0 || !box.current) return;
    const rows: Snap['rows'] = {};
    Array.prototype.forEach.call(box.current.querySelectorAll('[data-id]'), (el: HTMLElement) => { const i = Number(el.getAttribute('data-i')); rows[el.getAttribute('data-id')!] = { i, y: i * height + placed.current, el }; });
    snap.current = { total: old.total, rows };
  };
  useLayoutEffect(() => {
    const was = snap.current, now = cache.current; if (!was) return;
    snap.current = null;
    const seen: { [id: string]: true } = {}, less = was.total - now.total, holder = box.current!.querySelector('[role=list]');
    Array.prototype.forEach.call(box.current!.querySelectorAll('[data-id]'), (el: HTMLElement) => {
      const id = el.getAttribute('data-id')!, o = was.rows[id], y = Number(el.getAttribute('data-i')) * height + shift; seen[id] = true;
      if (o ? o.y !== y : less > 0) play(el, [{ transform: `translateY(${o ? o.y : y + Math.min(less, 8) * height}px)` }, { transform: `translateY(${y}px)` }], 300);
      else if (!o) play(el, [{ opacity: 0, transform: `translateY(${y}px) scale(.97)` }, { opacity: 1, transform: `translateY(${y}px)` }], 260);
    });
    if (less > 0 && holder) Object.keys(was.rows).forEach((id) => {
      const o = was.rows[id]; if (seen[id] || !now.chunks[Math.floor(o.i / CHUNK)] || o.el.parentNode) return;
      ['data-i', 'data-id', 'role', 'aria-setsize', 'aria-posinset'].forEach((a) => o.el.removeAttribute(a));
      leave(o.el, holder, [[o.el, [{ opacity: 1, transform: `translateY(${o.y}px)` }, { opacity: 0, transform: `translateY(${o.y}px) scale(.97)` }]]], 180);
    });
  });
  useEffect(() => {
    const fresh = cache.current.key !== key, a = Math.floor(from / CHUNK), b = Math.floor(Math.max(from, to - 1) / CHUNK);
    for (let i = a; i <= b; i++) {
      if ((!fresh && cache.current.chunks[i]) || asked.current[key + i]) continue;
      asked.current[key + i] = true;
      call(op, { ...args, offset: i * CHUNK, limit: CHUNK }).then((r) => {
        delete asked.current[key + i];
        if (latest.current !== key) return;
        if (cache.current.key !== key) { remember(); cache.current = { key, total: r.total, chunks: {} }; }
        cache.current.chunks[i] = r.rows;
        if (onTotal) onTotal(r.total);
        tick((n) => n + 1);
      }, () => { delete asked.current[key + i]; });
    }
  }, [key, from, to]);
  useEffect(() => { if (focus.current >= 0) { const el = box.current!.querySelector(`[data-i="${focus.current}"] .hit`) as HTMLElement; if (el) { focus.current = -1; el.focus(); } } });
  const onKey = (e: KeyboardEvent) => {
    const d = { ArrowDown: 1, ArrowUp: -1, PageDown: Math.floor(view / height), PageUp: -Math.floor(view / height), Home: -1e9, End: 1e9 }[e.key];
    const li = (e.target as HTMLElement).closest('[data-i]');
    if (!d || !li || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) && (e.target as HTMLInputElement).type !== 'checkbox') return;
    e.preventDefault();
    const i = Math.max(0, Math.min(total - 1, Number(li.getAttribute('data-i')) + d)), el = box.current!, y = i * height;
    focus.current = i;
    const at = full > MAX ? (y / (full - view)) * (tall - view) : y;
    if (y < real || y + height > real + view) el.scrollTop = Math.max(0, d > 0 ? at - view + height * 2 : at - height);
    tick((n) => n + 1);
  };
  const rows = [];
  for (let i = from; i < to; i++) { const k = c.chunks[Math.floor(i / CHUNK)], r = k && k[i % CHUNK]; const id = r && r.id != null ? r.id : undefined; rows.push(<div key={id === undefined ? i : 'r' + id} data-id={id} role="listitem" aria-setsize={total} aria-posinset={i + 1} data-i={i} class="row" style={{ height: height + 'px', transform: `translateY(${i * height + shift}px)` }}>{r ? row(r, i) : <div class="ghostrow" />}</div>); }
  return <div ref={box} class="scroll list" onScroll={(e) => { const y = e.currentTarget.scrollTop; keep['list ' + base] = y; setTop(y); }} onKeyDown={onKey}>
    {c.total === 0 ? empty : <div role="list" aria-label={`${label}: ${num(total)}`} style={{ height: tall + 'px', position: 'relative' }}>{rows}</div>}
  </div>;
}

/** The type is written in the backup. Anything that could run as a page is shown as plain data. */
export const mediaType = (m: unknown) => (/^(image|video|audio)\/[\w.+-]+$/i.test(String(m)) && !/svg|xml|html/i.test(String(m)) ? String(m) : 'application/octet-stream');
/** Address of a file from the backup, released when it is no longer shown. */
export function useMedia(path: string | null | undefined, mime = ''): string {
  const [u, setU] = useState('');
  useEffect(() => {
    let url = '', on = true;
    if (path) call('mediaFile', { path }, true).then((b: Blob | null) => { if (on && b) { url = URL.createObjectURL(new Blob([b], { type: mediaType(mime || 'image/jpeg') })); setU(url); } }, () => {});
    return () => { on = false; if (url) URL.revokeObjectURL(url); setU(''); };
  }, [path]);
  return u;
}
export function useDebounced<T>(v: T, ms: number): T { const [d, setD] = useState(v); useEffect(() => { const x = setTimeout(() => setD(v), ms); return () => clearTimeout(x); }, [v]); return d; }
