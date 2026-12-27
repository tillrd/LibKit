// Everything that works on the whole backup: overview, merge, repair, changes, import, export and expert tools.
import { Count } from './motion';
import { useEffect, useRef, useState } from 'preact/hooks';
import { languages } from '../core/languages';
import { place } from '../core/place';
import { act, books, call, date, download, errorText, flush, go, isRtl, keep, local, num, S, set, size, t, toast, useCall, useStore, begin, pref, saveDraft, stopDraft } from './state';
import { ask, Back, Btn, Check, close, COLORS, colorName, confirm, Dialog, Dot, Empty, Icon, List, none, open, Page, Pick, pickedCount, Radio, Select, Text, useDebounced, Warn, type Picked } from './bits';
import { copy, langName, PlaceLine, showFields, showMarks, showNotes } from './library';
import type { Step } from '../core/studio';

const today = () => { const d = new Date(), p = (n: number) => ('0' + n).slice(-2); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const FORMATS = ['csv', 'json', 'md', 'obsidian', 'docx', 'txt', 'print'] as const;

// Readable export
export function ExportDialog({ kind, sel }: { kind?: string; sel?: any }) {
  const [k, setK] = useState(kind || 'notes'), [f, setF] = useState<string>('docx'), [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await flush();
      const title = t('app') + ' — ' + t(k), r = await call('export', { kind: k, format: f === 'print' ? 'html' : f, ...(sel || { filter: {} }), books, names: [0, 1, 2, 3, 4, 5, 6].map(colorName), title, rtl: isRtl(S.lang) });
      if (f === 'print') { const p = document.getElementById('print')!; p.innerHTML = await new Response(r.blob).text(); const h = document.createElement('h1'); h.textContent = title; p.insertBefore(h, p.firstChild); close(); setTimeout(() => window.print(), 50); return; }
      await give(r.blob, `${k}-${today()}.${r.ext}`); close();
    } catch (e) { toast(errorText(e), { error: true }); }
    setBusy(false);
  };
  return <Dialog title={t('saveAs')} actions={<><Btn onClick={close}>{t('cancel')}</Btn><Btn kind="main" disabled={busy} onClick={run}>{t(f === 'print' ? 'print' : 'saveFile')}</Btn></>}>
    {!kind && <Select label={t('whatToSave')} value={k} onChange={setK} options={['notes', 'marks', 'bookmarks', 'fields'].map((x) => [x, t(x)])} />}
    <Radio name="format" label={t('format')} value={f} onChange={setF} options={FORMATS.map((x) => [x, t('fmt_' + x), t('fmt_' + x + '_hint')])} />
  </Dialog>;
}

/** Offers the share sheet on phones, where downloads are hard to find, and a download elsewhere. */
async function give(blob: Blob, name: string) { download(blob, name); toast(t('savedFile', { name })); }
const canShare = (f: File) => { try { return !!(navigator as any).canShare && (navigator as any).canShare({ files: [f] }) && matchMedia('(pointer: coarse)').matches; } catch { return false; } };

/** With then the button after saving goes on to what the person was about to do. */
export function SaveDialog({ then }: { then?: () => void }) {
  const s = useStore(), [r, setR] = useState<any>(null), [bad, setBad] = useState<any>(null), [saved, setSaved] = useState(false);
  useEffect(() => { let on = true; flush().then(() => call('save')).then((x) => on && setR(x), (e) => on && setBad(e)); return () => { on = false; }; }, []);
  const n = s.step ? s.step.steps : 0, file = r && new File([r.blob], r.name, { type: 'application/octet-stream' });
  const done = () => { setSaved(true); call('kept', undefined, true).catch(() => {}); };
  const share = async () => { try { await (navigator as any).share({ files: [file] }); done(); } catch { /* closed by the person */ } };
  const save = () => { download(r.blob, r.name); done(); };
  return <Dialog title={t('saveBackup')} actions={saved ? <Btn kind="main" onClick={() => { close(); if (then) then(); }}>{t('done')}</Btn> : <>{n > 0 && <Btn onClick={() => { close(); go('changes'); }}>{t('reviewChanges')}</Btn>}<span class="grow" />{r && canShare(file!) && <Btn icon="out" onClick={share}>{t('share')}</Btn>}<Btn kind="main" data-focus disabled={!r} onClick={save}>{r || bad ? t('saveFile') : t('checking') + '…'}</Btn></>}>
    {bad ? <><p class="error" role="alert">{errorText(bad)}</p>{bad.code === 'brokenLinks' && <Btn onClick={() => { close(); go('repair'); }}>{t('repair')}</Btn>}</> : <>
      <Warn>{s.info && s.info.part ? t('partWarn') : t('restoreWarn') + ' ' + t('restoreLost')}</Warn>
      <p>{n ? t('changesCount', { n }) : t('noChanges')}</p>
      {r && <p class="fileline"><Icon n="file" /><span>{r.name}</span><small>{size(r.blob.size)}</small></p>}
      {r && <p class="ok"><Icon n="check" />{t('fileChecked')}</p>}
      <h3>{t('restoreTitle')}</h3><ol class="steps"><li>{t('restore1')}</li><li>{t('restore2')}</li><li>{t('restore3')}</li></ol></>}
  </Dialog>;
}

/** A file with the chosen notes for another person. tag is the one the list was filtered by: only its name goes along unless more are chosen. */
export function ShareDialog({ sel, tag }: { sel: any; tag?: number }) {
  const [x, setX] = useState<any>(null), [on, setOn] = useState<{ [id: number]: boolean }>(tag ? { [tag]: true } : {}), [pass, setPass] = useState(''), [busy, setBusy] = useState(false), [r, setR] = useState<any>(null);
  useEffect(() => { let live = true; flush().then(() => call('shareInfo', sel)).then((i) => live && setX(i), (e) => { close(); toast(errorText(e), { error: true }); }); return () => { live = false; }; }, []);
  const make = async () => {
    setBusy(true);
    try { setR(await call('share', { ...sel, tags: x.tags.filter((i: any) => on[i.id]).map((i: any) => i.id), name: t('shareFile'), password: pass || undefined })); } catch (e) { toast(errorText(e), { error: true }); }
    setBusy(false);
  };
  if (r) {
    const file = new File([r.blob], r.name, { type: 'application/octet-stream' }), text = t('shareMessage', { site: location.host });
    const send = async () => { try { await (navigator as any).share({ files: [file], text }); close(); } catch { /* closed by the person */ } };
    return <Dialog key="ready" title={t('shareNotes')} actions={<><Btn icon="twin" onClick={() => copy(text)}>{t('copyMessage')}</Btn><span class="grow" />{canShare(file) && <Btn icon="out" onClick={send}>{t('share')}</Btn>}<Btn kind="main" data-focus onClick={() => { give(r.blob, r.name); }}>{t('saveFile')}</Btn></>}>
      <p class="fileline"><Icon n="file" /><span>{r.name}</span><small>{size(r.blob.size)}</small></p>
      <p class="ok"><Icon n="check" />{t('fileChecked')}</p>
      <Warn>{t('shareWarn')}</Warn><p class="quote" dir="auto" lang={S.lang}>{text}</p>
    </Dialog>;
  }
  return <Dialog title={t('shareNotes')} actions={<><Btn onClick={close}>{t('cancel')}</Btn><Btn kind="main" disabled={!x || busy || (!!pass && pass.length < 8)} onClick={make}>{busy ? t('working') + '…' : t('shareMake')}</Btn></>}>
    <p>{t('shareIntro')}</p><p role="status"><b>{x ? t('chosen', { n: x.notes }) : t('working') + '…'}</b></p>
    {x && x.tags.length > 0 && <fieldset class="field"><legend>{t('shareTags')}</legend>{x.tags.map((i: any) => <Check key={i.id} label={<span dir="auto">{i.name} ({num(i.count)})</span>} checked={!!on[i.id]} onChange={(v) => setOn({ ...on, [i.id]: v })} />)}<small>{t('shareTagsHint')}</small></fieldset>}
    <Text type="password" autocomplete="new-password" name="password" label={t('sharePassword')} value={pass} onInput={setPass} hint={t('passwordHint')} />
  </Dialog>;
}

/** Someone opened a file with shared notes first: it needs a backup of their own to go into. */
/** The file came from an old version of the app and was brought to a newer format. */
export const OldDialog = ({ skipped }: { skipped: number }) => <Dialog title={t('oldTitle')} actions={<Btn kind="main" data-focus onClick={close}>{t('close')}</Btn>}><p>{t('oldIntro')}</p>{skipped > 0 && <Warn>{t('oldSkipped', { n: skipped })}</Warn>}</Dialog>;
export const PartDialog = () => <Dialog title={t('partTitle')} actions={<><Btn onClick={close}>{t('partLook')}</Btn><Pick kind="main" icon="open" label={t('partOwn')} onFiles={(f) => { close(); addOther(f); }} /></>}><p>{t('partIntro')}</p><Warn>{t('partWarn')}</Warn></Dialog>;

// Overview
export function Overview() {
  const [x] = useCall<any>('stats'), [c] = useCall<any>('counts'), s = useStore();
  if (!x || !c) return <Page title={t('overview')}>{null}</Page>;
  const by: { [b: number]: any } = {}; x.books.forEach((b: any) => { by[b.v] = b; });
  const top = Math.max(1, ...x.books.map((b: any) => b.marks + b.notes));
  const day = (v: string, o: any) => new Intl.DateTimeFormat(S.lang, o).format(new Date(+v.slice(0, 4), +(v.slice(5, 7) || 1) - 1, +(v.slice(8) || 1)));
  const month = (v: string) => (v.length > 4 ? day(v, { month: 'short', year: 'numeric' }) : v);
  const fill = (rows: { v: string; n: number; s: number }[], series: number) => timeline(rows, series).map((c) => ({ ...c, name: month(c.v), tick: c.v.length < 5 || c.v.slice(5) === '01' ? c.v.slice(0, 4) : '' }));
  // Languages of the magazines: the two most used ones get their own shade, the others share one.
  const langs: { [l: number]: number } = {}; x.issues.forEach((r: any) => { langs[r.lang] = (langs[r.lang] || 0) + r.n; });
  const order = Object.keys(langs).map(Number).sort((a, b) => langs[b] - langs[a]), keep = order.length > 3 ? 2 : order.length;
  const issues = fill(x.issues.map((r: any) => ({ v: r.v, n: r.n, s: Math.min(order.indexOf(r.lang), keep) })), Math.min(order.length, keep + 1));
  const topIssue = issues.reduce((a: any, b: any) => (!a || sum(b.n) > sum(a.n) ? b : a), null);
  const week = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ name: day('2023-01-0' + (d + 1), { weekday: 'long' }), tick: day('2023-01-0' + (d + 1), { weekday: 'short' }), n: [x.week[d]] }));
  const hours = x.hours.map((n: number, h: number) => ({ name: h + ':00–' + (h + 1) + ':00', tick: h % 6 ? '' : h + ':00', n: [n] }));
  const facts: [string, any, (() => void)?][] = [
    [t('noteDays'), num(x.noteDays)],
    x.busiest && [t('busiestDay'), `${day(x.busiest.v, { day: 'numeric', month: 'long', year: 'numeric' })} · ${num(x.busiest.n)}`],
    topIssue && [t('topIssue'), `${topIssue.name} · ${num(sum(topIssue.n))}`],
    x.article && [t('topArticle'), `${place(x.article, books)} · ${num(x.article.n)}`],
    x.longest && [t('longestNote'), num(x.longest.n), () => go('notes', x.longest.id)],
    [t('notesNoText'), num(x.noText)], [t('words'), num(x.words)], [t('wordsAnswers'), num(x.answerWords)],
  ].filter(Boolean) as any;
  const print = () => {
    const p = document.getElementById('print')!; p.innerHTML = '<div class="report stats"></div>';
    const from = document.querySelector('.stats')!; p.firstElementChild!.innerHTML = '<h1></h1>' + from.innerHTML; p.querySelector('h1')!.textContent = t('overview') + ' — ' + t('app');
    setTimeout(() => window.print(), 50);
  };
  return <Page wide title={t('overview')}><div class="bar"><Btn icon="out" onClick={print}>{t('print')}</Btn></div><div class="stats">
    <p class="muted" dir="auto">{s.info!.name} · {[s.info!.device, date(s.info!.date), size(s.info!.size)].filter(Boolean).join(' · ')}</p>
    <div class="tiles">{['notes', 'marks', 'bookmarks', 'tags', 'fields', 'playlists', 'media'].map((k) => <a href={'#/' + k} key={k}><b><Count n={c[k]} show={num} /></b><span>{t(k)}</span></a>)}<div><b><Count n={x.verses} show={num} /></b><span>{t('versesMarked')}</span></div><div><b><Count n={x.articles} show={num} /></b><span>{t('articlesMarked')}</span></div></div>
    {issues.length > 0 && <Cols title={t('marksByIssue')} data={issues} legend={order.length > 1 ? order.slice(0, keep).map(langName).concat(order.length > keep ? ['+' + (order.length - keep)] : []) : []} />}
    {x.months.length > 0 && <Cols title={t('notesByMonth')} data={fill(x.months.map((r: any) => ({ ...r, s: 0 })), 1)} />}
    <div class="panels">
      {x.months.length > 0 && <Cols title={t('notesByWeekday')} data={week} all />}
      {x.months.length > 0 && <Cols title={t('notesByHour')} data={hours} />}
      {x.answers.length > 0 && <Cols title={t('answersByYear')} data={x.answers.map((r: any) => ({ name: r.v, tick: r.v, n: [r.n] }))} all />}
      {x.chapters.length > 0 && <Bars title={t('topChapters')} rows={x.chapters.map((r: any) => ({ name: `${books[r.book - 1]} ${r.chapter}`, n: r.n, go: () => showMarks({ book: r.book }) }))} />}
      <Bars title={t('marksByColor')} rows={x.colors.map((r: any) => ({ name: colorName(r.v), n: r.n, color: r.v, go: () => showMarks({ color: r.v }) }))} />
      <Bars title={t('topPubs')} rows={x.pubs.map((r: any) => ({ name: r.v, n: r.n, go: () => showMarks({ pub: r.v }) }))} />
      {x.top.length > 0 && <Bars title={t('topWords')} rows={x.top.map((r: any) => ({ name: r.v, n: r.n, go: async () => { const n = await call('page', { kind: 'notes', filter: { q: r.v }, limit: 1 }); (n.total ? showNotes : showFields)({ q: r.v }); } }))} />}
      <section class="panel"><h2>{t('facts')}</h2><dl class="facts">{facts.map(([k, v, f]) => <div key={k}><dt>{k}</dt><dd dir="auto">{f ? <button type="button" class="text" onClick={f}>{v}</button> : v}</dd></div>)}</dl></section>
      {x.files.length > 0 && <Bars title={t('biggestFiles')} rows={x.files.slice(0, 10).map((r: any) => ({ name: r.name, n: r.size, text: size(r.size), go: () => go('media') }))} />}
    </div>
    <h2>{t('bibleMap')} · {num(x.books.filter((b: any) => b.marks).length)} / 66</h2><p class="muted">{t('bibleMapHint')}</p>
    <div class="bible">{books.map((n, i) => { const b = by[i + 1], v = b ? b.marks + b.notes : 0, l = v ? 0.12 + 0.88 * Math.sqrt(v / top) : 0; return <button type="button" key={i} disabled={!v} class={l > 0.55 ? 'strong' : ''} style={{ '--l': String(l) } as any} title={v ? `${n} — ${t('marks')}: ${num(b.marks)}, ${t('notes')}: ${num(b.notes)}` : n} onClick={() => showMarks({ book: i + 1 })}><i /><span>{n}</span><b>{v ? num(v) : ''}</b></button>; })}</div>
    <p class="muted">{t('statsHint')}</p>
    <p class="muted">{t('database')}: {size(x.dbSize)} · {t('media')}: {size(x.mediaSize)}</p>
  </div></Page>;
}
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
/** Every month between the first and the last one, or every year when there are too many months. */
function timeline(rows: { v: string; n: number; s: number }[], series: number): { v: string; n: number[] }[] {
  if (!rows.length) return [];
  const a = rows[0].v, b = rows[rows.length - 1].v, at = (v: string) => +v.slice(0, 4) * 12 + Math.max(1, Math.min(12, +v.slice(5, 7))) - 1, years = at(b) - at(a) > 95;
  const out: { v: string; n: number[] }[] = [], from = years ? +a.slice(0, 4) : at(a), to = years ? +b.slice(0, 4) : at(b);
  for (let i = from; i <= to; i++) { const n: number[] = []; for (let s = 0; s < series; s++) n.push(0); out.push({ v: years ? String(i) : `${Math.floor(i / 12)}-${('0' + ((i % 12) + 1)).slice(-2)}`, n }); }
  for (const r of rows) out[(years ? +r.v.slice(0, 4) : at(r.v)) - from].n[r.s] += r.n;
  return out;
}
/** Columns. The line above them names the column under the finger or the mouse; screen readers get a table. */
function Cols({ title, data, legend = [], all }: { title: string; data: { name: string; tick: string; n: number[] }[]; legend?: string[]; all?: boolean }) {
  const totals = data.map((d) => sum(d.n)), top = Math.max(1, ...totals), best = totals.indexOf(top), [at, setAt] = useState(-1), i = at < 0 || at >= data.length ? best : at;
  const move = (e: any) => { const r = e.currentTarget.getBoundingClientRect(), p = (e.touches ? e.touches[0] : e).clientX, k = Math.floor(((p - r.left) / r.width) * data.length); setAt(Math.max(0, Math.min(data.length - 1, isRtl(S.lang) ? data.length - 1 - k : k))); };
  return <section class="panel cols-panel"><h2>{title}</h2>
    <p class="readout" aria-hidden="true">{data[i] && <><span>{data[i].name}</span> <b>{num(totals[i])}</b>{legend.length > 0 && data[i].n.map((n, s) => n > 0 && <span key={s} class="key"><i class={'s' + s} />{legend[s]} {num(n)}</span>)}</>}</p>
    <div class={'columns' + (data.length > 40 ? ' thin' : '')} aria-hidden="true" onMouseMove={move} onMouseLeave={() => setAt(-1)} onTouchStart={move} onTouchMove={move}>{data.map((d, k) => <div key={k} class={(k === i ? 'on' : '') + (d.tick && !all && data.length > 24 ? ' year' : '')}><div class="stack">{all && <small>{num(totals[k])}</small>}{d.n.map((n, s) => n > 0 && <i key={s} class={'s' + s} style={{ height: (n / top) * 100 + 'px' }} />)}</div><span>{d.tick}</span></div>)}</div>
    {legend.length > 0 && <p class="legend" aria-hidden="true">{legend.map((l, s) => <span key={l}><i class={'s' + s} />{l}</span>)}</p>}
    <div class="sr"><table><caption>{title}</caption><thead><tr><th scope="col">{t('name')}</th>{(legend.length ? legend : [title]).map((l) => <th scope="col" key={l}>{l}</th>)}</tr></thead><tbody>{data.map((d, k) => totals[k] > 0 && <tr key={k}><th scope="row">{d.name}</th>{d.n.map((n, s) => <td key={s}>{num(n)}</td>)}</tr>)}</tbody></table></div></section>;
}
function Bars({ title, rows }: { title: string; rows: { name: string; n: number; text?: string; color?: number; go: () => void }[] }) {
  const top = Math.max(1, ...rows.map((r) => r.n));
  return <section class="panel"><h2>{title}</h2>{rows.length === 0 && <p class="muted">—</p>}{rows.map((r) => <button type="button" class="bar1" key={r.name} onClick={r.go}><span dir="auto">{r.name}</span><i><i class={r.color == null ? '' : 'c' + r.color} style={{ width: Math.max(1, (r.n / top) * 100) + '%' }} /></i><b>{r.text || num(r.n)}</b></button>)}</section>;
}

// Differences: shared by merging, history and the review of own changes
const KINDS = ['note', 'mark', 'bookmark', 'field', 'tag', 'playlist'];
function Diff({ op, base, own, foot, names }: { /** Whose backups are compared: the open one and the other. */ names?: [string, string]; op: string; base: any; own?: boolean; foot: (sel: { filter: any; pick?: number[]; except?: number[] }, count: number, clear: () => void) => any }) {
  const [state, setState] = useState(own ? '' : 'there'), [kind, setKind] = useState(''), [q, setQ] = useState(''), dq = useDebounced(q, 200), [total, setTotal] = useState(0), [p, setP] = useState<Picked>({ all: !own, ids: {} });
  const filter: any = {}; if (state) filter.state = state; if (kind) filter.kind = kind; if (dq) filter.q = dq;
  const args = { ...base, filter }, [sum] = useCall<any>(op, { ...base, filter: {}, limit: 1 });
  useEffect(() => setP({ all: !own, ids: {} }), [state, kind, dq, JSON.stringify(base)]);
  const count = pickedCount(p, total), ids = Object.keys(p.ids).map(Number), isOn = (i: number) => (p.all ? !p.ids[i] : !!p.ids[i]);
  const flip = (i: number) => { const n = { ...p.ids }; if (n[i]) delete n[i]; else n[i] = true; setP({ all: p.all, ids: n }); };
  const word = (s: string) => t((own ? 'own_' : 'diff_') + s);
  const show = (r: any) => open(() => <Dialog wide title={t(r.kind)}>{r.loc && <PlaceLine r={r.loc} />}<div class="cols sides">{(r.state !== 'there' || own) && r.state !== 'there' && <Side title={t(own ? 'now' : 'inThis')} name={names && names[0]} r={r} text={r.here} color={r.color} />}{r.state !== 'here' && <Side title={t(own ? 'before' : 'inOther')} name={names && names[1]} r={r} text={r.there} color={r.state === 'diff' ? r.colorThere : r.color} />}</div></Dialog>);
  if (sum && !sum.all) return <Empty text={t(own ? 'noChanges' : 'sameContent')} />;
  return <>
    <div class="bar wrap"><div class="seg" role="group" aria-label={t('show')}>{(own ? ['', 'here', 'diff', 'there'] : ['there', 'diff', 'here', '']).map((s) => <button type="button" key={s} aria-pressed={state === s} onClick={() => setState(s)}>{s ? word(s) : t('everything')}{sum && <small> {num(s ? sum.states[s] : sum.all)}</small>}</button>)}</div>
      <Select hide label={t('type')} value={kind} onChange={setKind} options={([['', t('allTypes')]] as [string, string][]).concat(KINDS.filter((k) => sum && sum.kinds[k]).map((k) => [k, `${t(k)} (${num(sum.kinds[k])})`]))} />
      <label class="search"><Icon n="search" /><span class="sr">{t('search')}</span><input type="search" dir="auto" autocomplete="off" placeholder={t('search') + '…'} value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label></div>
    <div class="count"><label class="tick show"><input type="checkbox" checked={count > 0 && count === total} ref={(e) => { if (e) e.indeterminate = count > 0 && count < total; }} aria-label={t('selectAll')} disabled={!total} onChange={() => setP({ all: count !== total, ids: {} })} /></label><span role="status">{t('selected', { n: count })} / {num(total)}</span></div>
    <List op={op} args={args} height={68} label={t('changes')} onTotal={setTotal} empty={<Empty text={t('nothingFound')} />} row={(r) => <div class={'item' + (isOn(r.i) ? ' on' : '')}><label class="tick show"><input type="checkbox" checked={isOn(r.i)} onChange={() => flip(r.i)} aria-label={t('selectItem')} /></label>
      <button type="button" class="hit" onClick={() => show(r)}><span class="line1"><span class={'state ' + r.state}>{word(r.state)}</span><Dot c={r.color} />{r.state === 'diff' && r.colorThere !== r.color && r.colorThere != null && <>→<Dot c={r.colorThere} /></>}<b dir="auto">{r.title || (r.here || r.there || '').slice(0, 90) || place(r.loc, books) || t(r.kind)}</b></span><span class="line2" dir="auto">{[t(r.kind), place(r.loc, books)].filter(Boolean).join(' · ')}</span></button></div>} />
    <div class="foot">{foot(p.all ? { filter, except: ids } : { filter, pick: ids }, count, () => setP(none))}</div>
  </>;
}
const Side = ({ title, name, r, text, color }: { name?: string; title: string; r: any; text?: string; color?: number }) => <section><h3>{title}</h3>{name && <p class="muted who" dir="auto">{name}</p>}{color != null && <p><Dot c={color} /> {colorName(color)}</p>}{r.title && <p dir="auto"><b>{r.title}</b></p>}<p dir="auto" class="pre">{text || '—'}</p></section>;

export function Changes() {
  return <div class="full-page"><Back /><h1>{t('changes')}</h1><p class="intro">{t('changesIntro')}</p><Diff own op="changes" base={{}} foot={(sel, n, clear) => <Btn kind="main" icon="undo" disabled={!n} onClick={async () => { await act('revert', sel, t('reverted', { n })); clear(); }}>{t('revert')}{n ? ` (${num(n)})` : ''}</Btn>} /></div>;
}

// Files that could not be added stay on the screen with the reason until the person decides.
interface Bad { file: File; locked: boolean; text: string }
let bad: Bad[] = [];
const ring = () => window.dispatchEvent(new Event('others'));
const drop = (f: File) => { bad = bad.filter((x) => x.file !== f); ring(); };
export function clearBad() { bad = []; }
export function addBad(file: File, e: any) { bad = bad.filter((x) => x.file !== file).concat([{ file, locked: e.code === 'locked' || e.code === 'badPassword', text: errorText(e) }]); ring(); }
function unlock(file: File, show?: boolean, wrong?: boolean) {
  ask(file.name, wrong ? t('err_badPassword') : t('password'), '', t('open'), async (password) => {
    try { const id = await call('otherOpen', { file, name: file.name, password }); drop(file); if (show) go('merge', id); else await ownMain(); } catch (e: any) { addBad(file, e); if (e.code === 'badPassword') unlock(file, show, true); }
  }, 'password');
}
/** Adds backups to the merge screen. With show a single file is opened for comparison at once. */
export async function addOther(files: File[], show = false) {
  for (const f of files) {
    try { const id = await call('otherOpen', { file: f, name: f.name }); drop(f); if (show) { go('merge', id); return; } } catch (e: any) { addBad(f, e); if (show && e.code === 'locked') { go('merge'); unlock(f, true); return; } }
  }
  await ownMain(); go('merge');
}
/** A file with shared notes and an old backup give the first place to a better one, as long as nothing in them was edited. */
async function ownMain() {
  const now = S.info; if (!now || !(now.part || now.old) || (S.step && S.step.steps)) return;
  const x = await call('others').catch(() => null); if (!x || !x.list.some((o: any) => !o.part && (now.part || !o.old))) return;
  const best = await call('main', {}).catch(() => null);
  if (best) { stopDraft(); begin(best, 'merge'); }
}
/** Adds backups without leaving the screen. False when one of them needs a password or could not be opened: the merge screen tells more. */
export async function addHere(files: File[]) {
  let ok = true;
  for (const f of files) try { await call('otherOpen', { file: f, name: f.name }); drop(f); } catch (e) { addBad(f, e); ok = false; }
  await ownMain(); ring(); return ok;
}
/** Another added backup becomes the open one. Its own edits and undo steps come back with it. */
export async function switchTo(id: number) {
  await flush(); await saveDraft();
  const info = await act('main', { id }); if (!info) return false;
  // The draft on this device stays the one of the backup edited last
  stopDraft(); begin(info, S.route[0] || 'notes'); return true;
}
export async function askSwitch(o: { id: number }) {
  await flush();
  const n = S.step ? S.step.lost : 0, x = await call('others');
  if (!n) { close(); switchTo(o.id); return; }
  open(() => <Dialog key="switch" title={t('switchTo')} actions={<><Btn onClick={close}>{t('stay')}</Btn><Btn onClick={() => open(() => <SaveDialog then={() => switchTo(o.id)} />)}>{t('saveFirst')}</Btn><Btn kind="main" data-focus onClick={() => { close(); switchTo(o.id); }}>{t('switchTo')}</Btn></>}>
    <p>{x.drafts && !S.draftOff && local.get('draft', true) ? t('switchWarn', { n }) : t('changesCount', { n })}</p></Dialog>);
}
/** Name and facts of a backup. */
export const CopyLine = ({ o, main }: { o: any; main?: boolean }) => <><span class="line1"><b dir="auto">{o.name}</b>{main && <span class="badge">{t('mainCopy')}</span>}</span><small dir="auto">{[date(o.date), o.device, `${t('notes')}: ${num(o.counts.notes)}`, `${t('marks')}: ${num(o.counts.marks)}`].filter(Boolean).join(' · ')}</small>{o.old && <small>{t('oldFormat')}{o.old.skipped > 0 && ' · ' + t('oldSkipped', { n: o.old.skipped })}</small>}{o.lost > 0 && <small>{t('changesCount', { n: o.lost })}</small>}</>;

export function Merge({ id }: { id?: number }) {
  const [x, again] = useCall<any>('others'), [rep] = useCall<any>(id ? null : 'mergeReport', { limit: 1 }), [policy, setPolicy] = useState(() => pref().policy), [old] = useState(() => pref().old), [list, setList] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { window.addEventListener('others', again); return () => window.removeEventListener('others', again); }, []);
  const cur = id && x && x.list.filter((o: any) => o.id === id)[0];
  if (cur) {
    const apply = (sel: any, n: number) => open(() => <Policy n={n} start={policy} run={async (p) => { setPolicy(p); await act('take', { id, policy: p, ...sel }, (r) => t('mergeResult', { added: r.added, updated: r.updated, skipped: r.skipped })); }} />);
    return <div class="full-page"><Back /><h1 dir="auto">{cur.name}</h1><p class="intro">{t('mergeIntro2')}</p><Diff key={id} op="compare" base={{ id }} names={[x.current, cur].map((o: any) => who({ from: o.device, file: o.name, date: o.made })) as [string, string]} foot={(sel, n) => <Btn kind="main" icon="merge" disabled={!n} onClick={() => apply(sel, n)}>{t('bringIn')}{n ? ` (${num(n)})` : ''}</Btn>} /></div>;
  }
  if (rep && !list && !id) return <Merged more={() => setList(true)} />;
  const run = async () => { setBusy(true); await act('mergeAll', {}); setBusy(false); setList(false); };
  const start = () => (bad.length ? confirm(t('mergeAll'), t('mergeWithout', { names: bad.map((b) => b.file.name).join(', ') }), t('mergeAll'), run) : run());
  const gone = async (o: any) => { await call('otherClose', { id: o.id }); again(); };
  const line = (o: any, first?: boolean) => <li class="copy" key={o.id}>
    {first ? <div class="hit grow"><CopyLine o={o} main /></div> : <button type="button" class="hit grow" onClick={() => go('merge', o.id)}><CopyLine o={o} /></button>}
    {!first && <Btn icon="x" kind="ghost" label={t('remove') + ': ' + o.name} onClick={() => (o.lost ? confirm(t('remove') + ': ' + o.name, t('closeWarn', { n: o.lost }), t('remove'), () => gone(o)) : gone(o))} />}
    {o.same && <Warn>{t('warnSame', { name: o.same })}</Warn>}
    {!o.same && old > 0 && Date.now() - o.made > old * 864e5 && <Warn>{t('warnOld', { date: date(o.made) })}</Warn>}
    {!first && <Btn class="wide" onClick={() => askSwitch(o)}>{t('makeMain')}</Btn>}</li>;
  return <Page title={t('merge')} intro={t('mergeIntro')}>
    <Pick kind={x && x.list.length ? undefined : 'main'} multiple label={t('addBackups')} onFiles={(f) => addOther(f)} />
    <ul class="rows">{x && line(x.current, true)}{x && x.list.map((o: any) => line(o))}</ul>
    {x && x.current.part && <Warn>{t('partWarn')}</Warn>}
    {bad.length > 0 && <section class="panel" role="alert"><h2>{t('notOpened')}</h2><ul class="rows">{bad.map((b) => <li key={b.file.name}><div class="hit grow"><b dir="auto">{b.file.name}</b><small>{b.text}</small></div>{b.locked && <Btn onClick={() => unlock(b.file)}>{t('password')}</Btn>}<Btn icon="x" kind="ghost" label={t('remove') + ': ' + b.file.name} onClick={() => drop(b.file)} /></li>)}</ul></section>}
    {x && x.list.length > 0 && <section class="panel"><h2>{t('beforeMerge')}</h2><ul class="points"><li>{t('warnSafe')}</li><li>{t('warnMain')}</li><li>{t('warnDeleted')}</li></ul><Btn kind="main" icon="merge" disabled={busy} onClick={start}>{busy ? t('working') + '…' : t('mergeAll')}</Btn></section>}
  </Page>;
}

/** What the joint merge did, the texts that differed and the way back. */
/** Device, file and day of a backup: two phones can have the same name. */
const who = (v: { from: string; file: string; date?: any }) => [v.from, v.file !== v.from && v.file, v.date && date(v.date)].filter(Boolean).join(' · ');
/** Where highlights start and end, drawn to one scale for all versions of a place. */
function Strip({ marks, all }: { marks: any[]; all: any[] }) {
  let from = Infinity, to = 0;
  for (const v of all) for (const m of v.marks) for (const r of m.ranges) { from = Math.min(from, r[1] || 0); to = Math.max(to, r[2] == null ? (r[1] || 0) + 1 : r[2] + 1); }
  const size = Math.max(1, to - from), lines: [number, any[]][] = [];
  for (const m of marks) for (const r of m.ranges) if (lines.length < 8) lines.push([m.color, r]);
  return <div class="strip" aria-hidden="true">{lines.map(([c, r], i) => <div key={i}><i class={'c' + c} style={{ marginInlineStart: (((r[1] || 0) - from) / size) * 100 + '%', width: ((r[2] == null ? to : r[2] + 1) - (r[1] || 0)) / size * 100 + '%' }} /></div>)}</div>;
}
function MarkChoice({ sources }: { sources: any[] }) {
  const [p, setP] = useState(sources[0].key);
  return <Dialog title={t('pickAll')} actions={<><Btn onClick={close}>{t('cancel')}</Btn><Btn kind="main" onClick={() => { close(); act('markPick', { source: p }, t('changed')); }}>{t('useVersion')}</Btn></>}><Radio name="source" label={t('backups')} value={p} onChange={setP} options={sources.map((s) => [s.key, who(s)])} /></Dialog>;
}

function Merged({ more }: { more: () => void }) {
  const [n, setN] = useState(30), [marks, setMarks] = useState(20), [r] = useCall<any>('mergeReport', { limit: n, marks }), top = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (r && top.current && document.activeElement === document.body) top.current.focus(); }, [!!r]);
  if (!r) return <Page title={t('mergeDone')}>{null}</Page>;
  const back = async () => { if ((await act('mergeUndo', {})) !== undefined) toast(t('undone', { what: t('do_merge') })); };
  const text = (c: any, v: any) => (c.kind === 'fields' && /^[01]$/.test(v.text) ? t(v.text === '1' ? 'checked' : 'unchecked') : v.text);
  const take = (c: any, v: any) => act(c.kind === 'notes' ? 'noteSave' : 'fieldSave', c.kind === 'notes' ? { id: c.id, title: v.title, content: v.text } : { id: c.id, value: v.text }, t('changed'));
  return <Page title={t('mergeDone')}>
    <p class="ok" ref={top} tabIndex={-1} role="status"><Icon n="check" /><span>{[t('added', { n: r.added }), t('resUpdated', { n: r.updated }), t('resSkipped', { n: r.skipped })].join(' · ')}</span></p>
    {r.skipped > 0 && <p class="muted">{t('skippedWhy')}</p>}
    <Warn>{t('notInJw')}</Warn>
    <div class="bar wrap"><Btn kind="main" onClick={() => open(() => <SaveDialog />)}>{t('export')}</Btn><Btn icon="undo" onClick={() => (r.after ? confirm(t('undoMerge'), t('undoMergeWarn', { n: r.after }), t('undoMerge'), back) : back())}>{t('undoMerge')}</Btn><Btn kind="ghost" onClick={more}>{t('addBackups')}</Btn></div>
    {r.clashes > 0 && <><h2>{t('clashTitle', { n: r.clashes })}</h2><p class="muted">{t('clashHint')}</p>
      {r.rows.map((c: any) => <section class="panel clash" key={c.kind + c.id}><h3>{t(c.kind === 'notes' ? 'note' : 'field')}</h3><PlaceLine r={c} /><div class="cols sides">{c.versions.map((v: any, i: number) => <div key={i} class={'version' + (v.on ? ' on' : '')}>
        <p class="muted">{v.on && <span class="state">{t('kept')}</span>}<span dir="auto">{[who({ from: v.from, file: v.file }), date(v.date, true)].filter(Boolean).join(' · ')}</span></p>{v.title && <p dir="auto"><b>{v.title}</b></p>}<p dir="auto" class="pre">{text(c, v) || (v.title ? '' : t('emptyNote'))}</p>{!v.on && <Btn onClick={() => take(c, v)}>{t('useVersion')}</Btn>}</div>)}</div></section>)}
      {r.clashes > n && <Btn onClick={() => setN(n + 30)}>{t('showMore')}</Btn>}</>}
    {r.marks > 0 && <><h2>{t('markClash', { n: r.marks })}</h2><p class="muted">{t('markClashHint')}</p>{r.marks > 1 && <p><Btn onClick={() => open(() => <MarkChoice sources={r.sources} />)}>{t('pickAll')}</Btn></p>}
      {r.markRows.map((c: any) => <section class="panel clash of-marks" key={c.i}><h3>{t('mark')}</h3>{c.loc && <PlaceLine r={c.loc} />}<div class="cols sides">{c.versions.map((v: any) => <div key={v.key} class={'version' + (v.on ? ' on' : '')}>
        <p class="muted">{v.on && <span class="state">{t('kept')}</span>}<span dir="auto">{who(v)}</span></p><Strip marks={v.marks} all={c.versions} /><p>{v.marks.slice(0, 8).map((m: any, i: number) => <span key={i} class="tone"><Dot c={m.color} />{colorName(m.color)}</span>)}</p>{!v.on && <Btn onClick={() => act('markPick', { i: c.i, source: v.key }, t('changed'))}>{t('useVersion')}</Btn>}</div>)}</div></section>)}
      {r.marks > marks && <Btn onClick={() => setMarks(marks + 30)}>{t('showMore')}</Btn>}</>}
  </Page>;
}
function Policy({ n, start, run }: { n: number; start: string; run: (p: string) => void }) {
  const [p, setP] = useState(start);
  return <Dialog title={t('bringIn')} actions={<><Btn onClick={close}>{t('cancel')}</Btn><Btn kind="main" onClick={() => { close(); run(p); }}>{t('bringIn')}</Btn></>}><p>{t('chosen', { n })}</p><Radio name="policy" label={t('policy')} value={p} onChange={setP} options={['newest', 'mine', 'theirs', 'both'].map((k) => [k, t('policy_' + k), t('policy_' + k + '_hint')])} /></Dialog>;
}

export function Repair() {
  const [x] = useCall<any>('check'), [off, setOff] = useState<{ [k: string]: boolean }>({});
  if (!x) return <Page title={t('repair')} intro={t('repairIntro')}><p class="muted">{t('checking')}…</p></Page>;
  const on = (c: any) => c.id !== 'damage' && (off[c.id] === undefined ? c.safe : !off[c.id]), ids = x.checks.filter(on).map((c: any) => c.id);
  return <Page title={t('repair')} intro={t('repairIntro')}>
    {x.checks.length === 0 ? <p class="ok big"><Icon n="check" />{t('healthy')}</p> : <p class={x.ok ? 'ok' : 'warn'}><Icon n={x.ok ? 'check' : 'health'} />{t(x.ok ? 'healthyTips' : 'hasProblems')}</p>}
    <ul class="rows">{x.checks.map((c: any) => <li key={c.id}><Check checked={on(c)} onChange={(v) => setOff({ ...off, [c.id]: !v })} label={<><span class={'state ' + c.level}>{t('level_' + c.level)}</span> <b>{t('chk_' + c.id)}</b> <span class="badge">{num(c.count)}</span>{c.sample.length > 0 && <small dir="auto">{c.sample.map((s: string) => (/^\d{4}-\d\d-\d\dT/.test(s) ? date(s) : s)).join(' · ')}</small>}</>} /></li>)}</ul>
    {x.checks.length > 0 && <Btn kind="main" disabled={!ids.length} onClick={() => act('fix', { ids }, (n) => t('fixed', { n }))}>{t('fixChosen')}</Btn>}
  </Page>;
}

export function Import() {
  const [x, setX] = useState<any>(null), [tag, setTag] = useState('');
  const read = async (l: File[]) => { try { setX(await call('importRead', { files: l.map((file) => ({ name: file.name, file })) })); } catch (e) { toast(errorText(e), { error: true }); } };
  return <Page title={t('import')} intro={t('importIntro')}><Pick kind="main" multiple label={t('chooseFiles')} onFiles={read} />
    {x && <><p role="status">{t('found', { n: x.total })}</p>{x.total > 0 && <><Text label={t('importTag')} value={tag} onInput={setTag} name="tag" /><Btn kind="main" onClick={async () => { const r = await act('importRun', { tag }, (r) => t('mergeResult', { added: r.added, updated: r.updated, skipped: r.skipped })); if (r) { setX(null); go('notes'); } }}>{t('import')}</Btn></>}
      <ul class="rows">{x.sample.map((n: any, i: number) => <li key={i}><div class="hit"><b dir="auto">{n.title || '—'}</b><small dir="auto">{n.content.slice(0, 160)}</small></div></li>)}</ul></>}
  </Page>;
}

export function Private() {
  const [a, setA] = useState(''), [b, setB] = useState(''), [busy, setBusy] = useState(false);
  const run = async (op: string, args: any) => { setBusy(true); try { await flush(); const r = await call(op, args); if (op === 'save') call('kept', undefined, true).catch(() => {}); await give(r.blob, op === 'anonymous' ? r.name.replace(/\.jwlibrary$/, '-anonymous.jwlibrary') : r.name); setA(''); setB(''); } catch (e) { toast(errorText(e), { error: true }); } setBusy(false); };
  return <Page title={t('private')}>
    <section class="panel"><h2>{t('lockTitle')}</h2><p>{t('lockIntro')}</p><form onSubmit={(e) => { e.preventDefault(); if (a.length >= 8 && a === b) run('save', { password: a }); }}><Text type="password" autocomplete="new-password" name="password" label={t('password')} value={a} onInput={setA} hint={t('passwordHint')} /><Text type="password" autocomplete="new-password" name="repeat" label={t('passwordAgain')} value={b} onInput={setB} />{b && a !== b && <p class="error" role="alert">{t('passwordDiffer')}</p>}<Btn type="submit" kind="main" icon="lock" disabled={busy || a.length < 8 || a !== b}>{t('saveLocked')}</Btn></form></section>
    <section class="panel"><h2>{t('anonTitle')}</h2><p>{t('anonIntro')}</p><Btn disabled={busy} onClick={() => run('anonymous', {})}>{t('saveAnon')}</Btn></section>
  </Page>;
}

export function Translate() {
  const [f] = useCall<any>('facets', { kind: 'notes' }), [m] = useCall<any>('facets', { kind: 'bookmarks' }), [from, setFrom] = useState(''), [to, setTo] = useState(''), [mode, setMode] = useState('copy');
  const seen: { [k: string]: true } = {}; ((f && f.langs) || []).concat((m && m.langs) || []).forEach((x: any) => { seen[x.v] = true; });
  const all = languages(), have = Object.keys(seen), sorted = Object.keys(all).map((k) => all[+k]).sort((a, b) => a.name.localeCompare(b.name));
  const src = from || have[0] || '';
  return <Page title={t('translate')} intro={t('translateIntro')}>
    {f && !have.length ? <Empty text={t('nothingFound')} /> : <><Select label={t('fromLang')} value={src} onChange={setFrom} options={have.map((k) => [k, langName(+k)])} /><Select label={t('toLang')} value={to} onChange={setTo} options={([['', '—']] as [string, string][]).concat(sorted.filter((l) => String(l.id) !== src).map((l) => [String(l.id), l.name]))} />
      <Radio name="mode" label={t('mode')} value={mode} onChange={setMode} options={[['copy', t('modeCopy')], ['move', t('modeMove')]]} /><p class="note">{t('translateWarn')}</p>
      <Btn kind="main" disabled={!to} onClick={() => act('translate', { from: +src, to: +to, move: mode === 'move' }, (r) => t('translateResult', { notes: r.notes, bookmarks: r.bookmarks, skipped: r.skipped }))}>{t('apply')}</Btn></>}
  </Page>;
}

/** One note at a time. Swipes have button and keyboard twins. */
export function Triage() {
  const [ids, setIds] = useState<number[] | null>(null), was = useRef<any>(keep.triage), [only, setOnly] = useState<string>(was.current ? was.current.only : 'untagged'), [i, setI] = useState(0), [dx, setDx] = useState(0), start = useRef<number[] | null>(null);
  useEffect(() => { call('ids', { kind: 'notes', filter: only ? { only, sort: 'old' } : { sort: 'old' } }).then((l: number[]) => {
    // Coming back from a note: the same one, or the next when it has left the list.
    const w = was.current, k = w && w.id ? l.indexOf(w.id) : -1; was.current = null;
    setIds(l); setI(k >= 0 ? k : w && w.id ? Math.max(0, Math.min(w.i, l.length - 1)) : 0);
  }); }, [only]);
  useEffect(() => { if (ids) keep.triage = { only, i, id: ids[i] }; }, [ids, i]);
  const id = ids ? ids[i] : 0, [n] = useCall<any>(id ? 'note' : null, { id }), [tags] = useCall<any>('page', { kind: 'tags', filter: {}, offset: 0, limit: 200 });
  const next = () => { setDx(0); setI(i + 1); }, del = async () => { await act('notesDelete', { ids: [id] }, t('deleted', { n: 1 })); next(); };
  const tag = (a: any) => act('notesTag', { ids: [id], ...a }).then(next);
  const list = ((tags && tags.rows) || []).filter((x: any) => x.type === 1);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (S.dialog || !id || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return; if (e.key === 'ArrowRight') next(); if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); del(); } if (e.key === 'ArrowLeft' && i) setI(i - 1); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });
  return <Page title={t('triage')} intro={t('triageIntro')}>
    <Select label={t('show')} value={only} onChange={setOnly} options={[['untagged', t('only_untagged')], ['untitled', t('only_untitled')], ['free', t('only_free')], ['', t('everything')]]} />
    {ids && (i >= ids.length ? <Empty text={t('triageDone')}><Btn onClick={() => go('notes')}>{t('notes')}</Btn></Empty> : <>
      <p class="muted" role="status">{num(i + 1)} / {num(ids.length)}</p>
      <article class="card" style={{ transform: dx ? `translateX(${dx}px)` : 'none' }} onTouchStart={(e) => { start.current = [e.touches[0].clientX, e.touches[0].clientY]; }} onTouchMove={(e) => { const s = start.current; if (!s) return; const x = e.touches[0].clientX - s[0], y = e.touches[0].clientY - s[1]; if (Math.abs(x) > 12 && Math.abs(x) > Math.abs(y)) setDx(x); }} onTouchEnd={() => { start.current = null; if (dx > 110) next(); else if (dx < -110) del(); else setDx(0); }}>
        {n && n.id === id && <><PlaceLine r={n} /><h2 dir="auto">{n.title || t('emptyNote')}</h2><p class="pre" dir="auto">{n.content}</p><small class="muted">{date(n.modified)}</small></>}</article>
      <div class="chips">{list.map((x: any) => <button type="button" class="chip big" key={x.id} onClick={() => tag({ add: [x.id] })}>{x.name}</button>)}<button type="button" class="chip big" onClick={() => ask(t('newTag'), t('name'), '', t('create'), (name) => tag({ create: name }))}>+ {t('newTag')}</button></div>
      <div class="bar acts"><Btn icon="back" label={t('back')} disabled={!i} onClick={() => setI(i - 1)} /><Btn icon="edit" label={t('edit')} onClick={() => go('notes', id)} /><Btn icon="trash" kind="danger" label={t('delete')} onClick={del} /><Btn kind="main" icon="next" onClick={next}>{t('keep')}</Btn></div></>)}
  </Page>;
}

export function Similar() {
  const [level, setLevel] = useState('0.6'), [x] = useCall<any[][]>('similar', { level: +level });
  return <Page title={t('similar')} intro={t('similarIntro')}>
    <Select label={t('likeness')} value={level} onChange={setLevel} options={[['0.9', t('like_high')], ['0.6', t('like_mid')], ['0.4', t('like_low')]]} />
    {x && !x.length && <Empty text={t('noSimilar')} />}
    {x && x.map((g) => <section class="panel" key={g[0].id}>{g.map((n) => <button type="button" class="hit" key={n.id} onClick={() => go('notes', n.id)}><b dir="auto">{n.title || t('emptyNote')}</b><small dir="auto">{(n.content || '').slice(0, 200)}</small><small>{date(n.modified)}</small></button>)}<Btn icon="merge" onClick={() => act('notesMerge', { ids: g.map((n) => n.id) }, t('changed'))}>{t('mergeNotes')}</Btn></section>)}
  </Page>;
}

const STEP: { [k: string]: { new: () => any; fields: string[] } } = {
  repair: { new: () => ({ type: 'repair' }), fields: [] }, deleteEmpty: { new: () => ({ type: 'deleteEmpty' }), fields: [] }, replace: { new: () => ({ type: 'replace', find: '', with: '' }), fields: ['find', 'with'] }, renameTag: { new: () => ({ type: 'renameTag', from: '', to: '' }), fields: ['from', 'to'] },
  deleteTag: { new: () => ({ type: 'deleteTag', name: '' }), fields: ['name'] }, recolor: { new: () => ({ type: 'recolor', from: 1, to: 2 }), fields: ['from', 'to'] }, tagWhere: { new: () => ({ type: 'tagWhere', text: '', tag: '' }), fields: ['text', 'tag'] },
};
export function Scripts({ id }: { id?: number }) {
  const [all, setAll] = useState(local.get<{ name: string; steps: Step[] }[]>('scripts', [])), on = (id || 0) - 1;
  const keep = (l: any[]) => { setAll(l); local.set('scripts', l); }, cur = all[on];
  const steps = (s: any[]) => keep(all.map((x, i) => (i === on ? { ...x, steps: s } : x)));
  if (!cur) return <Page title={t('scripts')} intro={t('scriptsIntro')}><Btn kind="main" icon="plus" onClick={() => ask(t('newScript'), t('name'), '', t('create'), (name) => { keep(all.concat([{ name, steps: [] }])); go('scripts', all.length + 1); })}>{t('newScript')}</Btn>
    <ul class="rows">{all.map((x, i) => <li key={i}><button type="button" class="hit grow" onClick={() => go('scripts', i + 1)}><b dir="auto">{x.name}</b><small>{x.steps.map((s) => t('step_' + s.type)).join(' → ')}</small></button><Btn icon="script" disabled={!x.steps.length} onClick={() => act('script', { steps: x.steps }, t('changed'))}>{t('run')}</Btn><Btn icon="trash" kind="ghost" label={t('delete') + ': ' + x.name} onClick={() => keep(all.filter((_, n) => n !== i))} /></li>)}</ul></Page>;
  return <Page title={cur.name}>
    <ol class="rows">{cur.steps.map((s: any, i) => <li key={i} class="stack"><div class="bar"><b class="grow">{num(i + 1)}. {t('step_' + s.type)}</b><Btn icon="x" kind="ghost" label={t('remove')} onClick={() => steps(cur.steps.filter((_, n) => n !== i))} /></div><div class="cols">{STEP[s.type].fields.map((f) => { const put = (v: any) => steps(cur.steps.map((x, n) => (n === i ? { ...x, [f]: v } : x))); return s.type === 'recolor' ? <Select key={f} label={t('par_' + f)} value={s[f]} options={COLORS.map((c) => [c, colorName(c)])} onChange={(v) => put(+v)} /> : <Text key={f} label={t('par_' + f)} value={s[f]} onInput={put} name={f} />; })}</div></li>)}</ol>
    <Select label={t('addStep')} value="" onChange={(v) => v && steps(cur.steps.concat([STEP[v].new()]))} options={([['', '—']] as [string, string][]).concat(Object.keys(STEP).map((k) => [k, t('step_' + k)]))} />
    <Btn kind="main" icon="script" disabled={!cur.steps.length} onClick={() => act('script', { steps: cur.steps }, t('changed'))}>{t('run')}</Btn></Page>;
}

export function Expert() {
  const [tables] = useCall<any[]>('tables'), [sql, setSql] = useState('SELECT * FROM Note LIMIT 50'), [r, setR] = useState<any>(null), [bad, setBad] = useState('');
  const run = async (q: string) => { setSql(q); setBad(''); try { await flush(); setR(await call('sql', { sql: q })); } catch (e: any) { setR(null); setBad(e.code === 'sqlBlocked' ? errorText(e) : String(e.info || e.code)); } };
  const csv = () => copy([r.columns].concat(r.rows).map((x: any[]) => x.map((v) => (v == null ? '' : String(v).replace(/[\t\r\n]+/g, ' '))).join('\t')).join('\n'));
  return <Page wide title={t('expert')} intro={t('expertIntro')}>
    <div class="chips">{(tables || []).map((x) => <button type="button" class="chip big" key={x.name} title={x.columns.join(', ')} onClick={() => run(`SELECT rowid AS _id, * FROM "${x.name}" LIMIT 500`)}>{x.name} <small>{num(x.rows)}</small></button>)}</div>
    <form onSubmit={(e) => { e.preventDefault(); run(sql); }}><label class="field"><span>SQL</span><textarea class="code" dir="ltr" rows={4} spellcheck={false} autocapitalize="off" name="sql" value={sql} onInput={(e) => setSql(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(e.currentTarget.value); } }} /></label><div class="bar"><Btn kind="main" type="submit">{t('run')}</Btn>{r && r.rows.length > 0 && <Btn onClick={csv}>{t('copyTable')}</Btn>}</div></form>
    {bad && <p class="error" role="alert" dir="ltr">{bad}</p>}
    {r && <><p class="muted" role="status">{r.columns.length ? t('rowsShown', { n: r.rows.length }) + (r.more ? '+' : '') : t('rowsChanged', { n: r.changed })}</p>{r.columns.length > 0 && <div class="table" tabIndex={0} role="region" aria-label={t('expert')}><table dir="ltr"><thead><tr>{r.columns.map((c: string, i: number) => <th key={i} scope="col">{c}</th>)}</tr></thead><tbody>{r.rows.map((x: any[], i: number) => <tr key={i}>{x.map((v, k) => <td key={k} title={v == null ? 'NULL' : String(v).slice(0, 500)}>{v == null ? <i>NULL</i> : String(v).slice(0, 120)}</td>)}</tr>)}</tbody></table></div>}</>}
  </Page>;
}
