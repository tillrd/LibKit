// Language menu: the button in the header and the searchable list behind it.
import { useEffect, useRef, useState } from 'preact/hooks';
import { close, Dialog, Icon, open } from './bits';
import { calm, sheet } from './motion';
import { LANGS, matchLang, S, setLang, t, useStore } from './state';

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Names of languages written in the given one. Older browsers do not know them, the list then shows native names only. */
function namesIn(l: string): (code: string) => string {
  try { const d = new (Intl as any).DisplayNames([l], { type: 'language' }); return (c) => d.of(c) || ''; } catch { return () => ''; }
}

export function LangButton() {
  const l = useStore().lang;
  return <button type="button" class="btn ghost lang" aria-haspopup="dialog" title={t('appLanguage')} onClick={(e) => show(e.currentTarget)}>
    <Icon n="globe" /><span><span class="sr">{t('appLanguage') + ': ' + LANGS[l]}</span><span class="only-wide" aria-hidden="true">{LANGS[l]}</span><span class="code2" aria-hidden="true">{l.split('-')[0].toUpperCase()}</span></span></button>;
}
const show = (from: HTMLElement) => open(() => <LangMenu from={from} />);
/** On a wide screen the menu hangs under the button, kept inside the window. A pressed button is a little smaller, its middle stays in place. */
function place(from: HTMLElement) {
  const r = from.getBoundingClientRect(), W = document.documentElement.clientWidth, mid = (r.left + r.right) / 2, end = (document.documentElement.dir === 'rtl' ? mid : W - mid) - from.offsetWidth / 2;
  return Math.max(8, Math.min(end, W - 348));
}

function LangMenu({ from }: { from: HTMLElement }) {
  useStore();
  const [q, setQ] = useState(''), [i, setI] = useState(0), [at, setAt] = useState(() => place(from)), box = useRef<HTMLDivElement>(null);
  // The button moves when the number of changes appears next to it or the window is resized
  useEffect(() => { setAt(place(from)); });
  useEffect(() => { const f = () => setAt(place(from)); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const [all] = useState(() => {
    const here = namesIn(S.lang), english = namesIn('en'), first = [S.lang].concat((navigator.languages || [navigator.language]).map((x) => matchLang([x])));
    const rank = (c: string) => { const n = first.indexOf(c); return n < 0 ? first.length : n; };
    return Object.keys(LANGS).map((code) => { const name = LANGS[code], local = here(code); return { code, name, local: fold(local) === fold(name) ? '' : local, top: rank(code) < first.length, find: [code, name, local, english(code)].map(fold) }; })
      .sort((a, b) => rank(a.code) - rank(b.code) || a.name.localeCompare(b.name, S.lang));
  });
  // Exact code, then the beginning of a word, then any part of a name. Several words may come in any order.
  const n = fold(q.trim()), one = (f: string[], w: string) => (f[0] === w ? 3 : f.some((x) => (' ' + x.replace(/[-()]/g, ' ')).indexOf(' ' + w) >= 0) ? 2 : f.some((x) => x.indexOf(w) >= 0) ? 1 : 0);
  const score = (f: string[]) => (!n ? 1 : f[0] === n ? 3 : Math.min.apply(null, n.split(/\s+/).map((w) => one(f, w))));
  const hits = all.map((x, k) => ({ ...x, k, s: score(x.find) })).filter((x) => x.s).sort((a, b) => b.s - a.s || a.k - b.k);
  // The menu leaves first (see Dialog), then the page changes
  const pick = (code: string) => { close(); setLang(code, true, calm() ? 0 : sheet() ? 290 : 180); };
  useEffect(() => { const e = box.current && box.current.querySelector('[aria-selected=true]'); if (e) e.scrollIntoView({ block: 'nearest' }); }, [i, q]);
  const move = (e: KeyboardEvent, to: number) => { e.preventDefault(); setI(Math.max(0, Math.min(hits.length - 1, to))); };
  // A phone would cover half of the list with its keyboard, so there the field waits for a tap.
  return <Dialog title={t('appLanguage')} menu={at}>
    <div class="find"><input type="text" data-focus={sheet() ? undefined : ''} class="big-input" role="combobox" aria-expanded={hits.length > 0} aria-controls="langs" aria-activedescendant={hits[i] ? 'lang-' + hits[i].code : undefined} aria-label={t('search')} dir="auto" autocomplete="off" autocapitalize="off" spellcheck={false} placeholder={t('search') + '…'} value={q}
      onInput={(e) => { setQ(e.currentTarget.value); setI(0); }} onKeyDown={(e) => { if (e.key === 'ArrowDown') move(e, i + 1); else if (e.key === 'ArrowUp') move(e, i - 1); else if (e.key === 'Enter' && hits[i]) { e.preventDefault(); pick(hits[i].code); } }} /></div>
    {hits.length > 0 && <div class="cmds" id="langs" role="listbox" aria-label={t('appLanguage')} ref={box}>{hits.map((x, k) => <div role="option" id={'lang-' + x.code} key={x.code} aria-selected={k === i} aria-current={x.code === S.lang ? 'true' : undefined} class={!n && x.top && hits[k + 1] && !hits[k + 1].top ? 'last' : ''} onClick={() => pick(x.code)} onMouseMove={() => k !== i && setI(k)}>
      <span lang={x.code} dir="auto">{x.name}</span>{x.local && <small dir="auto">{x.local}</small>}{x.code === S.lang && <Icon n="check" />}</div>)}</div>}
    <p class="muted none" role="status">{hits.length ? '' : t('nothingFound')}</p>
  </Dialog>;
}
