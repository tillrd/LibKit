// Tags, playlists and media files.
import { useState } from 'preact/hooks';
import { books, act, call, download, errorText, flush, go, keep, leaveItem, num, size, t, toast, useCall } from './state';
import { place } from '../core/place';
import { ask, Btn, close, Dialog, Empty, Icon, open, Page, Pick, Select, Text, mediaType, useMedia } from './bits';
import { showNotes } from './library';

const useTags = () => { const [x] = useCall<any>('page', { kind: 'tags', filter: {}, offset: 0, limit: 5000 }); return x ? (x.rows as any[]) : null; };

export function Tags() {
  const all = useTags(), [on, setOn] = useState<number[]>([]), [q, setQ] = useState('');
  if (!all) return <Page title={t('tags')}>{null}</Page>;
  const rows = all.filter((x) => x.type < 2 && (!q || x.name.toLowerCase().indexOf(q.toLowerCase()) >= 0)), sel = on.filter((i) => all.some((x) => x.id === i));
  const merge = () => ask(t('mergeTags'), t('mergeInto'), all.filter((x) => x.id === sel[0])[0].name, t('mergeTags'), async (name) => { const into = await act('tagCreate', { name }); if (into) { await act('tagsMerge', { ids: sel, into }, t('changed')); setOn([]); } });
  return <Page title={t('tags')}>
    <div class="bar"><label class="search"><Icon n="search" /><span class="sr">{t('search')}</span><input id="search" type="search" dir="auto" autocomplete="off" placeholder={t('search') + '…'} value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label><Btn icon="plus" onClick={() => ask(t('newTag'), t('name'), '', t('create'), (name) => act('tagCreate', { name }))}>{t('newTag')}</Btn></div>
    {rows.length === 0 && <Empty text={t('nothingFound')} />}
    <ul class="rows">{rows.map((x) => <li key={x.id}>
      {x.type === 1 ? <label class="tick show"><input type="checkbox" checked={on.indexOf(x.id) >= 0} aria-label={t('selectItem') + ': ' + x.name} onChange={() => setOn(on.indexOf(x.id) >= 0 ? on.filter((i) => i !== x.id) : on.concat([x.id]))} /></label> : <span class="tick show" />}
      <button type="button" class="hit grow" onClick={() => showNotes({ tag: x.id })}><b dir="auto">{x.type ? x.name : t('favorites')}</b><span class="badge">{num(x.count)}</span></button>
      {x.type === 1 && <><Btn icon="edit" kind="ghost" label={t('rename') + ': ' + x.name} onClick={() => ask(t('rename'), t('name'), x.name, t('save'), (name) => act('tagRename', { id: x.id, name }, t('changed')))} /><Btn icon="trash" kind="ghost" label={t('delete') + ': ' + x.name} onClick={() => act('tagsDelete', { ids: [x.id] }, t('tagDeleted'))} /></>}
    </li>)}</ul>
    {sel.length > 0 && <div class="bulk" role="toolbar" aria-label={t('selected', { n: sel.length })}><span>{t('selected', { n: sel.length })}</span>{sel.length > 1 && <Btn icon="merge" onClick={merge}>{t('mergeTags')}</Btn>}<Btn icon="trash" kind="danger" onClick={() => { act('tagsDelete', { ids: sel }, t('tagDeleted')); setOn([]); }}>{t('delete')}</Btn></div>}
  </Page>;
}

export function Playlists({ id }: { id?: number }) {
  const all = useTags();
  if (!all) return <Page title={t('playlists')}>{null}</Page>;
  const lists = all.filter((x) => x.type === 2), cur = lists.filter((x) => x.id === id)[0];
  if (cur) return <Playlist list={cur} />;
  return <Page title={t('playlists')}>
    <div class="bar"><Btn icon="plus" onClick={() => ask(t('newPlaylist'), t('name'), '', t('create'), async (name) => { const n = await act('tagCreate', { name, type: 2 }); if (n) go('playlists', n); })}>{t('newPlaylist')}</Btn></div>
    {lists.length === 0 && <Empty text={t('none_playlists')} />}
    <ul class="rows">{lists.map((x) => <li key={x.id}><button type="button" class="hit grow" onClick={() => go('playlists', x.id)}><Icon n="play" /><b dir="auto">{x.name}</b><span class="badge">{num(x.count)}</span></button></li>)}</ul>
  </Page>;
}

const Thumb = ({ path }: { path?: string }) => { const u = useMedia(path); return <span class="thumb">{u ? <img src={u} alt="" width="72" height="54" /> : <Icon n="media" />}</span>; };
const secs = (ticks: number | null) => { if (!ticks) return ''; const s = Math.round(ticks / 1e7); return `${Math.floor(s / 60)}:${('0' + (s % 60)).slice(-2)}`; };

function Playlist({ list }: { list: any }) {
  const [items] = useCall<any[]>('playlist', { id: list.id }), [drag, setDrag] = useState(-1), [busy, setBusy] = useState(false);
  const move = (x: any, to: number) => act('itemMove', { tag: list.id, map: x.map, to });
  const add = async (files: File[]) => {
    setBusy(true); let n = 0;
    try { await flush(); for (const f of files) { const m = await probe(f); if (!m) { toast(t('badMedia', { name: f.name }), { error: true }); continue; } await call('itemAdd', { tag: list.id, name: f.name, mime: f.type, data: await bytes(f), ticks: m.ticks, thumb: m.thumb, thumbMime: 'image/jpeg' }); n++; } if (n) toast(t('added', { n }), { undo: n === 1 }); } catch (e) { toast(errorText(e), { error: true }); }
    setBusy(false);
  };
  return <Page title={list.name}>
    <div class="bar"><Btn icon="edit" kind="ghost" label={t('rename')} onClick={() => ask(t('rename'), t('name'), list.name, t('save'), (name) => act('tagRename', { id: list.id, name }))} /><Btn icon="trash" kind="ghost" label={t('delete')} onClick={async () => { await act('tagsDelete', { ids: [list.id] }, t('playlistDeleted')); leaveItem(); }} /></div>
    <Pick label={busy ? t('working') + '…' : t('addFiles')} multiple accept="image/*,video/*,audio/*" onFiles={add} />
    {items && items.length === 0 && <Empty text={t('emptyPlaylist')} />}
    <ol class="rows media">{(items || []).map((x, i) => <li key={x.map} class={drag === i ? 'dragging' : ''} draggable onDragStart={(e) => { setDrag(i); e.dataTransfer!.effectAllowed = 'move'; e.dataTransfer!.setData('text/plain', ''); }} onDragOver={(e) => { if (drag >= 0) e.preventDefault(); }} onDrop={(e) => { if (drag >= 0) { e.preventDefault(); e.stopPropagation(); move(items![drag], i); setDrag(-1); } }} onDragEnd={() => setDrag(-1)}>
      <Thumb path={x.thumb} /><button type="button" class="hit grow" onClick={() => open(() => <ItemDialog x={x} tag={list.id} />)}><b dir="auto">{x.label}</b><small dir="auto">{[secs(x.ticks || x.baseTicks), x.file ? '' : place(x, books)].filter(Boolean).join(' · ')}</small></button>
      <Btn icon="up" kind="ghost" label={t('moveUp') + ': ' + x.label} disabled={i === 0} onClick={() => move(x, i - 1)} /><Btn icon="down" kind="ghost" label={t('moveDown') + ': ' + x.label} disabled={i === items!.length - 1} onClick={() => move(x, i + 1)} />
    </li>)}</ol>
  </Page>;
}

function ItemDialog({ x, tag }: { x: any; tag: number }) {
  const [label, setLabel] = useState(x.label), [a, setA] = useState(x.trimStart ? String(x.trimStart / 1e7) : ''), [b, setB] = useState(x.trimEnd ? String(x.trimEnd / 1e7) : ''), [end, setEnd] = useState(x.endAction);
  const url = useMedia(x.path, x.mime), still = /^image/.test(x.mime || '');
  const tick = (s: string) => { const n = parseFloat(s.replace(',', '.')); return n > 0 ? Math.round(n * 1e7) : null; };
  const swap = (what: 'file' | 'cover') => async (f: File[]) => { const m = await probe(f[0]); if (!m || (what === 'cover' && !m.thumb)) { toast(t('badMedia', { name: f[0].name }), { error: true }); return; } close(); await act('itemMedia', { id: x.id, name: what === 'cover' ? 'cover.jpg' : f[0].name, mime: what === 'cover' ? 'image/jpeg' : f[0].type, data: what === 'cover' ? m.thumb : await bytes(f[0]), ticks: m.ticks, what }, t('changed')); };
  return <Dialog wide title={t('playlistItem')} actions={<><Btn kind="danger" onClick={() => { close(); act('itemDelete', { tag, ids: [x.id] }, t('deleted', { n: 1 })); }}>{t('delete')}</Btn><span class="grow" /><Btn onClick={close}>{t('cancel')}</Btn><Btn kind="main" onClick={() => { close(); act('itemSave', { id: x.id, label, trimStart: tick(a), trimEnd: tick(b), endAction: end }, t('changed')); }}>{t('save')}</Btn></>}>
    {url && (still ? <img class="preview" src={url} alt={x.label} /> : /^video/.test(x.mime) ? <video class="preview" src={url} controls playsInline /> : <audio class="preview" src={url} controls />)}
    {!x.path && <p class="muted">{t('libraryMedia')}</p>}
    <Text label={t('name')} value={label} onInput={setLabel} name="label" />
    {!still && <div class="cols"><Text label={t('trimStart')} value={a} onInput={setA} inputmode="decimal" name="start" /><Text label={t('trimEnd')} value={b} onInput={setB} inputmode="decimal" name="end" /></div>}
    <Select label={t('endAction')} value={end} onChange={(v) => setEnd(+v)} options={[0, 1, 2, 3].map((i) => [i, t('end' + i)])} />
    <div class="cols"><Pick icon="media" accept="image/*" label={t('newCover')} onFiles={swap('cover')} />{x.path && <Pick icon="file" accept="image/*,video/*,audio/*" label={t('replaceFile')} onFiles={swap('file')} />}</div>
  </Dialog>;
}

const bytes = (f: Blob) => new Promise<Uint8Array>((ok, no) => { const r = new FileReader(); r.onload = () => ok(new Uint8Array(r.result as ArrayBuffer)); r.onerror = () => no(r.error); r.readAsArrayBuffer(f); });
/** Reads length and makes a small cover. Null when the browser cannot open the file. */
function probe(f: File): Promise<{ ticks: number; thumb?: Uint8Array } | null> {
  const u = URL.createObjectURL(f), end = <T,>(v: T) => { URL.revokeObjectURL(u); return v; };
  const cover = (src: any, w: number, h: number) => new Promise<Uint8Array | undefined>((ok) => {
    const k = Math.min(1, 480 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
    c.toBlob((b) => (b ? bytes(b).then(ok) : ok(undefined)), 'image/jpeg', 0.82);
  });
  return new Promise((ok) => {
    if (/^image/.test(f.type)) { const i = new Image(); i.onload = async () => ok(end({ ticks: 40000000, thumb: await cover(i, i.naturalWidth || 480, i.naturalHeight || 480) })); i.onerror = () => ok(end(null)); i.src = u; return; }
    if (!/^(video|audio)/.test(f.type)) { ok(end(null)); return; }
    const v = document.createElement(/^video/.test(f.type) ? 'video' : 'audio') as HTMLVideoElement, ticks = () => Math.round((isFinite(v.duration) ? v.duration : 0) * 1e7);
    const timer = setTimeout(() => ok(end(v.duration ? { ticks: ticks() } : null)), 8000), stop = () => clearTimeout(timer);
    v.muted = true; v.preload = 'auto'; v.setAttribute('playsinline', '');
    v.onerror = () => { stop(); ok(end(null)); };
    v.onloadedmetadata = () => { if (!v.videoWidth) { stop(); ok(end({ ticks: ticks() })); } else v.currentTime = Math.min(1, v.duration / 3); };
    v.onseeked = async () => { stop(); ok(end({ ticks: ticks(), thumb: await cover(v, v.videoWidth, v.videoHeight) })); };
    v.src = u;
  });
}

export function Media() {
  const [n, setN] = useState<number>(keep.media || 60), [x] = useCall<any>('page', { kind: 'media', filter: {}, offset: 0, limit: n });
  const [show, setShow] = useState<any>(null), url = useMedia(show && show.path, show && show.mime);
  const save = async (m: any) => { const b = await call('mediaFile', { path: m.path }); if (b) download(new Blob([b], { type: mediaType(m.mime) }), m.name || m.path); else toast(t('err_fileMissing'), { error: true }); };
  return <Page title={t('media')} intro={t('mediaIntro')}>
    {x && x.total === 0 && <Empty text={t('none_media')} />}
    <ul class="rows media">{x && x.rows.map((m: any) => <li key={m.id}><Thumb path={/^image/.test(m.mime) && m.size < 3e7 ? m.path : undefined} />
      <button type="button" class="hit grow" onClick={() => setShow(show && show.id === m.id ? null : m)} aria-expanded={!!show && show.id === m.id}><b dir="auto">{m.name}</b><small>{m.size == null ? t('err_fileMissing') : size(m.size)} · {t('uses', { n: m.uses })}</small></button><Btn icon="out" kind="ghost" label={t('saveFile') + ': ' + m.name} onClick={() => save(m)} />
      {show && show.id === m.id && url && <div class="full">{/^image/.test(m.mime) ? <img class="preview" src={url} alt={m.name} /> : /^video/.test(m.mime) ? <video class="preview" src={url} controls playsInline /> : <audio class="preview" src={url} controls />}</div>}
    </li>)}</ul>{x && x.total > n && <Btn onClick={() => { keep.media = n + 60; setN(n + 60); }}>{t('showMore')}</Btn>}
  </Page>;
}
