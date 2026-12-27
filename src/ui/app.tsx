// Frame of the app: start screen, navigation, command palette, help and settings.
import { BOOK, Logo, RIBBON } from './logo';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { act, begin, call, date, errorText, FIRST, flush, go, has, jump, keep, LANGS, local, num, pref, PREFS, S, set, setLang, setPref, stopDraft, t, to, toast, undo, url, useCall, useStore, type Info } from './state';
import { ask, Btn, close, confirm, Dialog, Icon, open, Page, Pick, Radio, Select, useScroll } from './bits';
import { DocBody, DOCS, Intro, isDoc, pageTitle } from './doc';
import { Library, shown, type LibKind } from './library';
import { LangButton } from './lang';
import { mailing } from './mail';
import { bookGone, bookOpen, bookRead, calm, fadeTheme, phone, play, side } from './motion';
import { Media, Playlists, Tags } from './lists';
import { addBad, addHere, addOther, askSwitch, Changes, clearBad, CopyLine, Expert, ExportDialog, Import, Merge, Overview, PartDialog, OldDialog, Private, Repair, SaveDialog, Scripts, Similar, switchTo, Translate, Triage } from './tools';

const MAIN: [string, string][] = [['notes', 'note'], ['marks', 'mark'], ['bookmarks', 'bookmark'], ['tags', 'tag'], ['fields', 'field'], ['playlists', 'play'], ['media', 'media']];
const TABS = ['notes', 'marks', 'bookmarks', 'tags'];
const TOOLS: [string, string][] = [['overview', 'chart'], ['merge', 'merge'], ['repair', 'health'], ['changes', 'changes']];
const MORE: [string, string][] = [['triage', 'cards'], ['similar', 'twin'], ['import', 'plus'], ['private', 'lock'], ['translate', 'globe'], ['scripts', 'script'], ['expert', 'code']];
const LAST: [string, string][] = [['settings', 'gear'], ['help', 'help']], ABOUT: [string, string] = ['about', 'info'];

async function start(op: string, args: any) {
  bookRead(BOOK, RIBBON);
  try { const info: Info = await call(op, args), first = pref().first; begin(info, FIRST.indexOf(first) < 0 ? FIRST[0] : first); bookOpen(); if (info.part) open(() => <PartDialog />); else if (info.old && op === 'open') open(() => <OldDialog skipped={info.old!.skipped} />); return true; } catch (e: any) {
    bookGone();
    if (e.code === 'locked' || e.code === 'badPassword') { ask(t('lockedFile'), e.code === 'badPassword' ? t('err_badPassword') : t('password'), '', t('open'), (password) => start(op, { ...args, password }), 'password'); return false; }
    toast(errorText(e), { error: true }); return false;
  }
}
export async function openFile(f: File) {
  // Shared notes wait for a backup to go into, so there is nothing to ask.
  if (S.info && S.info.part) return addOther([f]);
  if (S.info) {
    open(() => <Dialog title={f.name} actions={<><Btn onClick={close}>{t('cancel')}</Btn><Btn onClick={() => { close(); replaceWith(f); }}>{t('openInstead')}</Btn><Btn kind="main" onClick={() => { close(); addOther([f], true); }}>{t('compare')}</Btn></>}><p>{t('openSecond')}</p></Dialog>);
    return;
  }
  await start('open', { file: f, name: f.name });
}
/** Several files at once: the most suitable one becomes the main copy, the others wait on the merge screen. */
export async function openFiles(l: File[]) {
  if (l.length === 1) return openFile(l[0]);
  if (S.info) return addOther(l);
  clearBad(); bookRead(BOOK, RIBBON);
  const failed: [File, any][] = [];
  for (let i = 0; i < l.length; i++) {
    let info: Info;
    try { info = await call('open', { file: l[i], name: l[i].name }); } catch (e) { failed.push([l[i], e]); continue; }
    begin(info, 'merge'); bookOpen();
    await addOther(l.slice(i + 1));
    failed.forEach(([f, e]) => addBad(f, e));
    const best = await call('main', {}).catch(() => null);
    if (best) set({ info: best });
    window.dispatchEvent(new Event('others'));
    return;
  }
  bookGone();
  // Nothing opened: the first locked file asks for its password, otherwise the reason is shown.
  const locked = failed.filter((x) => x[1].code === 'locked')[0];
  if (locked) await start('open', { file: locked[0], name: locked[0].name }); else toast(failed.map(([f, e]) => f.name + ': ' + errorText(e)).join('\n'), { error: true });
}
async function replaceWith(f: File) { await flush(); await leave(); await start('open', { file: f, name: f.name }); }
async function leave() { stopDraft(); clearBad(); await call('close'); await call('draftClear').catch(() => {}); set({ info: null, step: null }); jump(''); }
const demoText = () => ({ notes: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => [t('demo_t' + i), t('demo_n' + i), i % 4 === 0 ? -1 : i % 3]), tags: [t('demo_tag1'), t('demo_tag2'), t('demo_tag3')], playlist: t('demo_playlist'), items: [t('demo_item1'), t('demo_item2')] });
export const demo = () => start('demo', { text: demoText() });

/** The start page. An open file stays open behind it, and its card takes the place of the draft. */
function Start() {
  const a = useStore().route[0], page = isDoc(a) || a === 'settings' ? a : '';
  useGlide(page, () => (S.back ? -32 : 32));
  return <Shell bare>{isDoc(page) ? <DocPage name={page} key={page} /> : page ? <Settings /> : <Welcome />}</Shell>;
}
let last = '';
/** The new screen comes in softly from the side it leads to. A step back by the browser itself has already moved the page. */
function useGlide(a: string, way: (was: string) => number) {
  const fresh = useRef(true);
  useLayoutEffect(() => {
    const was = last, first = fresh.current, main = document.getElementById('main'); last = a; fresh.current = false;
    // An opened file has a movement of its own
    if (was === a || !S.moved || !main || (first && !isDoc(a) && !isDoc(was))) return;
    const from = way(was);
    if (from === from) play(main.querySelector('.glow + .scroll') || main.firstElementChild, [{ opacity: from ? 0 : 0.3, transform: from ? side(from, 'px') : 'none' }, { opacity: 1, transform: 'none' }], from ? 320 : 160);
  }, [a]);
}
function Welcome() {
  const s = useStore(), scroll = useScroll(), [draft, setDraft] = useState<any>(null), file = s.info;
  useEffect(() => { if (file) setDraft(null); else call('draftInfo', undefined, true).then((d) => { if (!S.info) setDraft(d); }, () => {}); }, [!!file]);
  return <><div class="glow" aria-hidden="true"><i /><i /><i /></div><div class="scroll home" {...scroll}><div class="hero">
    <h1>{t('heroTitle')}</h1><p>{t('heroText')}</p>
    <div class="drop"><Pick kind="main" icon="open" multiple label={t('openBackup')} onFiles={openFiles} /><p class="only-wide">{t('dropHere')}</p><p>{t('pickMany')}</p></div>
    {file && <div class="draft"><div class="grow"><b dir="auto">{file.name}</b><small>{t('changesCount', { n: s.step ? s.step.steps : 0 })}</small></div><Btn onClick={() => jump('notes')}>{t('continue')}</Btn></div>}
    {!file && draft && <div class="draft"><div class="grow"><b dir="auto">{draft.name}</b><small>{date(draft.when, true)} · {t('changesCount', { n: draft.steps })}</small></div><Btn onClick={() => start('draftOpen', {})}>{t('continue')}</Btn><Btn icon="x" kind="ghost" label={t('delete')} onClick={() => confirm(t('deleteDraft'), t('deleteDraftHint'), t('delete'), async () => { await call('draftClear'); setDraft(null); })} /></div>}
    {!file && <p><button type="button" class="text" onClick={demo}>{t('tryDemo')}</button></p>}
    <ul class="facts"><li><Icon n="lock" /><span>{t('fact1')}</span></li><li><Icon n="check" /><span>{t('fact2')}</span></li><li><Icon n="undo" /><span>{t('fact3')}</span></li></ul>
    {!file && s.docs && <Intro docs={s.docs} lang={s.lang} say={t} url={url} />}
  </div><Footer /></div></>;
}
/** The author's name is a link, so the sentence around it is split. A new tab keeps an open file safe. */
// pages/[[...path]].tsx holds the same footer as plain HTML.
const Footer = () => <footer class="site"><div class="in">
  <div class="line"><b {...({ translate: 'no' } as any)}>{t('app')}</b><nav aria-label={t('app')}><ul>{DOCS.map((k) => <li key={k}><a {...to(k)}>{t(k)}</a></li>)}<li><a href="https://github.com/tillrd/LibKit" target="_blank" rel="noopener noreferrer" {...({ translate: 'no' } as any)}>GitHub</a></li></ul></nav></div>
  <div class="line end"><p>{t('unofficial')}</p><p class="by"><span dir="ltr" lang="en" {...({ translate: 'no' } as any)}><a href="https://github.com/tillrd/LibKit" target="_blank" rel="noopener noreferrer">LibKit</a>by<a href="https://github.com/tillrd" target="_blank" rel="noopener noreferrer">@tillrd</a></span></p></div></div></footer>;

const NavLink = ({ k, icon, n }: { k: string; icon: string; n?: number }) => { const s = useStore(), on = (s.route[0] || 'notes') === k; return <a {...to(k)} aria-current={on ? 'page' : undefined} class={on ? 'on' : ''}><Icon n={icon} /><span>{t(k)}</span>{n !== undefined && <small>{num(n)}</small>}</a>; };

function Shell({ children, bare }: { children: any; bare?: boolean }) {
  const s = useStore(), n = s.step ? s.step.steps : 0, [c, setC] = useState<any>({}), r = s.route[0] || 'notes', extra = MORE.filter((x) => x[0] === r)[0];
  useEffect(() => { if (!bare) call('counts', undefined, true).then(setC, () => {}); }, [bare, s.step && s.step.rev]);
  const inMore = TABS.indexOf(r) < 0;
  return <div class={'app' + (bare ? ' bare' : '')}>
    <a class="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')!.focus(); }}>{t('skip')}</a>
    <header class="top"><a class="brand" {...({ translate: 'no' } as any)} aria-label={t('app')} href="#/"><Logo /><b class={bare ? '' : 'only-wide'}>{t('app')}</b></a>
      {!bare && <button type="button" class="file" aria-haspopup="dialog" title={s.info!.name} aria-label={t('backups') + ': ' + s.info!.name} onClick={(e) => backups(e.currentTarget)}><span dir="auto">{s.info!.name}</span><Icon n="fold" /></button>}<span class="grow" /><LangButton /><ThemeButton />
      {bare ? <Btn icon="help" kind="ghost" label={t('help')} onClick={() => go('help')} /> : <>
        <Btn class="only-wide" icon="search" kind="ghost" label={t('commands') + ' (Ctrl/⌘ K)'} onClick={palette} />
        <Btn icon="undo" kind="ghost" label={t('undo')} disabled={!s.step || !s.step.undo} onClick={() => undo()} /><Btn icon="redo" kind="ghost" label={t('redo')} disabled={!s.step || !s.step.redo} onClick={() => undo(false)} />
        <Btn kind="main" onClick={saveBackup}>{t('export')}{n > 0 && <span class="badge">{num(n)}</span>}</Btn></>}
    </header>
    {!bare && <nav class="side" aria-label={t('sections')}>{MAIN.map(([k, i]) => <NavLink key={k} k={k} icon={i} n={c[k]} />)}<hr />{TOOLS.map(([k, i]) => <NavLink key={k} k={k} icon={i} />)}<hr /><a href="#/more" class={r === 'more' ? 'on' : ''} aria-current={r === 'more' ? 'page' : undefined}><Icon n="more" /><span>{t('more')}</span></a>{extra && <div class="sub"><NavLink k={extra[0]} icon={extra[1]} /></div>}<span class="grow" />{LAST.map(([k, i]) => <NavLink key={k} k={k} icon={i} />)}</nav>}
    <main id="main" tabIndex={-1}>{children}</main>
    {!bare && <nav class="tabs" aria-label={t('sections')}>{MAIN.filter((x) => TABS.indexOf(x[0]) >= 0).map(([k, i]) => <NavLink key={k} k={k} icon={i} />)}<a href="#/more" class={inMore ? 'on' : ''} aria-current={r === 'more' ? 'page' : undefined}><Icon n="more" /><span>{t('more')}</span></a></nav>}
  </div>;
}
export const saveBackup = () => open(() => <SaveDialog />);

function More() {
  const Row = ([k, i]: [string, string]) => <li key={k}><a class="hit grow" {...to(k)}><Icon n={i} /><span><b>{t(k)}</b><small>{t('about_' + k)}</small></span><Icon n="next" /></a></li>;
  return <Page title={t('more')}><ul class="rows links only-narrow">{MAIN.filter((x) => TABS.indexOf(x[0]) < 0).concat(TOOLS).map(Row)}</ul><h2>{t('tools')}</h2><ul class="rows links">{MORE.map(Row)}<li><button type="button" class="hit grow" onClick={() => open(() => <ExportDialog />)}><Icon n="out" /><span><b>{t('saveAs')}</b><small>{t('about_saveAs')}</small></span><Icon n="next" /></button></li></ul><h2>{t('app')}</h2><ul class="rows links">{LAST.concat([ABOUT]).map(Row)}<li><button type="button" class="hit grow" onClick={() => backups()}><Icon n="file" /><span><b>{t('backups')}</b><small dir="auto">{S.info!.name}</small></span><Icon n="next" /></button></li><li><button type="button" class="hit grow" onClick={closeFile}><Icon n="x" /><span><b>{t('closeFile')}</b><small>{t('about_closeFile')}</small></span></button></li></ul></Page>;
}

// Backups: the menu behind the name of the file in the header, and the way out
async function backups(from?: HTMLElement) { await flush(); const x = await call('others'); open(() => <Backups from={from} first={x} />); }
/** On a wide screen the menu hangs under the name, their beginnings in line. Without the name it is a usual dialog. */
function under(from?: HTMLElement) {
  if (!from) return undefined;
  const r = from.getBoundingClientRect(), W = document.documentElement.clientWidth, start = document.documentElement.dir === 'rtl' ? W - r.right : r.left;
  return Math.max(8, Math.min(W - start - 340, W - 348));
}
function Backups({ from, first }: { from?: HTMLElement; first: any }) {
  const [now, again] = useCall<any>('others'), x = now || first, [at, setAt] = useState(() => under(from));
  useEffect(() => { const f = () => setAt(under(from)); window.addEventListener('resize', f); window.addEventListener('others', again); return () => { window.removeEventListener('resize', f); window.removeEventListener('others', again); }; }, []);
  const add = async (l: File[]) => { if (!(await addHere(l))) { close(); go('merge'); } };
  return <Dialog title={t('backups')} menu={at}>
    <ul class="rows copies"><li><div class="hit grow" aria-current="true"><CopyLine o={x.current} /></div><Icon n="check" /></li>
      {x.list.map((o: any) => <li key={o.id}><button type="button" class="hit grow" onClick={() => askSwitch(o)}><CopyLine o={o} /></button></li>)}</ul>
    <div class="ways"><Pick multiple label={t('addBackups')} onFiles={add} />{x.list.length > 0 && <Btn icon="merge" onClick={() => { close(); go('merge'); }}>{t('merge')}</Btn>}<Btn icon="x" onClick={closeFile}>{t('exitStart')}</Btn></div>
  </Dialog>;
}
/** Always asks, and tells what would be lost in which backup. */
export async function closeFile() {
  await flush();
  const x = await call('others'), all = [x.current].concat(x.list).filter((o: any) => o.lost), n = all.reduce((k: number, o: any) => k + o.lost, 0);
  // One backup after the other, then the question comes again
  const save = async () => { close(); if (all[0].id && !(await switchTo(all[0].id))) return; open(() => <SaveDialog then={closeFile} />); };
  open(() => <Dialog key="exit" title={t('exitStart')} actions={<><Btn data-focus={n ? '' : undefined} onClick={close}>{t('stay')}</Btn>{n > 0 && <Btn onClick={save}>{t('saveFirst')}</Btn>}<Btn kind={n ? 'danger' : 'main'} data-focus={n ? undefined : ''} onClick={() => { close(); leave(); }}>{t('closeFile')}</Btn></>}>
    <p>{n ? t('closeWarn', { n }) : t('exitClean')}</p>{n > 0 && <ul class="points">{all.map((o: any) => <li key={o.id}><b dir="auto">{o.name}</b> – {t('changesCount', { n: o.lost })}</li>)}</ul>}</Dialog>);
}

export function applyTheme(v: string) { try { localStorage.setItem('bs.theme', JSON.stringify(v)); } catch { /* private mode */ } fadeTheme(() => window.dispatchEvent(new Event('theme'))); }
/** Switches between light and dark. The theme itself is set by public/theme.js, also when the device changes it. */
function ThemeButton() {
  const now = () => document.documentElement.getAttribute('data-theme') === 'dark', [dark, setDark] = useState(now), [turn, setTurn] = useState(false);
  useEffect(() => { const o = new MutationObserver(() => setDark(now())); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); setDark(now()); return () => o.disconnect(); }, []);
  return <Btn class={'theme' + (turn ? ' turn' : '')} icon={dark ? 'sun' : 'moon'} kind="ghost" label={t(dark ? 'theme_light' : 'theme_dark')} onClick={() => { setTurn(true); applyTheme(now() ? 'light' : 'dark'); }} />;
}
function Settings() {
  const s = useStore(), [theme, setTheme] = useState(local.get('theme', 'system')), [draft, setDraft] = useState(local.get('draft', true));
  useEffect(() => { const f = () => setTheme(local.get('theme', 'system')); window.addEventListener('theme', f); return () => window.removeEventListener('theme', f); }, []);
  const [p, setP] = useState(pref), put = (x: Partial<typeof PREFS>) => setP(setPref(x));
  return <Page title={t('settings')}>
    <h2>{t('look')}</h2>
    <Select label={t('appLanguage')} value={s.lang} onChange={(l) => setLang(l)} options={Object.keys(LANGS).map((k) => [k, LANGS[k]])} />
    <Radio name="theme" label={t('theme')} value={theme} onChange={(v) => { setTheme(v); applyTheme(v); }} options={['system', 'light', 'dark'].map((k) => [k, t('theme_' + k)])} />
    <Radio name="size" label={t('textSize')} value={p.size} onChange={(size) => put({ size })} options={['normal', 'large', 'huge'].map((k) => [k, t('size_' + k)])} />
    <Radio name="motion" label={t('motion')} value={p.still ? 'off' : 'system'} onChange={(v) => put({ still: v === 'off' })} options={[['system', t('theme_system')], ['off', t('off')]]} />
    <label class="check switch"><input type="checkbox" name="dense" checked={p.dense} onChange={(e) => put({ dense: e.currentTarget.checked })} /><span>{t('dense')}<small>{t('denseHint')}</small></span></label>
    <h2>{t('work')}</h2>
    <Select label={t('firstScreen')} value={p.first} onChange={(first) => put({ first })} options={FIRST.map((k) => [k, t(k)])} />
    <Select label={t('merge') + '. ' + t('policy')} value={p.policy} onChange={(policy) => put({ policy })} options={['newest', 'mine', 'theirs', 'both'].map((k) => [k, t('policy_' + k)])} />
    <Select label={t('oldAfter')} value={p.old} onChange={(v) => put({ old: Number(v) })} options={[[30, t('afterDays', { n: 30 })], [90, t('afterDays', { n: 90 })], [0, t('never')]]} />
    <h2>{t('dataTitle')}</h2>
    <label class="check switch"><input type="checkbox" checked={draft} onChange={(e) => { const v = e.currentTarget.checked; setDraft(v); local.set('draft', v); if (!v) { stopDraft(); call('draftClear').catch(() => {}); } }} /><span>{t('keepDraft')}<small>{t('keepDraftHint')}</small></span></label>
    <CountSwitch />
    <h3>{t('reset')}</h3><p>{t('resetHint')}</p><Btn class="reset" onClick={() => confirm(t('reset'), t('resetHint'), t('reset'), () => { put(PREFS); applyTheme('system'); toast(t('done')); })}>{t('reset')}</Btn>
    <h3>{t('eraseTitle')}</h3><p>{t('eraseHint')}</p><EraseButton />
  </Page>;
}
/** Nobody is counted without a yes, so the switch is on until then. public/theme.js acts on the choice and hides the question. */
function CountSwitch() {
  const [off, setOff] = useState(local.get('nocount', true));
  useEffect(() => { const f = () => setOff(local.get('nocount', true)); window.addEventListener('visits', f); return () => window.removeEventListener('visits', f); }, []);
  return <label class="check switch"><input type="checkbox" checked={off} onChange={(e) => { local.set('nocount', e.currentTarget.checked); window.dispatchEvent(new Event('visits')); }} /><span>{t('noCount')}<small>{t('noCountHint')}</small></span></label>;
}
/** In the settings and on the cookies page, which is open to people without a file too. */
const EraseButton = () => <Btn kind="danger" onClick={() => confirm(t('eraseTitle'), t('eraseHint'), t('erase'), erase)}>{t('erase')}</Btn>;
async function erase() {
  stopDraft(); local.clear();
  await call('draftClear').catch(() => {});
  // The personal data is gone by now. A browser that still downloads the files of the app would answer only after that, so the wait is short.
  try { const k = await caches.keys(); await Promise.all(k.map((x) => caches.delete(x))); const r = await navigator.serviceWorker.getRegistrations(); await Promise.race([Promise.all(r.map((x) => x.unregister())), new Promise((ok) => setTimeout(ok, 1500))]); } catch { /* not supported */ }
  S.step = null; history.replaceState(null, '', url('')); location.reload();
}

/** One of the pages about the app. */
function DocPage({ name }: { name: string }) {
  const s = useStore(), [q, setQ] = useState(''), box = useRef<HTMLDivElement>(null);
  const show = (id: string, soft: boolean) => {
    const e = /^[\w-]+$/.test(id) && document.getElementById(id); if (!e || !box.current!.contains(e)) return false;
    e.scrollIntoView(soft && !calm() ? { behavior: 'smooth' } : true); if (soft) e.focus({ preventScroll: true }); return true;
  };
  useEffect(() => { if (s.docs && !S.back) show(location.hash.slice(1), false); }, [!!s.docs]);
  // Contents of the page: the address changes, but the step back still leaves the page.
  const jumpTo = (e: MouseEvent) => {
    const a = (e.target as Element).closest('a[href^="#"]'), id = a ? a.getAttribute('href')!.slice(1) : '';
    if (!id || id[0] === '/' || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (show(id, true)) { e.preventDefault(); history.replaceState(history.state, '', '#' + id); }
  };
  return <Page title={t(name)}><div ref={box} onClick={jumpTo}>{s.docs && <DocBody name={name} docs={s.docs} lang={s.lang} say={t} url={url} q={q}
    search={name === 'help' && <input type="search" class="find" autocomplete="off" aria-label={s.docs.ui.find} placeholder={s.docs.ui.find} value={q} onInput={(e) => setQ(e.currentTarget.value)} />}
    add={{ count: <CountSwitch />, erase: <EraseButton />, demo: !s.info && <Btn onClick={demo}>{t('tryDemo')}</Btn> }} />}</div></Page>;
}

// Command palette
export function palette() { open(() => <Palette />); }
function Palette() {
  const [q, setQ] = useState(''), [i, setI] = useState(0), [notes, setNotes] = useState<any[]>([]), box = useRef<HTMLDivElement>(null);
  useEffect(() => { let on = true; const id = setTimeout(() => { if (q.trim().length > 1) call('page', { kind: 'notes', filter: { q }, offset: 0, limit: 8 }, true).then((r) => { if (on) setNotes(r.rows); }, () => {}); else setNotes([]); }, 120); setI(0); return () => { on = false; clearTimeout(id); }; }, [q]);
  const cmds: [string, string, () => void][] = MAIN.concat(TOOLS, MORE, LAST, [ABOUT]).map(([k, ic]) => [t(k), ic, () => go(k)] as [string, string, () => void]).concat([[t('export'), 'out', saveBackup], [t('saveAs'), 'out', () => open(() => <ExportDialog />)], [t('newNote'), 'plus', async () => { const n = await act('noteCreate', { title: '', content: '' }); if (n) go('notes', n); }], [t('theme_light'), 'gear', () => applyTheme('light')], [t('theme_dark'), 'gear', () => applyTheme('dark')], [t('closeFile'), 'x', closeFile]]);
  const n = q.trim().toLowerCase(), hits = cmds.filter((c) => !n || c[0].toLowerCase().indexOf(n) >= 0).concat(notes.map((x) => [x.title || (x.content || '').slice(0, 80) || t('emptyNote'), 'note', () => { keep['filter notes'] = { q }; go('notes', x.id); }]));
  const run = (x: any) => { close(); x[2](); };
  useEffect(() => { const e = box.current && box.current.querySelector('[aria-selected=true]'); if (e) e.scrollIntoView({ block: 'nearest' }); }, [i]);
  return <Dialog title={t('commands')}><input type="text" data-focus class="big-input" role="combobox" aria-expanded="true" aria-controls="cmds" aria-activedescendant={hits[i] ? 'cmd' + i : undefined} aria-label={t('commands')} dir="auto" autocomplete="off" placeholder={t('commandsHint') + '…'} value={q} onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(hits.length - 1, i + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)); } if (e.key === 'Enter' && hits[i]) { e.preventDefault(); run(hits[i]); } }} />
    <div class="cmds" id="cmds" role="listbox" aria-label={t('commands')} ref={box}>{hits.map((x, k) => <div role="option" id={'cmd' + k} aria-selected={k === i} key={k} onClick={() => run(x)} onMouseMove={() => k !== i && setI(k)}><Icon n={x[1]} /><span dir="auto">{x[0]}</span></div>)}</div></Dialog>;
}

function View() {
  const [a, b] = useStore().route, id = b ? Number(b) : undefined, deep = (x: string) => x !== 'more' && TABS.indexOf(x) < 0;
  useGlide(a, (was) => (b && phone() ? NaN : isDoc(a) || isDoc(was) ? (S.back ? -32 : 32) : !phone() ? 0 : deep(a) ? 32 : a === 'more' && deep(was) ? -32 : 0));
  if (/^(notes|marks|bookmarks|fields)$/.test(a)) return <Library key={a + shown} kind={a as LibKind} id={id} />;
  const V: { [k: string]: any } = { tags: Tags, media: Media, overview: Overview, repair: Repair, changes: Changes, triage: Triage, similar: Similar, import: Import, private: Private, translate: Translate, expert: Expert, settings: Settings, more: More };
  if (isDoc(a)) return <DocPage name={a} key={a} />;
  if (a === 'playlists') return <Playlists key={id} id={id} />;
  if (a === 'scripts') return <Scripts key={id} id={id} />;
  if (a === 'merge') return <Merge id={id} />;
  const C = V[a];
  return C ? <C /> : <Library key="notes" kind="notes" />;
}

export function App() {
  const s = useStore(), [over, setOver] = useState(false), depth = useRef(0);
  useEffect(() => {
    const files = (e: DragEvent) => !!e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0;
    const enter = (e: DragEvent) => { if (files(e)) { e.preventDefault(); depth.current++; setOver(true); } }, out = (e: DragEvent) => { if (files(e) && --depth.current <= 0) { depth.current = 0; setOver(false); } }, ov = (e: DragEvent) => { if (files(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); depth.current = 0; setOver(false); const l = Array.prototype.slice.call(e.dataTransfer!.files) as File[]; if (l.length) openFiles(l); };
    const key = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey, typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName), k = e.key.toLowerCase();
      if (!S.info || !S.route[0] || S.dialog) return;
      if (mod && k === 'k') { e.preventDefault(); palette(); } else if (mod && k === 's') { e.preventDefault(); saveBackup(); } else if (mod && k === 'z' && !typing) { e.preventDefault(); undo(!e.shiftKey); } else if (mod && k === 'y' && !typing) { e.preventDefault(); undo(false); } else if (k === '/' && !typing && !mod) { const f = document.getElementById('search'); if (f) { e.preventDefault(); f.focus(); } }
    };
    const bye = (e: BeforeUnloadEvent) => { if (S.step && (S.step.steps || S.step.rest) && !mailing) { e.preventDefault(); e.returnValue = ''; } };
    const ev: [string, any][] = [['dragenter', enter], ['dragleave', out], ['dragover', ov], ['drop', drop], ['keydown', key], ['beforeunload', bye]];
    ev.forEach(([n, f]) => window.addEventListener(n, f));
    return () => ev.forEach(([n, f]) => window.removeEventListener(n, f));
  }, []);
  const name = s.route[0];
  useEffect(() => { document.title = !name || isDoc(name) ? pageTitle(name, t) : has(name) && (s.info || name === 'settings') ? t(name) + ' – ' + t('app') : t('app'); }, [name, s.lang, !!s.info]);
  return <>
    {s.busy && <div class="progress" role="progressbar" aria-label={t('working')} />}
    {s.info && name ? <Shell><View key={s.opened} /></Shell> : <Start />}
    {over && <div class="over" aria-hidden="true"><b>{t('dropNow')}</b></div>}
    {s.dialog && <s.dialog key={'d'} />}
    <div class="toasts" aria-live="polite">{s.toast && s.toast.text && <div class={'toast' + (s.toast.error ? ' bad' : '')} key={s.toast.id} role={s.toast.error ? 'alert' : undefined}><span dir="auto">{s.toast.text}</span>{s.toast.undo && s.step && s.step.undo && <button type="button" class="text" onClick={() => undo()}>{t('undo')}</button>}<button type="button" class="text" aria-label={t('close')} onClick={() => set({ toast: null })}>×</button></div>}</div>
  </>;
}
