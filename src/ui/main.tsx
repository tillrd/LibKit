import { render } from 'preact';
import { App, openFiles } from './app';
import { writeMail } from './mail';
import { follow, hashed, LANGS, local, matchLang, popped, readRoute, S, setLang, tap } from './state';

async function boot() {
  const page = document.documentElement.getAttribute('data-page') || '';
  const lang = local.get('lang', '') || (page && LANGS[page] ? page : matchLang(navigator.languages || [navigator.language]));
  await setLang(lang, false);
  readRoute();
  window.addEventListener('popstate', popped);
  window.addEventListener('hashchange', hashed);
  document.addEventListener('click', (e) => { const a = (e.target as Element).closest && (e.target as Element).closest('a[href^="#/"],a[data-doc]');
    if (!a || e.defaultPrevented) return;
    const link = !a.closest('nav,.brand'); tap(link);
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (follow(a.getAttribute('data-doc') || a.getAttribute('href')!.slice(2), link)) e.preventDefault();
  });
  document.addEventListener('click', (e) => { const el = e.target as Element; if (e.isTrusted && el.closest && el.closest('[data-mail]')) writeMail(); });
  document.addEventListener('touchstart', () => {}, { passive: true }); // Safari shows pressed buttons only when someone listens
  const root = document.getElementById('app')!;
  root.textContent = '';
  render(<App />, root);
  document.documentElement.setAttribute('data-ready', '');
  // Files opened with the installed app
  const lq = (window as any).launchQueue;
  if (lq) lq.setConsumer(async (p: any) => { if (p.files && p.files.length) openFiles(await Promise.all(p.files.map((f: any) => f.getFile()))); });
  const sw = navigator.serviceWorker;
  if (!sw || (location.protocol !== 'https:' && location.hostname !== 'localhost')) return;
  // A new version takes over at once, unless a file is open: then it waits for the next visit.
  let had = !!sw.controller;
  sw.addEventListener('controllerchange', () => { if (had && !S.info && !S.busy && !S.dialog) location.reload(); had = true; });
  sw.register('/sw.js').catch(() => {});
}
boot().catch(() => document.documentElement.setAttribute('data-ready', ''));
