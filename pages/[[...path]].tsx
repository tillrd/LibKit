import Head from 'next/head';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { DocBody, DOCS, GuideLinks, GUIDES, Intro, isDoc, isGuide, pageTitle, shortText, type Docs, type GuideList } from '../src/ui/doc';
import { facts } from '../src/facts';
import { Logo } from '../src/ui/logo';

export const config = { unstable_runtimeJS: false };
type Words = { [k: string]: string };
type Props = { t: Words; codes: string[]; lang: string; name: string; docs: Docs; site: string; guide: { title: string; description: string; start: string } | null };
const read = (l: string, kind = 'i18n') => JSON.parse(readFileSync(`src/${kind}/${l}.json`, 'utf8'));
const codes = () => readdirSync('src/i18n').map((f) => f.replace('.json', '')).sort();
const at = (l: string, name = '') => '/' + [l === 'en' ? '' : l, name].filter(Boolean).join('/');

const withGuides = () => codes().filter((l) => existsSync(`src/guides/${l}.json`));

// Every language has a start page and the pages about the app: /, /privacy, /ru, /ru/privacy. The guides exist in fewer languages.
export const getStaticPaths = () => ({ paths: codes().flatMap((l) => ['', ...DOCS, ...(withGuides().includes(l) ? GUIDES : [])].map((d) => ({ params: { path: at(l, d).split('/').filter(Boolean) } }))), fallback: false });
export const getStaticProps = ({ params }: { params: { path?: string[] } }) => {
  const path = params.path || [], own = (x: string) => isDoc(x) || isGuide(x), name = path.filter(own)[0] || '', lang = path.filter((x) => !own(x))[0] || 'en', d = read(lang), t: Words = {}, docs = read(lang, 'docs');
  const book = withGuides().includes(lang) ? read(lang, 'guides') : null, guides: GuideList | null = book && { h: book.ui.guides, list: GUIDES.map((g) => [g, book[g].title]) }, page = isGuide(name) ? book[name] : docs[name];
  // Only the words that this page shows
  const keys = ['app', 'appKind', 'heroTitle', 'heroText', 'openBackup', 'dropHere', 'pickMany', 'tryDemo', 'fact1', 'fact2', 'fact3', 'unofficial', 'back', 'commands', 'export', 'undo', 'redo', 'search', ...DOCS];
  for (const m of JSON.stringify(name ? page : docs.help).matchAll(/\{(\w+)\}/g)) keys.push(m[1]);
  for (const k of keys) t[k] = d[k];
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return { props: { t, codes: isGuide(name) ? withGuides() : codes(), lang, name, docs: { ui: docs.ui, ...(name ? { [name]: page } : { help: docs.help }), ...(guides && { guides }) } as any, site: host ? 'https://' + host : '', guide: isGuide(name) ? { title: page.title, description: page.description, start: book.ui.start } : null } };
};

export default function Start({ t, codes: all, lang, name, docs, site, guide }: Props) {
  const guides = (docs as any).guides as GuideList | undefined, heading = guide ? guide.title : name ? t[name] : t.heroTitle, say = (k: string) => t[k], title = pageTitle(name, say, guide ? guide.title : undefined);
  const about = shortText(guide ? guide.description : name ? docs[name].lead : t.heroText), address = site + at(lang, name), url = (x: string) => at(lang, x);
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={about} />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        {site ? <link rel="canonical" href={address} /> : null}
        {all.map((l) => <link key={l} rel="alternate" hrefLang={l} href={site + at(l, name)} />)}
        <link rel="alternate" hrefLang="x-default" href={site + at('en', name)} />
        <meta property="og:site_name" content={t.app} />
        <meta property="og:type" content={guide ? 'article' : 'website'} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={about} />
        <meta property="og:url" content={address} />
        <meta property="og:image" content={site + '/og.png'} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={t.app} />
        <meta name="twitter:card" content="summary_large_image" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: facts({ site, address, home: site + at(lang), lang, codes: all, name, heading, about, app: t.app, guide: !!guide, doc: name ? docs[name] : null, say }) }} />
      </Head>
      <div id="app">
        <div className="app bare" lang={lang}>
          <header className="top">{name ? <a className="brand" href={at(lang)}><Logo /><b>{t.app}</b></a> : <span className="brand"><Logo /><b>{t.app}</b></span>}</header>
          <main>{name ? <div className="scroll"><div className="page">
            <a className="btn ghost backto" href={at(lang)}>{t.back}</a>
            <h1>{heading}</h1>
            <DocBody name={name} docs={docs} lang={lang} say={say} url={url} more={guide && guides && <GuideLinks guides={guides} lang={lang} skip={name} />}
              search={guide ? <div><a className="btn main" href={at(lang)}>{guide.start}</a></div> : name === 'help' && <input type="search" className="find" disabled aria-label={docs.ui.find} placeholder={docs.ui.find} />} />
          </div></div> : <div className="scroll home"><div className="hero">
            <h1>{t.heroTitle}</h1><p>{t.heroText}</p>
            <div className="drop"><span className="btn main" aria-hidden="true">{t.openBackup}</span><p className="only-wide">{t.dropHere}</p><p>{t.pickMany}</p></div>
            {/* Keeps the place of the button that the app draws here. */}
            <p aria-hidden="true"><span className="text">{t.tryDemo}</span></p>
            <ul className="facts"><li>{t.fact1}</li><li>{t.fact2}</li><li>{t.fact3}</li></ul>
            <noscript><p className="error">JavaScript is required to open a backup in the browser.</p></noscript>
            <Intro docs={docs} lang={lang} say={say} url={url} />
          </div>
            <footer className="site"><div className="in">
              <div className="line"><b translate="no">{t.app}</b><nav aria-label={t.app}><ul>{DOCS.map((d) => <li key={d}><a href={at(lang, d)}>{t[d]}</a></li>)}<li><a href="https://github.com/tillrd/LibKit" target="_blank" rel="noopener noreferrer" translate="no">GitHub</a></li></ul></nav></div>
              <div className="line end"><p>{t.unofficial}</p><p className="by"><span dir="ltr" lang="en" translate="no"><a href="https://github.com/tillrd/LibKit" target="_blank" rel="noopener noreferrer">LibKit</a>by<a href="https://github.com/tillrd" target="_blank" rel="noopener noreferrer">@tillrd</a></span></p></div></div></footer>
          </div>}</main>
        </div>
      </div>
    </>
  );
}
