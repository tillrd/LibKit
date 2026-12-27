import Document, { Html, Head, Main, type DocumentContext, type DocumentInitialProps } from 'next/document';
import { readFileSync } from 'node:fs';
import { isDoc, isGuide } from '../src/ui/doc';

// Development only: reloads the page after scripts/dev.mjs has rebuilt the editor.
// The version comes from the server, so a rebuild during page load is noticed too.
const version = () => { try { return JSON.parse(readFileSync('public/engine/version.json', 'utf8')).version; } catch { return ''; } };
const reload = () => `(function () {
  var seen = ${JSON.stringify(version())};
  setInterval(function () {
    fetch('/engine/version.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (v) {
      if (seen !== v.version) { seen = v.version; location.reload(); }
    }).catch(function () {});
  }, 700);
})();`;

// The pages are plain HTML. The editor is a separate bundle that also runs on browsers Next.js no longer supports.
export default class Doc extends Document<{ lang: string; missing: boolean; guide: boolean }> {
  static async getInitialProps(ctx: DocumentContext): Promise<DocumentInitialProps & { lang: string; missing: boolean; guide: boolean }> {
    const p = await Document.getInitialProps(ctx), path = ([] as string[]).concat((ctx.query && ctx.query.path) || []);
    return { ...p, lang: path.filter((x) => !isDoc(x) && !isGuide(x))[0] || '', missing: ctx.pathname === '/404', guide: path.some(isGuide) };
  }
  render() {
    const l = this.props.lang, t = JSON.parse(readFileSync(`src/i18n/${l || 'en'}.json`, 'utf8')), missing = this.props.missing, plain = missing || this.props.guide;
    // The development <Head> hides the page until the Next.js client starts, and these pages do not use that client.
    const dev = process.env.NODE_ENV === 'development', Top = dev ? 'head' : Head;
    return (
      <Html lang={l || 'en'} dir={/^(ar|he|ur)/.test(l) ? 'rtl' : 'ltr'} data-page={l} data-plain={plain ? '' : undefined} data-count={process.env.VERCEL_ENV === 'production' && !missing ? '' : undefined}>
        <Top>
          {dev ? this.props.head : null}
          <meta name="theme-color" content="#f6f7f9" />
          <meta name="referrer" content="no-referrer" />
          <meta name="format-detection" content="telephone=no,date=no,address=no" />
          <meta name="apple-mobile-web-app-capable" content="yes" />
          <meta name="apple-mobile-web-app-title" content="LibKit" />
          <link rel="manifest" href="/manifest.webmanifest" />
          <link rel="icon" href="/icon.svg" type="image/svg+xml" />
          <link rel="alternate icon" href="/icon-192.png" />
          <link rel="apple-touch-icon" href="/icon-180.png" />
          <link rel="stylesheet" href="/engine/app.css" />
          <script src="/theme.js" />
        </Top>
        <body>
          <Main />
          {/* The question about statistics. public/theme.js shows it on the production site and loads the scripts of Vercel only after a yes.
              They are plain scripts, because the components of @vercel/analytics and @vercel/speed-insights need the Next.js client, which these pages do not load. */}
          {missing ? null : <section id="ask" aria-labelledby="ask-text"><a id="ask-text" href={(l && l !== 'en' ? '/' + l : '') + '/privacy'} data-doc="privacy" data-t="askCount">{t.askCount}</a><button type="button" data-t="refuse">{t.refuse}</button><button type="button" data-yes="" data-t="allow">{t.allow}</button></section>}
          <div id="print" />
          {/* The page for wrong addresses is plain text with a link: no editor, and wrong addresses are not counted. The guides need no editor either. */}
          {plain ? null : <script defer src="/engine/app.js" />}
          {dev ? <script dangerouslySetInnerHTML={{ __html: reload() }} /> : null}
        </body>
      </Html>
    );
  }
}
