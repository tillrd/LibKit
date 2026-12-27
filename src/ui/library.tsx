// Notes, highlights, bookmarks and form answers: one list with search, filters, selection and an editor.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { languages } from '../core/languages';
import { link, place } from '../core/place';
import type { Filter } from '../core/query';
import { act, books, call, date, go, keep, leaveItem, local, num, S, setFlush, t, toast, useCall, pref } from './state';
import { ask, Back, Btn, close, colorName, confirm, Dialog, Dot, Empty, Icon, List, none, open, pickedCount, Select, Swatches, Text, toSel, useDebounced, type Picked } from './bits';
import { calm, leave, phone, play, side } from './motion';
import { ExportDialog, ShareDialog } from './tools';

/** A chosen day such as 2024-03-09, noon keeps it the same in every time zone. */
const day = (v: string) => date(v + 'T12:00:00');
export type LibKind = 'notes' | 'marks' | 'bookmarks' | 'fields';
export const langName = (id: number | null) => { const l = id == null ? null : languages()[id]; return l ? l.name : id == null ? '' : '#' + id; };
/** Grows when another screen sets a filter, so that an open list starts again with it. */
export let shown = 0;
const showIn = (kind: LibKind, f: Filter) => { keep['filter ' + kind] = f; shown++; go(kind); };
export function showNotes(f: Filter) { showIn('notes', f); }
export function showFields(f: Filter) { showIn('fields', f); }
export function showMarks(f: Filter) { showIn('marks', f); }
export const whole = (f: Filter): Filter => {
  // The search text also matches Bible book names in the interface language.
  const q = (f.q || '').trim().toLowerCase();
  if (!q) return f;
  const b = books.map((n, i) => (n.toLowerCase().indexOf(q) >= 0 ? i + 1 : 0)).filter(Boolean);
  return b.length ? { ...f, books: b } : f;
};
const HEIGHT: { [k in LibKind]: number } = { notes: 92, marks: 60, bookmarks: 72, fields: 72 }, DENSE: typeof HEIGHT = { notes: 60, marks: 52, bookmarks: 52, fields: 52 };

export function Library({ kind, id }: { kind: LibKind; id?: number }) {
  const [f, setF0] = useState<Filter>(keep['filter ' + kind] || {}), [q, setQ] = useState(f.q || ''), dq = useDebounced(q, 160);
  const [dense] = useState(() => pref().dense), [total, setTotal] = useState(0), [picked, setPicked] = useState<Picked>(none), [picking, setPicking] = useState(false), [sheet, setSheet] = useState(false);
  const setF = (n: Filter) => { keep['filter ' + kind] = n; setF0(n); setPicked(none); };
  useEffect(() => { if ((f.q || '') !== dq) setF({ ...f, q: dq || undefined }); }, [dq]);
  const [tags] = useCall<any>(kind === 'notes' ? 'page' : null, { kind: 'tags', filter: {}, offset: 0, limit: 5000 });
  const tagNames: { [id: string]: string } = {};
  ((tags && tags.rows) || []).forEach((x: any) => { tagNames[x.id] = x.type === 0 ? t('favorites') : x.name; });
  const noteTags = ((tags && tags.rows) || []).filter((x: any) => x.type === 1);
  const count = pickedCount(picked, total), args = { kind, filter: whole(f) }, sel = () => toSel(picked, whole(f));
  const active = Object.keys(f).filter((k) => k !== 'q' && k !== 'sort' && (f as any)[k] != null).length;
  const label: { [k: string]: (v: any) => string } = { tag: (v) => tagNames[v] || '', color: colorName, pub: String, lang: langName, book: (v) => books[v - 1], year: String, only: (v) => t('only_' + v), since: (v) => t('since') + ' ' + day(v), until: (v) => t('until') + ' ' + day(v) };
  const chosen = Object.keys(label).filter((k) => (f as any)[k] != null).map((k) => [k, label[k]((f as any)[k])]).filter((x) => x[1]);
  const isOn = (i: number) => (picked.all ? !picked.ids[i] : !!picked.ids[i]);
  const toggle = (i: number) => { const ids = { ...picked.ids }; if (ids[i]) delete ids[i]; else ids[i] = true; setPicked({ all: picked.all, ids }); setPicking(true); };
  const stop = () => { setPicked(none); setPicking(false); };
  const create = async () => { const n = await act('noteCreate', { title: '', content: '', tags: f.tag && tagNames[f.tag] ? [f.tag] : [] }); if (n) go('notes', n); };

  const row = (r: any) => {
    const where = place(r, books), on = isOn(r.id);
    return <div class={'item' + (id === r.id ? ' active' : '') + (on ? ' on' : '')}>
      <label class="tick"><input type="checkbox" checked={on} onChange={() => toggle(r.id)} aria-label={t('selectItem')} /></label>
      <button type="button" class="hit" aria-current={id === r.id ? 'true' : undefined} onClick={() => (picking ? toggle(r.id) : go(kind, r.id))}>
        {kind === 'notes' && <>
          <span class="line1"><Dot c={r.color} /><b dir="auto">{(r.title || '').trim() || (r.content || '').trim().slice(0, 80) || t('emptyNote')}</b><time>{date(f.when || f.sort === 'created' ? r.created : r.modified)}</time></span>
          {!dense && <span class="line2" dir="auto">{(r.title || '').trim() ? (r.content || '').replace(/\s+/g, ' ') : ''}</span>}
          <span class="line3">{where && <span class="where" dir="auto">{where}</span>}{String(r.tags || '').split(',').filter(Boolean).slice(0, 4).map((x) => <span class="chip" key={x} dir="auto">{tagNames[x] || ''}</span>)}</span></>}
        {kind === 'marks' && <><span class="line1"><Dot c={r.color} /><b dir="auto">{where}</b>{r.note && <Icon n="note" />}</span><span class="line2">{langName(r.lang)}</span></>}
        {kind === 'bookmarks' && <><span class="line1"><b dir="auto">{r.title || where}</b><span class="badge">{num(r.slot + 1)}</span></span><span class="line2" dir="auto">{where}</span></>}
        {kind === 'fields' && <><span class="line1"><b dir="auto">{r.value === '1' ? t('checked') : r.value === '0' ? t('unchecked') : r.value.replace(/\s+/g, ' ') || '—'}</b></span><span class="line2" dir="auto">{where}</span></>}
      </button></div>;
  };
  const smart = kind === 'notes' ? local.get<{ name: string; f: Filter }[]>('smart', []) : [];
  const [, redraw] = useState(0);
  const saveSmart = () => ask(t('saveFilter'), t('name'), f.q || (f.tag && tagNames[f.tag]) || '', t('save'), (name) => { local.set('smart', smart.concat([{ name, f }])); redraw((n) => n + 1); });
  const dropSmart = (i: number) => { local.set('smart', smart.filter((_, x) => x !== i)); redraw((n) => n + 1); };

  // On a phone an opened item slides over the list, and "back" slides it away again.
  const box = useRef<HTMLDivElement>(null), before = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const was = before.current, left = box.current!.querySelector('.left'); before.current = id;
    if (!S.moved || !phone() || !was === !id) return;
    if (id) { play(box.current!.querySelector('.right'), [{ transform: side(100) }, { transform: 'none' }], 340); play(left, [{ visibility: 'visible', transform: 'none' }, { visibility: 'visible', transform: side(-25) }], 340); } else play(left, [{ transform: side(-25) }, { transform: 'none' }], 320);
  }, [id]);

  return <div ref={box} class={'split' + (id ? ' detail' : '')}>
    <section class="left" aria-label={t(kind)}>
      <div class="list-head"><Back list /><h1>{t(kind)}</h1></div>
      <div class="bar">
        <label class="search"><Icon n="search" /><span class="sr">{t('search')}</span><input id="search" type="search" dir="auto" autocomplete="off" spellcheck={false} name="q" placeholder={t('search') + '…'} value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <Btn icon="filter" label={active ? t('filters') + ': ' + active : t('filters')} class={active ? 'set' : ''} aria-expanded={sheet} onClick={() => setSheet(!sheet)} />
        {kind === 'notes' && <Btn icon="plus" label={t('newNote')} onClick={create} />}
      </div>
      <Timeline kind={kind} f={f} setF={setF} />
      {sheet && <Filters kind={kind} f={f} setF={setF} tags={(tags && tags.rows) || []} onSave={kind === 'notes' && (active || f.q) ? saveSmart : undefined} />}
      {chosen.length > 0 && <div class="chips inset" role="group" aria-label={t('filters')}>{chosen.map(([k, name]) => <button type="button" class="chip big on" key={k} aria-label={t('remove') + ': ' + name} onClick={() => { const n: any = { ...f }; delete n[k]; setF(n); }}><span dir="auto">{name}</span><Icon n="x" /></button>)}</div>}
      {smart.length > 0 && <div class="chips inset">{smart.map((x, i) => { const on = JSON.stringify(x.f) === JSON.stringify(f); return <span class={'chip big' + (on ? ' on' : '')} key={i}><button type="button" aria-pressed={on} onClick={() => { const n = on ? {} : x.f; setQ(n.q || ''); setF(n); }}>{x.name}</button>{on && <button type="button" aria-label={t('delete') + ': ' + x.name} onClick={() => dropSmart(i)}>×</button>}</span>; })}</div>}
      <div class="count">
        <label class="tick show"><input type="checkbox" checked={count > 0 && count === total} ref={(e) => { if (e) e.indeterminate = count > 0 && count < total; }} onChange={() => { if (count === total) stop(); else { setPicked({ all: true, ids: {} }); setPicking(true); } }} aria-label={t('selectAll')} disabled={!total} /></label>
        <span role="status">{count ? t('selected', { n: count }) : t('found', { n: total })}</span>
        {picking && <button type="button" class="text" onClick={stop}>{t('done')}</button>}
      </div>
      <List op="page" args={args} height={(dense ? DENSE : HEIGHT)[kind]} label={t(kind)} row={row} onTotal={setTotal} empty={<Empty text={active || f.q ? t('nothingFound') : t('none_' + kind)}>{(active > 0 || !!f.q) && <Btn onClick={() => { setQ(''); setF({}); }}>{t('clearFilters')}</Btn>}</Empty>} />
      {count > 0 && <Bulk kind={kind} count={count} sel={sel} tags={noteTags} tag={f.tag} done={stop} />}
    </section>
    <section class="right" aria-label={t('details')}>{id ? <Detail kind={kind} id={id} tags={noteTags} tagNames={tagNames} key={kind + id} /> : <div class="hint"><Icon n={{ notes: 'note', marks: 'mark', bookmarks: 'bookmark', fields: 'field' }[kind]} /><p>{t('pickItem')}</p></div>}</section>
  </div>;
}

/** One line that unfolds into years, then the months of one year, as columns to press. It follows the search and the other filters. */
function Timeline({ kind, f, setF }: { kind: LibKind; f: Filter; setF: (f: Filter) => void }) {
  const rest = { ...whole(f) }; delete rest.when; delete rest.sort;
  const [rows] = useCall<{ v: string; n: number }[]>('periods', { kind, filter: rest }), box = useRef<HTMLDivElement>(null), [shut, setShut] = useState(!keep.timeline);
  const by: { [v: string]: number } = {}, years: string[] = [];
  (rows || []).forEach((r) => { const y = r.v.slice(0, 4); if (!by[y]) { by[y] = 0; years.push(y); } by[y] += r.n; by[r.v] = r.n; });
  // Empty years are shown too, unless a wrong clock has put them very far apart.
  const first = +years[0], last = +years[years.length - 1];
  if (last - first < 40) for (let y = first, i = 0; y <= last; y++, i++) if (years[i] !== String(y)) years.splice(i, 0, String(y));
  const year = f.when ? f.when.slice(0, 4) : years.length === 1 ? years[0] : '', cells = year ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => year + '-' + ('0' + m).slice(-2)) : years;
  useLayoutEffect(() => { const e = box.current; if (e) e.scrollTop = year ? 0 : e.scrollHeight; }, [year, years.length, shut]);
  if (!rows || (!rows.length && !f.when)) return null;
  const name = (v: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(S.lang, o).format(new Date(+v.slice(0, 4), +(v.slice(5) || 1) - 1, 1));
  const full = (v: string) => name(v, v.length > 4 ? { year: 'numeric', month: 'long' } : { year: 'numeric' });
  const top = Math.max(1, ...cells.map((v) => by[v] || 0)), by0 = t(kind === 'notes' ? 'byCreated' : 'byIssue');
  const pick = (v?: string) => { const n = { ...f }; if (v) n.when = v; else delete n.when; setF(n); };
  return <div class={'when' + (f.when ? ' set' : '')} role="group" aria-label={by0}>
    <div class="when-head"><button type="button" class="when-fold" aria-expanded={!shut} onClick={() => { keep.timeline = shut; setShut(!shut); }}><span>{by0}{year && <> · <b>{full(f.when || year)}</b></>}</span><Icon n="fold" /></button>{f.when && <button type="button" class="text" onClick={() => pick()}>{t('allTime')}</button>}</div>
    {!shut && <div class="when-cells" ref={box}>{cells.map((v) => { const n = by[v] || 0, on = f.when === v; return <button type="button" key={v} class={on ? 'on' : ''} disabled={!n && !on} aria-pressed={on} title={`${full(v)}: ${num(n)}`} onClick={() => pick(on ? year : v)}><i style={{ height: n ? Math.max(2, Math.round((n / top) * 14)) + 'px' : '0' }} /><span>{name(v, year ? { month: 'short' } : { year: 'numeric' })}</span><small class="sr">{year ? ' ' + full(year) : ''}: {num(n)}</small></button>; })}</div>}
  </div>;
}

function Filters({ kind, f, setF, tags, onSave }: { kind: LibKind; f: Filter; setF: (f: Filter) => void; tags: any[]; onSave?: () => void }) {
  const [x] = useCall<any>('facets', { kind });
  if (!x) return null;
  const put = (k: keyof Filter, num = true) => (v: string) => { const n: any = { ...f }; if (v === '') delete n[k]; else n[k] = num ? Number(v) : v; setF(n); };
  const any: [string, string] = ['', t('any')], opt = (l: any[], name: (v: any) => string): [string | number, string][] => [any as [string, string]].concat(l.map((r) => [r.v, `${name(r.v)} (${num(r.n)})`] as any));
  const v = (k: keyof Filter) => (f[k] == null ? '' : (f[k] as any));
  return <div class="filters">
    {kind === 'notes' && <Select label={t('tag')} value={v('tag')} onChange={put('tag')} options={([any] as any).concat(tags.filter((r) => r.type < 2).map((r) => [r.id, `${r.type ? r.name : t('favorites')} (${num(r.count)})`]))} />}
    {(kind === 'notes' || kind === 'marks') && <Select label={t('color')} value={v('color')} onChange={put('color')} options={opt(x.colors, colorName)} />}
    <Select label={t('publication')} value={v('pub')} onChange={put('pub', false)} options={opt(x.pubs, String)} />
    <Select label={t('language')} value={v('lang')} onChange={put('lang')} options={opt(x.langs, langName)} />
    {x.books.length > 0 && <Select label={t('book')} value={v('book')} onChange={put('book')} options={opt(x.books, (b) => books[b - 1])} />}
    {kind !== 'bookmarks' && <Select label={t('show')} value={v('only')} onChange={put('only', false)} options={([['', t('everything')]] as any).concat((kind === 'notes' ? ['untagged', 'untitled', 'empty', 'attached', 'free'] : kind === 'marks' ? ['withNote'] : ['empty']).map((o) => [o, t('only_' + o)]))} />}
    {kind === 'notes' && <Select label={t('sort')} value={f.sort || (f.when ? 'created' : 'new')} onChange={put('sort', false)} options={['new', 'old', 'created', 'place', 'title'].map((o) => [o, t('sort_' + o)]) as any} />}
    {kind === 'notes' && (['since', 'until'] as const).map((k) => <Text key={k} type="date" name={k} label={t(k)} value={v(k)} min="1990-01-01" max="2100-12-31" onInput={(d) => { if (!d || /^(19|20)\d\d-\d\d-\d\d$/.test(d)) put(k, false)(d); }} />)}
    <div class="row-end">{onSave && <Btn onClick={onSave}>{t('saveFilter')}</Btn>}<Btn onClick={() => setF({ q: f.q })}>{t('clearFilters')}</Btn></div>
  </div>;
}

function Bulk({ kind, count, sel, tags, tag, done }: { kind: LibKind; count: number; sel: () => any; tags: any[]; tag?: number; done: () => void }) {
  const run = async (op: string, extra: any, text: string) => { const r = await act(op, { ...sel(), ...extra }, text); if (r !== undefined) done(); };
  const color = () => open(() => <Dialog title={t('changeColor')}><p>{t(kind === 'notes' ? 'colorNotesHint' : 'chosen', { n: count })}</p><Swatches onPick={(c) => { close(); run(kind === 'notes' ? 'notesColor' : 'marksColor', { color: c }, t('changed')); }} /></Dialog>);
  const del = { notes: 'notesDelete', marks: 'marksDelete', bookmarks: 'bookmarksDelete', fields: 'fieldsDelete' }[kind];
  // Notes have more actions than fit in one row, the less common ones wait behind "More".
  const more: [string, string, () => void][] = [['edit', 'replace', () => open(() => <ReplaceDialog sel={sel()} done={done} />)]];
  if (count > 1) more.push(['merge', 'mergeNotes', () => confirm(t('mergeNotes'), t('mergeNotesHint', { n: count }), t('mergeNotes'), async () => { const r = await act('notesMerge', sel(), t('changed')); if (r) { done(); go('notes', r); } })]);
  const save = () => open(() => <ExportDialog kind={kind} sel={sel()} />);
  more.push(['out', 'saveAs', save], ['send', 'shareNotes', () => open(() => <ShareDialog sel={sel()} tag={tag} />)]);
  const showMore = () => open(() => <Dialog title={t('selected', { n: count })}><ul class="rows links">{more.map(([icon, name, run]) => <li key={name}><button type="button" class="hit" onClick={() => { close(); run(); }}><Icon n={icon} /><span><b>{t(name)}</b></span></button></li>)}</ul></Dialog>);
  return <div class="bulk" role="toolbar" aria-label={t('selected', { n: count })}>
    {kind === 'notes' && <Btn icon="tag" onClick={() => open(() => <TagDialog tags={tags} count={count} run={(a) => run('notesTag', a, t('changed'))} />)}>{t('tags')}</Btn>}
    {(kind === 'notes' || kind === 'marks') && <Btn icon="mark" onClick={color}>{t('color')}</Btn>}
    {kind !== 'notes' && <Btn icon="out" onClick={save}>{t('saveAs')}</Btn>}
    <Btn icon="trash" kind="danger" onClick={() => run(del, {}, t('deleted', { n: count }))}>{t('delete')}</Btn>
    {kind === 'notes' && <Btn icon="more" aria-haspopup="dialog" onClick={showMore}>{t('more')}</Btn>}
  </div>;
}

function TagDialog({ tags, count, run }: { tags: any[]; count: number; run: (a: any) => void }) {
  const [v, setV] = useState<{ [id: number]: 'add' | 'remove' }>({}), [name, setName] = useState('');
  const list = (w: string) => Object.keys(v).filter((k) => v[+k] === w).map(Number);
  return <Dialog title={t('tags')} actions={<><Btn onClick={close}>{t('cancel')}</Btn><Btn kind="main" disabled={!name.trim() && !Object.keys(v).length} onClick={() => { close(); run({ add: list('add'), remove: list('remove'), create: name }); }}>{t('apply')}</Btn></>}>
    <p>{t('chosen', { n: count })}</p><Text label={t('newTag')} value={name} onInput={setName} name="tag" />
    <div class="taglist">{tags.map((x) => <div key={x.id}><span dir="auto">{x.name}</span><div class="seg" role="group" aria-label={x.name}>{(['add', 'remove'] as const).map((w) => <button type="button" key={w} aria-pressed={v[x.id] === w} onClick={() => { const n = { ...v }; if (n[x.id] === w) delete n[x.id]; else n[x.id] = w; setV(n); }}>{t(w)}</button>)}</div></div>)}</div>
  </Dialog>;
}

export function ReplaceDialog({ sel, done }: { sel?: any; done?: () => void }) {
  const [a, setA] = useState({ find: '', with: '', matchCase: false, regex: false, title: true }), d = useDebounced(a, 250), [p, setP] = useState<any>(null), [bad, setBad] = useState(false);
  const args = { ...(sel || { filter: {} }), ...d };
  useEffect(() => { let on = true; if (!d.find) { setP(null); setBad(false); return; } call('replacePreview', args).then((r) => { if (on) { setP(r); setBad(false); } }, () => { if (on) { setP(null); setBad(true); } }); return () => { on = false; }; }, [d]);
  const up = (k: string) => (v: any) => setA({ ...a, [k]: v });
  return <Dialog wide title={t('replace')} actions={<><Btn onClick={close}>{t('cancel')}</Btn><Btn kind="main" disabled={!p || !p.hits || a !== d} onClick={async () => { close(); const r = await act('replace', args, t('changed')); if (r !== undefined && done) done(); }}>{t('replaceAll')}</Btn></>}>
    <Text label={t('findText')} value={a.find} onInput={up('find')} data-focus name="find" /><Text label={t('replaceWith')} value={a.with} onInput={up('with')} name="with" />
    <div class="checks">{(['matchCase', 'title', 'regex'] as const).map((k) => <label class="check" key={k}><input type="checkbox" checked={a[k]} onChange={(e) => up(k)(e.currentTarget.checked)} /><span>{t('rep_' + k)}</span></label>)}</div>
    <p role="status">{bad ? t('err_badPattern') : p ? t('replaceFound', { hits: p.hits, notes: p.notes }) : ''}</p>
    {p && p.sample.map((x: any) => <div class="diff" key={x.id}><del dir="auto">{x.before}</del><ins dir="auto">{x.after}</ins></div>)}
  </Dialog>;
}

export function PlaceLine({ r }: { r: any }) {
  const text = place(r, books), url = link(r);
  if (!text) return null;
  return <p class="place"><span dir="auto">{text}</span>{r.lang != null && <small>{langName(r.lang)}</small>}{url && <a href={url} target="_blank" rel="noopener noreferrer"><Icon n="link" />{t('openSite')}</a>}</p>;
}

function Detail({ kind, id, tags, tagNames }: { kind: LibKind; id: number; tags: any[]; tagNames: { [id: string]: string } }) {
  const [r] = useCall<any>(kind === 'notes' ? 'note' : 'rows', kind === 'notes' ? { id } : { kind, ids: [id] });
  useLayoutEffect(() => () => {
    const el = document.querySelector('.split > .right'), main = document.getElementById('main');
    if (!el || !main || !S.moved || S.route[0] !== kind || S.route[1] || !phone() || calm()) return;
    const old = el.cloneNode(true) as HTMLElement, a = el.querySelector('.scroll'), top = a ? a.scrollTop : 0; old.className = 'right gone';
    Array.prototype.forEach.call(old.querySelectorAll('[id]'), (x: Element) => x.removeAttribute('id'));
    leave(old, main, [[old, [{ transform: 'none' }, { transform: side(100) }]]], 320);
    const b = old.querySelector('.scroll'); if (b) b.scrollTop = top;
  }, []);
  const back = <><h1 class="sr only-narrow">{t(kind)}</h1><Back /></>;
  if (r === undefined) return <div class="detail-head">{back}</div>;
  const v = kind === 'notes' ? r : r[0];
  if (!v) return <><div class="detail-head">{back}</div><Empty text={t('gone')} /></>;
  const del = { notes: 'notesDelete', marks: 'marksDelete', bookmarks: 'bookmarksDelete', fields: 'fieldsDelete' }[kind];
  const head = <div class="detail-head">{back}<span class="grow" />{kind === 'notes' && <Btn icon="twin" label={t('copyText')} kind="ghost" onClick={() => copy([v.title, v.content].filter(Boolean).join('\n\n'))} />}<Btn icon="trash" label={t('delete')} kind="ghost" onClick={async () => { setFlush(null); if ((await act(del, { ids: [id] }, t('deleted', { n: 1 }))) !== undefined) leaveItem(); }} /></div>;
  if (kind === 'notes') return <>{head}<NoteEditor v={v} tags={tags} tagNames={tagNames} /></>;
  return <>{head}<div class="scroll"><div class="edit">
    {kind === 'marks' && <><h2>{t('mark')}</h2><PlaceLine r={v} /><Swatches value={v.color} onPick={(c) => act('marksColor', { ids: [id], color: c })} /><p class="muted">{t('markHint')}</p>{v.note && <Btn icon="note" onClick={() => go('notes', v.note)}>{t('openNote')}</Btn>}</>}
    {kind === 'bookmarks' && <BookmarkEditor v={v} />}
    {kind === 'fields' && <FieldEditor v={v} />}
  </div></div></>;
}

export async function copy(s: string) {
  try { await navigator.clipboard.writeText(s); } catch {
    const a = document.createElement('textarea'); a.value = s; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); document.execCommand('copy'); document.body.removeChild(a);
  }
  toast(t('copied'));
}

/** Keeps typed text locally and saves it after a pause, on leaving and before any other action. */
function useEditor<T extends object>(start: T, save: (v: T) => Promise<any>): [T, (p: Partial<T>) => void, boolean] {
  const [v, setV] = useState(start), cur = useRef(start), saved = useRef(JSON.stringify(start)), timer = useRef<any>(0);
  const flush = async () => { clearTimeout(timer.current); const j = JSON.stringify(cur.current); if (j === saved.current) return; saved.current = j; await save(cur.current); };
  const incoming = JSON.stringify(start);
  useEffect(() => { if (JSON.stringify(cur.current) === saved.current && incoming !== saved.current) { cur.current = start; saved.current = incoming; setV(start); } }, [incoming]);
  useEffect(() => { setFlush(flush); const hide = () => { if (document.hidden) flush(); }; document.addEventListener('visibilitychange', hide); return () => { document.removeEventListener('visibilitychange', hide); setFlush(null); flush(); }; }, []);
  return [v, (p) => { cur.current = { ...cur.current, ...p }; setV(cur.current); clearTimeout(timer.current); timer.current = setTimeout(flush, 1200); }, JSON.stringify(v) !== saved.current];
}
const quiet = (op: string, a: any) => call(op, a, true).catch((e) => { toast(t('err_unexpected') + ' ' + (e.info || ''), { error: true }); });

function NoteEditor({ v, tags, tagNames }: { v: any; tags: any[]; tagNames: { [id: string]: string } }) {
  const [e, put] = useEditor({ title: v.title || '', content: v.content || '' }, (x) => quiet('noteSave', { id: v.id, ...x }));
  const [name, setName] = useState(''), mine = String(v.tags || '').split(',').filter(Boolean), area = useRef<HTMLTextAreaElement>(null);
  const add = () => { const n = name.trim(); if (n) { setName(''); act('notesTag', { ids: [v.id], create: n }); } };
  useEffect(() => { const a = area.current!; a.style.height = 'auto'; a.style.height = a.scrollHeight + 4 + 'px'; }, [e.content]);
  return <div class="scroll"><div class="edit">
    <PlaceLine r={v} />
    <input type="text" class="title" dir="auto" name="title" autocomplete="off" aria-label={t('noteTitle')} placeholder={t('noteTitle')} value={e.title} onInput={(x) => put({ title: x.currentTarget.value })} />
    <textarea ref={area} class="content" dir="auto" name="content" aria-label={t('noteText')} placeholder={t('noteText')} value={e.content} onInput={(x) => put({ content: x.currentTarget.value })} />
    <div class="chips">{mine.map((x) => <span class="chip big" key={x} dir="auto">{tagNames[x]}{<button type="button" aria-label={t('remove') + ': ' + tagNames[x]} onClick={() => act('notesTag', { ids: [v.id], remove: [+x] })}>×</button>}</span>)}
      <form class="addtag" onSubmit={(x) => { x.preventDefault(); add(); }}><input type="text" list="tags" dir="auto" autocomplete="off" name="tag" aria-label={t('addTag')} placeholder={t('addTag') + '…'} value={name} onInput={(x) => setName(x.currentTarget.value)} onBlur={add} /><datalist id="tags">{tags.filter((x) => mine.indexOf(String(x.id)) < 0).map((x) => <option key={x.id} value={x.name} />)}</datalist></form></div>
    {v.mark != null && <Swatches value={v.color} onPick={(c) => act('notesColor', { ids: [v.id], color: c })} />}
    <p class="muted">{t('created')}: {date(v.created, true)}<br />{t('modified')}: {date(v.modified, true)}</p>
    {v.versions.length > 0 && <section class="versions"><h3>{t('otherVersions')}</h3>{v.versions.map((x: any, i: number) => <details key={i}><summary>{date(x.modified, true)} · {x.from}</summary><p dir="auto"><b>{x.title}</b><br />{x.content}</p><Btn onClick={() => act('noteSave', { id: v.id, title: x.title, content: x.content }, t('changed'))}>{t('useVersion')}</Btn></details>)}</section>}
  </div></div>;
}
function BookmarkEditor({ v }: { v: any }) {
  const [e, put] = useEditor({ title: v.title || '', snippet: v.snippet || '' }, (x) => quiet('bookmarkSave', { id: v.id, ...x }));
  return <><h2>{t('bookmark')}</h2><PlaceLine r={v} /><Text label={t('name')} value={e.title} onInput={(x) => put({ title: x })} name="title" /><Text area label={t('noteText')} value={e.snippet} onInput={(x) => put({ snippet: x })} name="snippet" />
    <Select label={t('slot')} value={v.slot} options={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => [i, num(i + 1)])} onChange={(x) => act('bookmarkSave', { id: v.id, title: e.title, snippet: e.snippet, slot: +x }, t('changed'))} /><p class="muted">{t('slotHint')}</p></>;
}
function FieldEditor({ v }: { v: any }) {
  const box = v.value === '0' || v.value === '1', [e, put] = useEditor({ value: v.value }, (x) => quiet('fieldSave', { id: v.id, ...x }));
  return <><h2>{t('field')}</h2><PlaceLine r={v} />{box ? <label class="check"><input type="checkbox" checked={e.value === '1'} onChange={(x) => put({ value: x.currentTarget.checked ? '1' : '0' })} /><span>{t('checked')}</span></label> : <Text area label={t('answer')} value={e.value} onInput={(x) => put({ value: x })} name="answer" rows={8} />}</>;
}
