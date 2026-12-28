// The pages about the app: about, privacy, terms, cookies and help. The words are in src/docs.
// The same code draws them as plain HTML (pages/, React) and inside the app (Preact), so there are no hooks here.
export const DOCS = ['about', 'privacy', 'terms', 'cookies', 'help'];
export const isDoc = (name: string) => DOCS.indexOf(name) >= 0;
/** Pages for people who come from a search. They are plain HTML without the app and exist only in the languages of src/guides. */
export const GUIDES = ['open-jwlibrary-file', 'merge-jw-library-backups', 'restore-deleted-notes', 'export-notes', 'share-notes'];
export const isGuide = (name: string) => GUIDES.indexOf(name) >= 0;
/** The title for the browser tab and for search results, which cut titles after about 65 characters. The plain pages and the app show the same one. */
export function pageTitle(name: string, say: (key: string) => string, guide?: string) {
  const app = say('app'), kind = app + ': ' + say('appKind'), fit = (long: string, short: string) => (long.length > 65 ? short : long);
  return guide ? fit(guide + ' – ' + app, guide) : name ? say(name) + ' – ' + kind : fit(app + ': ' + say('heroTitle'), kind);
}
/** The description for search results, which cut it after about 165 characters: as many whole sentences as fit, or the part before the colon. */
export function shortText(text: string, max = 165) {
  if (text.length <= max) return text;
  let out = '';
  for (const s of text.split(/([.!?।۔])\s+/).reduce((l: string[], x, i) => { if (i % 2) l[l.length - 1] += x; else l.push(x); return l; }, [])) { if ((out + ' ' + s).length > max) break; out += (out && ' ') + s; }
  const colon = text.search(/\s?:\s/);
  return out || (colon > 0 && colon < max ? text.slice(0, colon) + (/[।۔]$/.exec(text) || ['.'])[0] : text.slice(0, text.lastIndexOf(' ', max)));
}
/** Changes together with the text of the privacy, terms and cookies pages. */
export const UPDATED = '2026-12-27';
const DATED = ['privacy', 'terms', 'cookies'];
const OUT: { [k: string]: string } = { github: 'https://github.com/tillrd/LibKit', license: 'https://www.gnu.org/licenses/gpl-3.0.html', vercel: 'https://vercel.com/legal/privacy-policy', analytics: 'https://vercel.com/docs/analytics/privacy-policy' };

/** Lines starting with "- " and "1. " make lists. Inside a line: **bold**, [link](target) and {name of a button}. The target "mail" makes the button that shows the address (mail.tsx). */
export interface Part { id: string; h: string; c: string[]; qa?: [string, string[]][]; rows?: string[][]; add?: string }
export interface Doc { lead: string; brief: string[]; parts: Part[] }
export type Docs = { ui: { [k: string]: string } } & { [name: string]: Doc };
/** The heading of the list of guides, then address and title of each. */
export interface GuideList { h: string; list: [string, string][] }
/** Questions for the start page: part of the help page and number in it. */
const ASKED: [string, number][] = [['files', 0], ['files', 2], ['devices', 0], ['devices', 2]];
interface Props {
  name: string; docs: Docs; lang: string;
  /** Words of the interface. */ say: (key: string) => string;
  url: (name: string) => string;
  /** Working parts that only the app has. */ add?: { [k: string]: any };
  search?: any; q?: string; more?: any;
}

const fill = (s: string, say: Props['say']) => s.replace(/\{(\w+)\}/g, (_, k) => say(k));
const updated = (lang: string) => new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(UPDATED + 'T00:00:00Z'));

/** Turns the marks in the texts into elements. */
function writer(say: Props['say'], url: Props['url']) {
  const link = (to: string, text: any, key?: any) => (to === 'mail' ? <button key={key} type="button" className="btn" data-mail="">{text}</button> : OUT[to] ? <a key={key} href={OUT[to]} target="_blank" rel="noopener noreferrer">{text}</a> : <a key={key} href={url(to)} data-doc={to}>{text}</a>);
  const line = (s: string) => fill(s, say).split(/(\*\*.+?\*\*|\[.+?\]\(\w+\))/).map((x, i) => {
    const a = /^\[(.+)\]\((\w+)\)$/.exec(x);
    return a ? link(a[2], a[1], i) : x.slice(0, 2) === '**' ? <b key={i}>{x.slice(2, -2)}</b> : x;
  });
  const text = (c: string[]) => {
    const out: any[] = [];
    for (let i = 0; i < c.length; i++) {
      const kind = /^- /.test(c[i]) ? 'ul' : /^\d+\. /.test(c[i]) ? 'ol' : '';
      if (!kind) { out.push(<p key={i}>{line(c[i])}</p>); continue; }
      const items: any[] = [], mine = kind === 'ul' ? /^- / : /^\d+\. /, at = i;
      for (; i < c.length && mine.test(c[i]); i++) items.push(<li key={i}>{line(c[i].replace(mine, ''))}</li>);
      i--; out.push(kind === 'ul' ? <ul className="points" key={at}>{items}</ul> : <ol className="steps" key={at}>{items}</ol>);
    }
    return out;
  };
  return { line, text };
}
const Question = ({ q, open, children }: { q: string; open?: boolean; children: any }) => <details open={open}><summary>{q}</summary><div className="answer">{children}</div></details>;

export const GuideLinks = ({ guides, lang, skip }: { guides: GuideList; lang: string; skip?: string }) => <section className="docs"><h2>{guides.h}</h2><ul className="rows links">{guides.list.filter((x) => x[0] !== skip).map(([to, title]) => <li key={to}><a className="hit grow" href={(lang === 'en' ? '/' : `/${lang}/`) + to}><b>{title}</b></a></li>)}</ul></section>;

/** How the app works, below the button of the start page. The words come from the help page. Nothing here repeats the lines above it or the guides below it. */
export function Intro({ docs, lang, say, url }: Pick<Props, 'docs' | 'lang' | 'say' | 'url'>) {
  const { text } = writer(say, url), part = (id: string) => docs.help.parts.filter((p) => p.id === id)[0], guides = (docs as any).guides as GuideList | undefined;
  // The third step ends with a sentence that is also in the list above. Thai has no full stops, so there the sentence itself is looked for.
  const steps = part('start').c.map((x, i) => (i === 2 ? x.replace(/^(3\. .+?[.。।۔]).+$/, '$1').split(' ' + say('fact3'))[0] : x));
  return <div className="doc welcome">
    <section><h2>{part('start').h}</h2>{text(steps)}</section>
    <section><h2>{say('help')}</h2>{ASKED.filter((x) => !guides || x[0] !== 'devices').map(([id, n]) => { const x = part(id).qa![n]; return <Question key={x[0]} q={x[0]}>{text(x[1])}</Question>; })}</section>
    {guides && <GuideLinks guides={guides} lang={lang} />}
  </div>;
}

export function DocBody({ name, docs, lang, say, url, add = {}, search, q = '', more }: Props) {
  const d = docs[name], ui = docs.ui, dated = DATED.indexOf(name) >= 0, need = q.trim().toLowerCase(), { line, text } = writer(say, url);
  const fits = (x: [string, string[]]) => fill(x[0] + ' ' + x[1].join(' '), say).toLowerCase().indexOf(need) >= 0;
  const parts = need ? d.parts.map((p) => ({ ...p, qa: (p.qa || []).filter(fits) })).filter((p) => p.qa.length) : d.parts;
  const keys = <dl className="keys">{[['Ctrl/⌘ K', 'commands'], ['Ctrl/⌘ S', 'export'], ['Ctrl/⌘ Z', 'undo'], ['Ctrl/⌘ ⇧ Z', 'redo'], ['/', 'search']].map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{say(v)}</dd></div>)}</dl>;
  return <div className="doc">
    {dated && <p className="date"><time dateTime={UPDATED}>{ui.updated.replace('{date}', updated(lang))}</time></p>}
    <p className="lead">{line(d.lead)}</p>
    {dated && lang !== 'en' && <p className="date">{ui.prevails}</p>}
    {d.brief.length > 0 && <section className="brief"><h2>{ui.brief}</h2><ul className="points">{d.brief.map((x, i) => <li key={i}>{line(x)}</li>)}</ul></section>}
    {search}
    {!need && d.parts.length > 4 && <nav className="toc" aria-label={ui.contents}><h2>{ui.contents}</h2><ul>{d.parts.map((p) => <li key={p.id}><a href={'#' + p.id}>{p.h}</a></li>)}</ul></nav>}
    {need && <p className="sr" role="status">{parts.length ? '' : ui.nothing}</p>}
    {need && !parts.length && <p className="muted" aria-hidden="true">{ui.nothing}</p>}
    {parts.map((p) => <section key={p.id}>
      <h2 id={p.id} tabIndex={-1}>{fill(p.h, say)}</h2>
      {!need && text(p.c)}
      {p.qa && p.qa.map(([a, b]) => <Question key={(need ? 'found ' : '') + a} open={need ? true : undefined} q={a}>{text(b)}</Question>)}
      {!need && p.rows && p.rows.map((r) => <div className="stored" key={r[0]}><h3>{r[0]}</h3><p>{r[1]}</p><dl><div><dt>{ui.keep}</dt><dd>{r[2]}</dd></div><div><dt>{ui.tech}</dt><dd><code dir="ltr" {...({ translate: 'no' } as any)}>{r[3]}</code></dd></div></dl></div>)}
      {!need && p.add && (p.add === 'keys' ? keys : add[p.add])}
    </section>)}
    {more}
    <section className="docs"><h2>{ui.documents}</h2><ul className="rows links">{DOCS.filter((x) => x !== name).map((x) => <li key={x}><a className="hit grow" href={url(x)} data-doc={x}><b>{say(x)}</b></a></li>)}</ul></section>
  </div>;
}
