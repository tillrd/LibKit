// Runs before the first paint so that the page never flashes in the wrong theme or size.
(function () {
  var d = document.documentElement, m = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function apply() {
    var v = 'system';
    try { v = JSON.parse(localStorage.getItem('bs.theme')) || v; } catch (e) {}
    var p = {};
    try { p = JSON.parse(localStorage.getItem('bs.prefs')) || p; } catch (e) {}
    [['size', p.size === 'large' || p.size === 'huge' ? p.size : ''], ['dense', p.dense === true], ['still', p.still === true]].forEach(function (x) { if (x[1]) d.setAttribute('data-' + x[0], x[1]); else d.removeAttribute('data-' + x[0]); });
    var dark = v === 'dark' || (v === 'system' && m && m.matches);
    d.setAttribute('data-theme', dark ? 'dark' : 'light');
    var t = document.querySelector('meta[name=theme-color]');
    if (t) t.setAttribute('content', dark ? '#17191e' : '#f6f7f9');
  }
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  window.addEventListener('theme', apply);
  if (m) (m.addEventListener ? m.addEventListener('change', apply) : m.addListener(apply));
  // Asks for the words while the app itself is still loading. The choice of language is the same as in src/ui/main.tsx and matchLang.
  (function () {
    var links = document.querySelectorAll('link[hreflang]'), codes = [], mine = navigator.languages || [navigator.language], want = '', i;
    for (i = 0; i < links.length; i++) if (links[i].getAttribute('hreflang') !== 'x-default') codes.push(links[i].getAttribute('hreflang'));
    if (!codes.length || d.hasAttribute('data-plain')) return; // The guides have no app
    function find(raw) {
      var l = raw.toLowerCase(), hit = '', k;
      if (/^zh/.test(l)) return /hant|tw|hk|mo/.test(l) ? 'zh-Hant' : 'zh-Hans';
      if (/^(no|nn)/.test(l)) return 'nb';
      if (/^iw/.test(l)) return 'he';
      if (l === 'pt') return 'pt-BR';
      for (k = 0; k < codes.length; k++) if (codes[k].toLowerCase() === l) return codes[k];
      for (k = 0; k < codes.length; k++) if (codes[k].split('-')[0] === l.split('-')[0]) hit = codes[k];
      return hit;
    }
    try { want = JSON.parse(localStorage.getItem('bs.lang')) || ''; } catch (e) {}
    want = want || d.getAttribute('data-page') || '';
    for (i = 0; i < mine.length && !want; i++) want = find(mine[i]);
    function ask(file) {
      var e = document.createElement('link');
      e.rel = 'preload'; e.setAttribute('as', 'fetch'); e.crossOrigin = 'anonymous'; e.href = '/engine/' + file + '.json';
      document.head.appendChild(e);
    }
    ask('lang/en');
    if (codes.indexOf(want) < 0) want = 'en';
    if (want !== 'en') ask('lang/' + want);
    if (location.hash.slice(0, 2) !== '#/') ask('docs/' + want); // The long texts of the start page and the pages about the app
  })();
  // Visit counting and speed measurement get the plain page address only, without the part after #, and nothing at all when the person has turned it off.
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.si = window.si || function () { (window.siq = window.siq || []).push(arguments); };
  function plain(e) {
    try { if (localStorage.getItem('bs.nocount') === 'true') return null; } catch (x) {}
    return { type: e.type, url: e.url.split(/[?#]/)[0] };
  }
  window.va('beforeSend', plain);
  window.si('beforeSend', plain);
})();
