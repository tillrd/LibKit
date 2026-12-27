// Drives the built site in the installed Chrome with a clean temporary profile. Usage: npm run e2e [folder for screenshots]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const shots = process.argv[2] || '', PORT = +(process.env.PORT || 4199), URL0 = `http://localhost:${PORT}`;
if (shots) mkdirSync(shots, { recursive: true });
const server = spawn(process.execPath, ['scripts/serve.mjs', 'out', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => server.stdout.once('data', r));
const browser = await chromium.launch({ channel: 'chrome' });
const AXE = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const problems = [], done = [];
const SECTIONS = ['notes', 'marks', 'bookmarks', 'tags', 'fields', 'playlists', 'media', 'overview', 'merge', 'repair', 'changes', 'triage', 'similar', 'import', 'private', 'translate', 'scripts', 'expert', 'settings', 'help', 'about', 'privacy', 'terms', 'cookies', 'more'];

/** Keeps the real mail app closed: a mail link is written down in window.mails and cancelled. Chrome then skips its own question about unsaved changes, so it is asked here. */
const holdMail = () => {
  window.mails = [];
  window.navigation.addEventListener('navigate', (e) => {
    if (!/^mail[t]o:/.test(e.destination.url)) return;
    const leave = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(leave);
    window.mails.push({ to: e.destination.url.replace(/^\w+:/, ''), warns: leave.defaultPrevented }); e.preventDefault();
  });
};
async function page(opts = {}, lang = 'en-US') {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: lang, acceptDownloads: true, ...opts }); await c.addInitScript(holdMail); const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`console: ${m.text().slice(0, 300)}`); });
  p.on('pageerror', (e) => problems.push('page error: ' + e.message));
  p.on('request', (r) => { if (!r.url().startsWith(URL0) && !/^(blob:|data:)/.test(r.url())) problems.push('outside request: ' + r.url()); if (r.method() !== 'GET') problems.push('upload: ' + r.url()); });
  await p.goto(URL0); await p.waitForSelector('html[data-ready]');
  return p;
}
/** Sideways scrolling, clipped controls, small targets, missing names. */
const audit = (p, where, touch) => p.evaluate(({ where, touch }) => {
  const out = [], W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 1) out.push(`${where}: page is wider than the screen`);
  // Only the table of the expert screen may move sideways.
  for (const e of document.querySelectorAll('body *')) if (e.clientWidth && e.scrollWidth > e.clientWidth + 1 && !e.closest('.sr, .table') && /(auto|scroll)/.test(getComputedStyle(e).overflowX)) out.push(`${where}: scrolls sideways ${e.scrollWidth} > ${e.clientWidth}: ${e.outerHTML.slice(0, 110)}`);
  for (const e of document.querySelectorAll('.bulk .btn, .seg button, .chips.inset .chip')) if (e.scrollWidth > e.clientWidth + 1) out.push(`${where}: cut text "${e.textContent.slice(0, 40)}"`);
  for (const e of document.querySelectorAll('button,a[href],input,select,textarea,summary')) {
    const r = e.getBoundingClientRect(), st = getComputedStyle(e);
    if (!r.width || !r.height || st.visibility === 'hidden' || e.closest('.skip') || e.closest('.sr')) continue;
    let scroll = false; for (let x = e.parentElement; x; x = x.parentElement) if (/(auto|scroll)/.test(getComputedStyle(x).overflowX) && x.scrollWidth > x.clientWidth + 1) scroll = true;
    if (!scroll && (r.left < -1 || r.right > W + 1)) out.push(`${where}: outside the screen: ${e.outerHTML.slice(0, 110)}`);
    const label = e.closest('label'), box = label ? label.getBoundingClientRect() : r;
    if (touch && Math.min(box.width, box.height) < 34 && r.top >= 0 && r.bottom <= innerHeight) out.push(`${where}: small target ${Math.round(box.width)}x${Math.round(box.height)}: ${e.outerHTML.slice(0, 110)}`);
    const name = e.getAttribute('aria-label') || e.textContent.trim() || (label && label.textContent.trim()) || e.getAttribute('title') || e.tabIndex < 0;
    if (!name) out.push(`${where}: no name: ${e.outerHTML.slice(0, 110)}`);
  }
  const levels = [...(document.querySelector('.dialog') ? [] : document.querySelectorAll('h1,h2,h3'))].filter((h) => h.offsetParent).map((h) => +h.tagName[1]); levels.reduce((a, b) => { if (b > a + 1) out.push(`${where}: heading jump h${a} to h${b}`); return b; }, 0);
  // Text contrast
  const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number), seen = new Set();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const t = walk.currentNode, e = t.parentElement; if (!t.data.trim() || !e.offsetParent || e.closest(':disabled')) continue;
    let b = e, bg = [0, 0, 0, 0]; while (b) { const c = rgb(getComputedStyle(b).backgroundColor); if (c.length === 3 || c[3] > 0) { bg = c; break; } b = b.parentElement; }
    const s = getComputedStyle(e), x = lum(rgb(s.color).slice(0, 3)), y = lum(bg.slice(0, 3)), k = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05), key = s.color + bg;
    if (k < (parseFloat(s.fontSize) >= 24 ? 3 : 4.5) && !seen.has(key)) { seen.add(key); out.push(`${where}: contrast ${k.toFixed(2)} "${t.data.trim().slice(0, 30)}"`); }
  }
  return out;
}, { where, touch }).then((l) => problems.push(...l));
/** WCAG 2.2 A and AA rules of axe-core. */
const axe = async (p, where) => {
  await p.evaluate(AXE + ';0'); const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.impact}, ${x.nodes.length}): ${x.nodes[0].html.slice(0, 130)}`));
  problems.push(...v.map((x) => `axe ${where}: ${x}`));
};
/** Waits until the data has arrived and every movement has ended. */
const settle = async (p) => { await p.waitForTimeout(180); await still(p); };
const still = (p) => p.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => 0))).then(() => 0));
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null, running = [];
// Steps use separate browser contexts, so they run side by side.
const step = (name, f) => { if (!only || only.test(name)) running.push(run(name, f)); };
const run = async (name, f) => { try { await f(); done.push(name); } catch (e) { problems.push(`${name}: ${String(e.message).split('\n').slice(0, 14).join(' ')}`); } };
const demo = async (p) => { await p.locator('.hero .text').click(); await p.waitForSelector('.item'); };
const goto = async (p, s) => { await p.evaluate((h) => { location.hash = h; }, '#/' + s); await settle(p); };
/** Selects items on every screen that offers actions for them. The demo has no form answers, their actions are those of bookmarks. */
const auditPicked = async (p, where, touch) => {
  for (const s of ['notes', 'marks', 'bookmarks', 'tags']) {
    await goto(p, s); const c = p.locator(s === 'tags' ? '.rows .tick input' : '.item .tick input'), n = Math.min(2, await c.count()); assert.ok(n, `${where} ${s}: nothing to select`);
    for (let i = 0; i < n; i++) await c.nth(i).check(); await p.waitForSelector('.bulk'); await settle(p); await audit(p, `${where} ${s} selected`, touch); if (shots) await p.screenshot({ path: `${shots}/picked-${where}-${s}.png` });
    if (s === 'notes') for (const b of ['first', 'last']) { await p.locator('.bulk .btn')[b]().click(); await p.waitForSelector('.dialog'); await settle(p); await audit(p, `${where} ${b} action`, touch); if (shots) await p.screenshot({ path: `${shots}/picked-${where}-${b}.png` }); await p.keyboard.press('Escape'); await p.waitForFunction(() => !history.state.box); }
  }
};
const saveFile = async (p) => { await p.locator('.top .btn.main').click(); const b = p.locator('.dialog footer .btn.main:not([disabled])'); const [d] = await Promise.all([p.waitForEvent('download'), b.click()]); await b.click(); return d.path(); };

const SIZES = [[320, 568, 'light', 'en-US'], [375, 812, 'dark', 'ru-RU'], [768, 1024, 'light', 'ru-RU'], [812, 375, 'dark', 'en-US'], [1024, 768, 'dark', 'en-US'], [1440, 900, 'light', 'ru-RU'], [2560, 1440, 'light', 'en-US'], [375, 812, 'light', 'ar'], [1280, 800, 'dark', 'he-IL'], [360, 740, 'light', 'de-DE']];
for (let part = 0; part < 4; part++) step('screens, part ' + (part + 1), async () => {
  for (const [w, h, scheme, lang] of SIZES.filter((_, i) => i % 4 === part)) {
    const tag = `${w}-${lang.slice(0, 2)}-${scheme}`, touch = w < 1024, p = await page({ viewport: { width: w, height: h }, colorScheme: scheme, hasTouch: touch, isMobile: touch }, lang);
    if (shots) await p.screenshot({ path: `${shots}/${tag}-start.png` });
    await audit(p, tag + ' start', touch); await demo(p);
    for (const s of SECTIONS) { await goto(p, s); await audit(p, `${tag} ${s}`, touch); if (shots) await p.screenshot({ path: `${shots}/${tag}-${s}.png` }); }
    await goto(p, 'notes'); await p.locator('.item .hit').first().click(); await settle(p); await audit(p, tag + ' note', touch); if (shots) await p.screenshot({ path: `${shots}/${tag}-note.png` });
    await p.locator('.top .btn.main').click(); await p.waitForSelector('.dialog .ok'); await audit(p, tag + ' export', touch); if (shots) await p.screenshot({ path: `${shots}/${tag}-export.png` });
    await p.context().close();
  }
});

step('footer and about', async () => {
  const p = await page({ viewport: { width: 375, height: 700 } }), by = p.locator('.site .by a');
  assert.deepEqual(await by.evaluateAll((l) => l.map((a) => [a.textContent, a.getAttribute('href')])), [['LibKit', 'https://github.com/tillrd/LibKit'], ['@tillrd', 'https://github.com/tillrd']]); assert.equal((await p.locator('.site .by').innerText()).replace(/\s+/g, ' ').trim(), 'LibKit by @tillrd'); assert.equal(await p.locator('.site nav a[href="https://github.com/tillrd/LibKit"]').innerText(), 'GitHub'); assert.match(await p.locator('.site').innerText(), /open-source tool[^]*not affiliated/);
await p.locator('.site a[href="/terms"]').click(); await p.waitForURL('**/terms'); await settle(p); assert.equal(await p.locator('h1').innerText(), 'Terms');
  await axe(p, 'terms'); await p.locator('.backto').click(); await p.waitForSelector('.site'); await settle(p); await axe(p, 'footer'); await p.context().close();
  for (const [w, h] of [[320, 700], [375, 700], [1280, 1400]]) {
    const q = await page({ viewport: { width: w, height: h } }); await q.waitForSelector('.site nav a'); await settle(q);
    const r = await q.evaluate(() => { const s = document.querySelector('.scroll'); s.scrollTop = s.scrollHeight; const b = document.querySelector('.site').getBoundingClientRect(), o = s.getBoundingClientRect(); return { left: b.left - o.left, right: b.right - o.left - s.clientWidth, bottom: b.bottom - o.bottom, over: s.scrollWidth - s.clientWidth }; });
    for (const k of Object.keys(r)) assert.ok(Math.abs(r[k]) <= 1, `${w} footer ${k}: ${r[k]}`);
    await q.context().close();
  }
});

step('the logo is on every page', async () => {
  const logo = (p) => p.evaluate(() => { const s = document.querySelector('.brand svg'); if (!s) return 'missing'; const r = s.getBoundingClientRect(), c = getComputedStyle(s), cut = s.closest('.brand').getBoundingClientRect(); return r.width >= 21 && r.height >= 21 && r.left >= 0 && r.right <= innerWidth && r.left >= cut.left - 1 && r.right <= cut.right + 1 && c.visibility === 'visible' && +c.opacity === 1 ? 'ok' : `${r.width}x${r.height} at ${r.left}`; });
  // Without scripts the page is what a visitor sees before the app has loaded
  for (const js of [false, true]) {
    const c = await browser.newContext({ javaScriptEnabled: js, viewport: { width: 320, height: 700 } }), p = await c.newPage();
    for (const path of ['/', '/ru', '/ar', '/about', '/privacy', '/terms', '/cookies', '/help', '/merge-jw-library-backups', '/ru/export-notes', '/no-such-page']) { await p.goto(URL0 + path); assert.equal(await logo(p), 'ok', `${path}, scripts: ${js}`); }
    await c.close();
  }
  await Promise.all([320, 390, 600, 1280].map(async (w) => {
    const p = await page({ viewport: { width: w, height: 760 } }); await demo(p); await settle(p);
    for (const r of ['notes', 'marks', 'bookmarks', 'tags', 'inputs', 'playlists', 'media', 'stats', 'merge', 'repair', 'changes', 'more', 'settings', 'about', 'privacy', 'terms', 'cookies', 'help']) { await goto(p, r); assert.equal(await logo(p), 'ok', `${w} ${r}`); }
    await p.context().close();
  }));
});
step('titles and descriptions for search results', async () => {
  const c = await browser.newContext({ javaScriptEnabled: false }), p = await c.newPage(), seen = {};
  const langs = await (async () => { await p.goto(URL0 + '/'); return p.locator('link[hreflang]:not([hreflang=x-default])').evaluateAll((l) => l.map((x) => x.hreflang)); })();
  for (const l of langs) for (const name of ['', 'about', 'privacy', 'terms', 'cookies', 'help']) {
    const path = '/' + [l === 'en' ? '' : l, name].filter(Boolean).join('/'), html = await (await c.request.get(URL0 + path)).text(), title = /<title[^>]*>([^<]+)/.exec(html)[1], about = /<meta name="description" content="([^"]+)/.exec(html)[1];
    assert.ok(title.includes('JW Library') && title.length <= 90 && about.length <= 165 && about.length > 20, `${path}: ${title} | ${about}`); assert.ok(!seen[title], `${path} and ${seen[title]}: ${title}`); seen[title] = path;
  }
  // The app shows the same title as the plain page
  const q = await page(); for (const path of ['/', '/help']) { await p.goto(URL0 + path); await q.goto(URL0 + path); await q.waitForSelector('html[data-ready]'); await settle(q); assert.equal(await q.title(), await p.title(), path); }
  await q.context().close(); await c.close();
});
step('start page text and guides', async () => {
  for (const [lang, start, guide] of [['en-US', '/', '/merge-jw-library-backups'], ['ru-RU', '/ru', '/ru/merge-jw-library-backups'], ['de-DE', '/de', '/de/merge-jw-library-backups'], ['fr-FR', '/fr', '/fr/export-notes']]) for (const w of [320, 1280]) {
    const p = await page({ viewport: { width: w, height: 800 }, hasTouch: w < 768, isMobile: w < 768 }, lang), tag = `${lang} ${w}`;
    await p.goto(URL0 + start); await p.waitForSelector('.welcome .links'); await settle(p);
    assert.match(await p.title(), /^LibKit: ./); assert.equal(await p.locator('.welcome details').count(), 2); assert.equal(await p.locator('.welcome .links a').count(), 5);
    assert.doesNotMatch(await p.locator('.welcome').innerText(), /[{}]|undefined/); await audit(p, tag + ' start text', w < 768); if (w > 768) await axe(p, tag + ' start text');
    await p.locator(`.welcome a[href="${guide}"]`).click(); await p.waitForURL('**' + guide); await p.waitForSelector('.doc .steps'); await settle(p);
    assert.equal(await p.locator('script[src="/engine/app.js"]').count(), 0); assert.doesNotMatch(await p.locator('.page').innerText(), /[{}]|undefined/);
    assert.equal(JSON.parse(await p.locator('script[type="application/ld+json"]').textContent())['@graph'].length, 4);
    await audit(p, tag + ' guide', w < 768); await axe(p, tag + ' guide'); if (shots) await p.screenshot({ path: `${shots}/guide-${lang}-${w}.png`, fullPage: true });
    await p.locator('.doc .btn.main').click(); await p.waitForSelector('html[data-ready]'); await p.waitForSelector('.hero .btn.main'); await p.context().close();
  }
});

step('settings: only with a file open, erasing also without one', async () => {
  for (const w of [375, 1280]) {
    const p = await page({ viewport: { width: w, height: 800 } }), gear = p.locator('.top [aria-label="Settings"]'); await p.waitForSelector('.top [aria-label="Help"]'); assert.equal(await gear.count(), 0);
    await p.evaluate(() => localStorage.setItem('bs.theme', '"dark"')); await p.goto(URL0 + '/cookies'); const b = p.locator('.doc .btn.danger'); await b.waitFor(); await settle(p); assert.equal(await gear.count(), 0);
    if (shots) { await b.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${shots}/erase-${w}.png` }); }
    await b.click(); await p.waitForSelector('.dialog'); await p.keyboard.press('Escape'); await p.waitForFunction(() => !history.state.box); assert.equal(await p.evaluate(() => localStorage.getItem('bs.theme')), '"dark"');
    await b.click(); await p.locator('[role=dialog] .btn.danger').click(); await p.waitForSelector('.hero'); await p.waitForSelector('html[data-ready]'); await settle(p); assert.equal(await p.evaluate(() => localStorage.getItem('bs.theme')), null);
    if (shots) await p.screenshot({ path: `${shots}/top-${w}.png` });
    await demo(p); assert.equal(await gear.count(), 0); if (w < 768) await goto(p, 'more'); await p.locator(w < 768 ? '.links a[href="#/settings"]' : '.side a[href="#/settings"]').click(); await p.waitForSelector('input[name=theme]'); await p.context().close();
  }
});

step('e-mail address: only after a real click', async () => {
  const shown = /[\w.+-]+@[\w-]+\.[a-z]{2,}|mail[t]o:/i, html = (p) => p.evaluate(() => document.documentElement.outerHTML);
  const p = await page({ viewport: { width: 375, height: 700 }, permissions: ['clipboard-read', 'clipboard-write'] });
  for (const [path, box] of [['/help', '.doc']]) {
    await p.goto(URL0 + path); const b = p.locator(box + ' [data-mail]'); await b.waitFor(); await settle(p); assert.equal(await b.count(), 1, path); assert.doesNotMatch(await html(p), shown, path);
    // A script that presses every button gets nothing
    await p.evaluate(() => document.querySelectorAll('[data-mail]').forEach((x) => x.click())); assert.equal(await p.locator('.dialog').count(), 0); assert.deepEqual(await p.evaluate(() => window.mails), [], path); assert.doesNotMatch(await html(p), shown, path);
    await b.click(); await p.waitForSelector('.dialog .address'); await settle(p); const text = await p.locator('.address').innerText(); assert.match(text, /^[a-z]+@[a-z]+\.com$/); assert.deepEqual(await p.evaluate(() => window.mails), [{ to: text, warns: false }], path);
    { await audit(p, 'mail'); await axe(p, 'mail'); if (shots) await p.screenshot({ path: `${shots}/mail.png` }); await p.locator('.dialog footer .btn').click(); await p.waitForSelector('.toast'); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), text); }
    await p.keyboard.press('Escape'); await p.waitForFunction(() => !history.state.box); await settle(p); assert.doesNotMatch(await html(p), shown, path + ' closed');
    if (shots) { await b.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${shots}/mail-${path.slice(1) || 'start'}.png` }); }
  }
  // The help page is the only place that offers it
  for (const path of ['/', '/about', '/privacy', '/terms', '/cookies']) { await p.goto(URL0 + path); await p.waitForSelector('html[data-ready]'); await settle(p); assert.equal(await p.locator('[data-mail]').count(), 0, path); }
  await p.context().close();
  // With unsaved changes the mail app opens without a warning about leaving, a real reload still warns
  const u = await page(), warned = []; u.on('dialog', (d) => { warned.push(d.type()); d.accept(); });
  await demo(u); await u.locator('.item .tick input').first().check(); await u.locator('.bulk .btn').first().click(); await u.fill('.dialog input[name=tag]', 'Mail'); await u.locator('.dialog .btn.main').click(); await u.waitForSelector('.top .btn.main .badge');
  await goto(u, 'help'); await u.locator('.doc [data-mail]').click(); await u.waitForSelector('.address'); assert.deepEqual(await u.evaluate(() => window.mails.map((x) => x.warns)), [false]); await u.waitForTimeout(1200); assert.deepEqual(warned, []); await u.reload(); assert.deepEqual(warned, ['beforeunload']); await u.context().close();
  // Without JavaScript there is no dead button, the profile link stays
  const c = await browser.newContext({ javaScriptEnabled: false }), n = await c.newPage(); await n.goto(URL0 + '/help'); assert.equal(await n.locator('[data-mail]').isVisible(), false); assert.ok(await n.locator('.doc a[href="https://github.com/tillrd"]').isVisible()); await c.close();
});

step('pages about the app: own addresses, soft movement, the file stays open', async () => {
  const path = (p, x) => p.waitForFunction((x) => location.pathname + location.hash === x, x);
  for (const w of [390, 1280]) {
    const p = await page({ viewport: { width: w, height: 800 } }, 'ru-RU');
    await p.evaluate(() => { window.moves = []; const a = Element.prototype.animate; Element.prototype.animate = function (f, o) { window.moves.push(this.className + ' ' + JSON.stringify(f)); return a.call(this, f, o); }; window.same = true; });
    const moved = async (sign) => { const l = await p.evaluate(() => window.moves.splice(0)); assert.ok(l.some((x) => x.startsWith('scroll') && x.includes(`translateX(${sign}32px)`)), `${w} moves ${sign}: ${l}`); };
    for (const d of ['about', 'privacy', 'terms', 'cookies', 'help']) {
      await p.locator(`.site a[data-doc=${d}]`).click(); await path(p, '/ru/' + d); await p.waitForSelector('.doc'); await moved(''); await settle(p); assert.equal(await p.locator('h1').count(), 1); assert.match(await p.title(), / – LibKit: .*JW Library/);
      await p.locator('.backto').click(); await p.waitForSelector('.hero'); await moved('-'); await settle(p);
    }
    // Contents of a page and the browser's own step back
    await p.locator('.site a[data-doc=privacy]').click(); await p.waitForSelector('.toc'); await settle(p); await p.locator('.toc a[href="#rights"]').click(); await path(p, '/ru/privacy#rights'); await p.waitForTimeout(900);
    assert.ok(await p.evaluate(() => { const r = document.getElementById('rights').getBoundingClientRect(); return r.top >= 0 && r.top < 200; }), 'the part is at the top');
    await p.locator('#rights ~ ul a[data-doc=cookies]').click(); await path(p, '/ru/cookies'); await p.goBack(); await path(p, '/ru/privacy#rights'); await p.goBack(); await p.waitForSelector('.hero'); await p.goForward(); await p.waitForSelector('.doc');
    await p.locator('.brand').click(); await p.waitForSelector('.hero'); await settle(p);
    // With a file open
    await demo(p); const go = w < 768 ? async (d) => { await goto(p, 'more'); await p.locator(`.links a[data-doc=${d}]`).click(); } : async (d) => { await p.locator(`.side a[data-doc=${d}]`).click(); };
    await go('help'); await path(p, '/ru/help'); await p.fill('.find', 'word'); await p.waitForFunction(() => document.querySelectorAll('.doc details[open]').length === 1); await p.fill('.find', 'qqqq'); await p.waitForSelector('.doc .muted'); await p.fill('.find', '');
    await p.locator('.docs a[data-doc=terms]').click(); await path(p, '/ru/terms'); await goto(p, 'notes'); await p.waitForSelector('.item'); assert.equal(await p.evaluate(() => window.same), true, 'the page was not loaded again'); await p.context().close();
  }
  // Straight to an address, old addresses, another language
  const q = await page(); await q.goto(URL0 + '/privacy#visits'); await q.waitForSelector('.toc'); await settle(q); assert.ok(await q.evaluate(() => document.getElementById('visits').getBoundingClientRect().top < 200));
  await q.goto(URL0 + '/#/about/terms'); await path(q, '/terms'); await q.waitForSelector('.doc'); await q.goto(URL0 + '/de/cookies'); await q.waitForSelector('.stored'); assert.equal(await q.getAttribute('html', 'lang'), 'de');
  await q.locator('.brand').click(); await path(q, '/de#/'); await q.context().close();
  // Plain HTML holds the whole text
  const c = await browser.newContext({ javaScriptEnabled: false }), n = await c.newPage(); await n.goto(URL0 + '/ru/terms'); assert.equal(await n.locator('.doc section h2').count(), 12); assert.equal(await n.locator('link[hreflang=de]').getAttribute('href'), '/de/terms'); await c.close();
});

step('visits: nothing before a yes, the plain address after it, nothing after a change of mind', async () => {
  // Only the production site asks, so the mark that it carries is added here. The scripts of Vercel are replaced by empty ones.
  const site = async (opts = {}, signal = false) => {
    const c = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', ...opts }), p = await c.newPage(), loaded = []; p.setDefaultTimeout(8000);
    if (signal) await c.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }));
    await c.route((u) => !/\.\w+$/.test(u.pathname), async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace('<html ', '<html data-count="" ') }); });
    await c.route('**/_vercel/**', (r) => { loaded.push(new URL(r.request().url()).pathname); return r.fulfill({ contentType: 'text/javascript', body: '' }); });
    return { c, p, loaded, line: p.locator('#ask'), send: (q) => p.evaluate((q) => window[q].filter((x) => x[0] === 'beforeSend')[0][1]({ type: 'x', url: 'https://x.test/ru/privacy?a=1#/notes/5' }), q) };
  };
  const both = ['/_vercel/insights/script.js', '/_vercel/speed-insights/script.js'];
  const { c, p, loaded, line, send } = await site(); await p.goto(URL0); await p.waitForSelector('html[data-ready]');
  assert.ok(await line.isVisible()); assert.deepEqual(loaded, []); assert.equal(await send('vaq'), null); assert.equal(await send('siq'), null);
  await p.locator('.site a[data-doc=cookies]').click(); const off = p.locator('.doc .switch input'); assert.ok(await off.isChecked());
  await line.locator('[data-yes]').click(); await line.waitFor({ state: 'hidden' }); await p.waitForFunction(() => !document.querySelector('.doc .switch input').checked);
  for (const q of ['vaq', 'siq']) assert.deepEqual(await send(q), { type: 'x', url: 'https://x.test/ru/privacy' });
  await p.reload(); await p.waitForSelector('.doc .switch input'); assert.ok(!(await line.isVisible())); assert.deepEqual(loaded.sort(), [...both, ...both].sort());
  await off.check(); assert.equal(await send('vaq'), null); assert.equal(await send('siq'), null); loaded.length = 0;
  await p.reload(); await p.waitForSelector('.doc .switch input:checked'); assert.deepEqual(loaded, []); assert.ok(!(await line.isVisible())); assert.equal((await c.cookies()).length, 0);
  // Erasing everything erases the choice too
  await p.locator('.doc .btn.danger').click(); await p.locator('.dialog .btn.danger').click(); await line.waitFor(); assert.deepEqual(loaded, []); await c.close();
  // A guide has no app, and a no is remembered there too
  const g = await site(); await g.p.goto(URL0 + '/ru/export-notes'); assert.equal(await g.p.getAttribute('#ask a', 'href'), '/ru/privacy'); await g.line.locator('button').first().click(); await g.line.waitFor({ state: 'hidden' }); await g.p.reload(); assert.ok(!(await g.line.isVisible())); assert.deepEqual(g.loaded, []); await g.c.close();
  const s = await site({}, true); await s.p.goto(URL0); await s.p.waitForSelector('html[data-ready]'); assert.ok(!(await s.line.isVisible())); assert.deepEqual(s.loaded, []); await s.c.close();
  // Thin in every language, with nothing cut or covered
  const n = await site({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  for (const l of readdirSync('src/i18n').map((f) => f.slice(0, -5))) {
    await n.p.goto(`${URL0}/${l === 'en' ? '' : l}`); await n.p.waitForSelector('html[data-ready]'); await audit(n.p, l + ' question', true);
    const m = await n.p.evaluate(() => { const r = document.querySelector('#ask').getBoundingClientRect(), a = document.querySelector('#app').getBoundingClientRect(); return { high: r.height, end: r.bottom, gap: r.top - a.bottom }; });
    if (m.high > 44 || Math.abs(m.end - 740) > 1 || Math.abs(m.gap) > 1) problems.push(`${l}: question ${JSON.stringify(m)}`);
  }
  await n.p.goto(URL0); await n.p.waitForSelector('html[data-ready]'); await axe(n.p, 'question'); await n.c.close();
});

const LANGS = readdirSync('src/i18n').map((f) => f.slice(0, -5));
for (let part = 0; part < 4; part++) step('every language, part ' + (part + 1), async () => {
  const p = await page({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  for (const l of LANGS.filter((_, i) => i % 4 === part)) {
    await p.goto(`${URL0}/${l === 'en' ? '' : l}`); await p.waitForSelector('html[data-ready]'); assert.equal(await p.getAttribute('html', 'lang'), l); await audit(p, l + ' start', true); await demo(p);
    for (const s of ['notes', 'tags', 'overview', 'merge', 'triage', 'more', 'settings', 'about', 'privacy', 'terms', 'cookies', 'help']) {
      await goto(p, s); await audit(p, `${l} ${s}`, true);
      problems.push(...await p.evaluate((w) => [...document.querySelectorAll('.btn:not(.sq), .btn > span, h1:not(.sr), h2')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline').map((e) => `${w}: cut text "${e.textContent.slice(0, 40)}"`), `${l} ${s}`));
    }
    if (shots) { await goto(p, 'more'); await p.screenshot({ path: `${shots}/lang-${l}.png` }); }
    await auditPicked(p, l, true);
    await p.locator('.top .btn.main').click(); await p.waitForSelector('.dialog .ok'); await audit(p, l + ' export', true); await p.keyboard.press('Escape'); await p.waitForFunction(() => !history.state.box);
  }
  await p.context().close();
});

for (const [scheme, lang, width] of [['light', 'en-US', 1280], ['dark', 'ru-RU', 390]]) step(`accessibility rules, ${scheme}`, async () => {
  const p = await page({ colorScheme: scheme, reducedMotion: 'reduce', viewport: { width, height: 800 } }, lang); await axe(p, scheme + ' start'); await demo(p);
  for (const s of SECTIONS) { await goto(p, s); await axe(p, `${scheme} ${s}`); }
  await goto(p, 'notes'); await p.locator('.item .hit').first().click(); await settle(p); await axe(p, scheme + ' note'); await p.locator('.top .btn.main').click(); await p.waitForSelector('.dialog .ok'); await axe(p, scheme + ' export'); await p.context().close();
});

step('a file opens: the book shows up, never blocks, leaves nothing', async () => {
  for (const calm of [false, true]) {
    const p = await page({ viewport: { width: 390, height: 800 }, reducedMotion: calm ? 'reduce' : 'no-preference' });
    await p.evaluate(() => { window.books = 0; new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.className === 'opening') window.books++; }))).observe(document.body, { childList: true }); });
    const books = () => p.evaluate(() => [window.books, document.querySelectorAll('.opening').length]), files = p.locator('.drop input[type=file]');
    await files.setInputFiles({ name: 'broken.jwlibrary', mimeType: '', buffer: Buffer.from('nothing') }); await p.waitForSelector('.toast.bad'); await p.waitForTimeout(400); assert.deepEqual(await books(), [calm ? 0 : 1, 0]);
    await p.locator('.hero .text').click(); await p.waitForSelector('.item'); await p.locator('.item .hit').first().click(); await p.waitForSelector('.edit'); assert.deepEqual(await books(), [calm ? 0 : 2, 0], 'the first touch ends it');
    await p.reload(); await p.waitForSelector('html[data-ready]'); await demo(p); await p.waitForTimeout(1500); assert.equal(await p.locator('.opening').count(), 0); await p.context().close();
  }
});

step('movement: finished quickly, leaves nothing behind, off on request', async () => {
  for (const [lang, calm] of [['en-US', false], ['ar', false], ['en-US', true]]) {
    const p = await page({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, reducedMotion: calm ? 'reduce' : 'no-preference' }, lang), w = lang + (calm ? ' calm' : ''), rtl = lang === 'ar';
    await p.evaluate(() => { window.moves = []; const a = Element.prototype.animate; Element.prototype.animate = function (f, o) { window.moves.push([this.className, JSON.stringify(f), o.duration]); return a.call(this, f, o); }; });
    const moves = async (re) => { if (!calm) await p.waitForFunction((r) => window.moves.some((x) => new RegExp(r).test(x[0] + x[1])), re.source, { timeout: 3000 }).catch(() => {}); else await p.waitForTimeout(300); const l = await p.evaluate(() => window.moves.splice(0)); if (calm) assert.equal(l.length, 0, w); else { assert.ok(l.some((x) => re.test(x[0] + x[1])), `${w}: ${re} in ${JSON.stringify(l).slice(0, 300)}`); assert.ok(l.every((x) => x[2] <= 400)); } };
    const clean = async () => { await p.waitForTimeout(450); assert.equal(await p.evaluate(() => document.querySelectorAll('[inert]').length), 0, w); };
    await demo(p); await settle(p); await p.evaluate(() => { window.moves = []; });
    const all = await p.locator('.item').count(), title = await p.locator('.item b').nth(1).innerText();
    await p.locator('.item .hit').nth(1).click(); await moves(rtl ? /right.*translateX\(-100%/ : /right.*translateX\(100%/); await p.waitForSelector('.edit'); await settle(p);
    await p.locator('.detail-head .btn').first().click(); await moves(rtl ? /gone.*translateX\(-100%/ : /gone.*translateX\(100%/); await clean();
    await p.locator('.item input').nth(1).check(); await p.locator('.bulk .btn.danger').click(); await p.waitForFunction((n) => document.querySelectorAll('[data-i] .item').length === n, all - 1); await moves(/row.*translateY/); await clean(); assert.equal(await p.locator('.item').count(), all - 1);
    await p.locator('.toast .text').first().click(); await p.waitForFunction((n) => document.querySelectorAll('[data-i] .item').length === n, all); await moves(/opacity/); await clean(); assert.equal(await p.locator('.item b').nth(1).innerText(), title);
    await p.locator('.tabs a').last().click(); await p.waitForSelector('.page'); await p.locator('.links a[href="#/overview"]').click(); await p.waitForSelector('.tiles'); await moves(/translateX/); await p.waitForTimeout(800); assert.equal(await p.locator('.tiles b').first().innerText(), await p.evaluate((n) => new Intl.NumberFormat(document.documentElement.lang).format(n), all));
    // Pull the sheet: a little brings it back, a lot closes it
    await p.locator('.top .btn.main').click(); await p.waitForSelector('.dialog .ok'); await still(p); await p.evaluate(() => { window.moves = []; });
    const pull = (y) => p.evaluate(async (y) => { const h = document.querySelector('.dialog .head'), r = h.getBoundingClientRect(), f = (type, d) => h.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: h, clientX: 60, clientY: r.top + 10 + d })] })); f('touchstart', 0); await new Promise((r) => setTimeout(r, 200)); f('touchmove', y); f('touchend', y); }, y);
    await pull(40); assert.equal(await p.locator('[role=dialog]').count(), 1); await pull(200); await p.waitForFunction(() => !document.querySelector('[role=dialog]')); await moves(/translateY\(105%/); await clean(); assert.equal(await p.locator('.dialog').count(), 0);
    await p.context().close();
  }
});

step('the way back: origin, filters, places, dialogs', async () => {
  for (const [w, lang] of [[390, 'en-US'], [1280, 'en-US']]) {
    const small = w < 768, p = await page({ viewport: { width: w, height: 700 } }, lang), at = (h) => p.waitForFunction((x) => location.hash === x, h), title = (x) => p.waitForFunction((t) => document.title === t, x), back = p.locator('.backto:visible');
    await demo(p); await title('Notes – LibKit'); assert.equal(await back.count(), 0); assert.equal(await p.locator('h1:visible', { hasText: 'Notes' }).count(), 1);
    // A note opened from a highlight leads back to the highlight
    await goto(p, 'marks'); await p.locator('.item:has(.ic) .hit').first().click(); await p.waitForSelector('.edit'); const mark = await p.evaluate(() => location.hash);
    await p.locator('.right .btn', { hasText: 'Open note' }).click(); await p.waitForSelector('.edit .title'); assert.match(await back.innerText(), /Highlight/); await back.click(); await at(mark); await settle(p);
    if (small) { await back.click(); await at('#/marks'); await settle(p); } else assert.equal(await p.locator('.right .backto:visible').count(), 0);
    // A list and a page open where they were left
    await goto(p, 'marks'); await p.evaluate(() => { document.querySelector('.list').scrollTop = 900; }); await settle(p); await goto(p, 'tags'); await goto(p, 'marks'); await p.waitForFunction(() => document.querySelector('.list').scrollTop === 900); await p.waitForSelector('.item');
    // Statistics, a highlight list with a visible filter, one item, and back to the same spot
    await goto(p, 'overview'); const book = p.locator('.bible button:not([disabled])').first(); await book.scrollIntoViewIfNeeded(); await settle(p); await book.click(); await at('#/marks'); await title('Highlights – LibKit'); const chip = p.locator('.left .chip.big.on'); assert.equal(await chip.innerText(), 'Genesis'); assert.match(await back.innerText(), /Statistics/);
    await p.waitForFunction(() => document.querySelectorAll('.item').length === 2); await p.locator('.item .hit').first().click(); await p.waitForSelector('.edit'); await settle(p); if (small) { await back.click(); await at('#/marks'); await settle(p); }
    await chip.click(); await p.waitForFunction(() => document.querySelectorAll('.item').length > 5); assert.equal(await chip.count(), 0);
    await back.click(); await at('#/overview'); await p.waitForFunction(() => document.querySelector('.page').parentElement.scrollTop > 100);
    // The browser's back closes a dialog and keeps the page, also after a dialog that moved on
    await goto(p, 'tags'); await p.locator('.top .btn.main').click(); await p.waitForSelector('[role=dialog]'); await p.goBack(); await p.waitForFunction(() => !document.querySelector('[role=dialog]')); await at('#/tags');
    await p.locator('.top .btn.main').click(); await p.waitForSelector('[role=dialog]'); await p.keyboard.press('Escape'); await p.waitForFunction(() => !history.state.box); await p.goBack(); await at('#/overview');
    await goto(p, 'playlists'); await p.locator('.bar .btn').click(); await p.fill('.dialog input', 'New one'); await p.locator('.dialog .btn.main').click(); await p.waitForFunction(() => /^#\/playlists\/\d+$/.test(location.hash)); await p.goBack(); await at('#/playlists'); await settle(p); assert.equal(await p.locator('[role=dialog]').count(), 0);
    // Tools: one level up, own address of a script, own row in the side menu
    await goto(p, 'similar'); await title('Similar notes – LibKit'); if (small) { assert.match(await back.innerText(), /More/); await back.click(); await at('#/more'); await settle(p); assert.equal(await back.count(), 0); } else assert.equal(await p.locator('.side [aria-current=page]').innerText(), 'Similar notes');
    await goto(p, 'scripts'); await p.locator('.page .btn.main').click(); await p.fill('.dialog input', 'Tidy'); await p.locator('.dialog .btn.main').click(); await at('#/scripts/1'); await p.waitForSelector('h1:has-text("Tidy")'); await p.goBack(); await at('#/scripts'); await p.waitForSelector('.rows .hit');
    // Sorting continues with the same note
    await goto(p, 'triage'); await p.waitForSelector('.card h2'); await p.locator('.acts .btn.main').click(); await p.waitForFunction(() => /^2 /.test(document.querySelector('.page [role=status]').textContent)); await settle(p); const h = await p.locator('.card h2').innerText();
    await p.locator('.acts .btn[aria-label="Edit"]').click(); await p.waitForSelector('.edit .title'); await back.click(); await at('#/triage'); await p.waitForFunction((x) => document.querySelector('.card h2')?.textContent === x, h);
    await p.context().close();
  }
  const p = await page(); await goto(p, 'settings'); await p.waitForSelector('.page'); await p.locator('.backto').click(); await p.waitForSelector('.drop'); await p.waitForFunction(() => document.title.indexOf('LibKit: ') === 0); await p.context().close();
});

step('theme button: follows the device, switches, remembered, matches the settings', async () => {
  const p = await page({ colorScheme: 'dark' }), b = p.locator('.top .theme'), is = (v) => p.waitForFunction((v) => document.documentElement.getAttribute('data-theme') === v, v), label = (l) => p.waitForSelector(`.top .theme[aria-label="${l}"]`);
  await is('dark'); await label('Light theme'); await p.emulateMedia({ colorScheme: 'light' }); await is('light'); await label('Dark theme'); await p.emulateMedia({ colorScheme: 'dark' }); await is('dark');
  await goto(p, 'settings'); assert.ok(await p.locator('input[name=theme]').nth(0).isChecked());
  await b.click(); await is('light'); await label('Dark theme'); assert.ok(await p.locator('input[name=theme]').nth(1).isChecked()); assert.equal(await p.getAttribute('meta[name=theme-color]', 'content'), '#f6f7f9');
  await p.reload(); await p.waitForSelector('html[data-ready]'); await is('light'); await b.click(); await is('dark'); assert.equal(await p.getAttribute('meta[name=theme-color]', 'content'), '#17191e');
  // The change is animated, a second click during it counts, and less movement means at once
  await settle(p); await b.click(); await p.waitForFunction(() => document.getAnimations().some((a) => /view-transition/.test(a.effect.pseudoElement || ''))); await is('light'); await b.click(); await is('dark'); await b.click(); await is('light'); await settle(p); await label('Dark theme');
  await p.context().close();
  const q = await page({ colorScheme: 'dark', reducedMotion: 'reduce' }); assert.equal(await q.evaluate(() => { document.querySelector('.top .theme').click(); return document.documentElement.getAttribute('data-theme'); }), 'light'); await q.context().close();
  // Browsers without view transitions
  const o = await page({ colorScheme: 'dark' }); await o.evaluate(() => { document.startViewTransition = undefined; }); await o.locator('.top .theme').click(); await o.waitForSelector('html.fading[data-theme=light]'); await o.waitForSelector('html:not(.fading)'); await o.context().close();
});

step('language menu: search, keyboard, remembered, right to left, phone', async () => {
  const lang = (p) => p.getAttribute('html', 'lang'), becomes = (p, l) => p.waitForFunction((l) => document.documentElement.lang === l, l), menu = async (p) => { await p.locator('.top .lang').click(); await p.waitForSelector('[role=dialog]'); await settle(p); };
  const p = await page(); assert.match(await p.locator('.top .lang').innerText(), /English/); await menu(p); await axe(p, 'language menu'); await audit(p, 'language menu');
  assert.equal(await p.locator('.cmds [role=option]').count(), LANGS.length); assert.equal(await p.locator('.cmds [aria-current=true]').innerText(), 'English');
  for (const [q, code] of [['de', 'de'], ['German', 'de'], ['espan', 'es'], ['\u65e5\u672c', 'ja'], ['chinese tr', 'zh-Hant']]) { await p.fill('.find input', q); await p.waitForSelector(`.cmds [role=option]:first-child#lang-${code}[aria-selected=true]`); }
  await p.fill('.find input', 'qqqq'); await p.waitForSelector('.none:not(:empty)'); await axe(p, 'language menu, nothing found'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await settle(p); assert.equal(await lang(p), 'en');
  assert.ok(await p.evaluate(() => document.activeElement.matches('.top .lang')));
  await menu(p); await p.keyboard.type('port'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await becomes(p, 'pt-PT'); await p.reload(); await p.waitForSelector('html[data-ready]'); assert.equal(await lang(p), 'pt-PT');
  // The text being typed survives a change of language
  await demo(p); await p.locator('.item .hit').first().click(); await p.fill('.edit .title', 'Kept title'); await menu(p); await p.keyboard.type('arabic'); await p.keyboard.press('Enter'); await becomes(p, 'ar'); await settle(p); assert.equal(await p.getAttribute('html', 'dir'), 'rtl'); assert.equal(await p.inputValue('.edit .title'), 'Kept title');
  const under = () => p.evaluate(() => { const b = document.querySelector('.top .lang').getBoundingClientRect(), d = document.querySelector('.dialog').getBoundingClientRect(); return [Math.abs(d.left - b.left) < 2, Math.abs(d.right - b.right) < 2, d.top >= b.bottom && d.bottom <= innerHeight]; });
  await menu(p); assert.deepEqual(await under(), [true, false, true]); await p.locator('#lang-en').click(); await becomes(p, 'en'); await menu(p); await p.waitForSelector('.top .badge'); await settle(p); assert.deepEqual(await under(), [false, true, true]); await p.context().close();
  for (const [width, l] of [[320, 'ar'], [390, 'ru-RU']]) {
    const m = await page({ viewport: { width, height: 700 }, hasTouch: true, isMobile: true, colorScheme: 'dark' }, l); await demo(m); await menu(m); await audit(m, `language menu ${width}`, true); await axe(m, `language menu ${width}`);
    assert.ok(!(await m.evaluate(() => document.activeElement.matches('input')))); await m.locator('#lang-uk').click(); await becomes(m, 'uk'); await settle(m); assert.equal(await m.locator('.dialog').count(), 0); await m.context().close();
  }
});

step('change of language: smooth, the last choice wins, less movement, older browsers', async () => {
  const becomes = (p, l) => p.waitForFunction((l) => document.documentElement.lang === l, l), menu = async (p) => { await p.locator('.top .lang').click(); await p.waitForSelector('[role=dialog]'); await settle(p); };
  // Notes the state of the page at the moment the language changes
  const watch = (p) => p.evaluate(() => { new MutationObserver(() => { window.seen = { lang: document.documentElement.lang, soft: document.documentElement.classList.contains('retelling'), menu: !!document.querySelector('.dialog'), dim: +getComputedStyle(document.getElementById('app')).opacity }; }).observe(document.documentElement, { attributeFilter: ['lang'] }); });
  const p = await page(); await watch(p); await menu(p); await p.locator('#lang-ar').click();
  await p.waitForFunction(() => document.getAnimations().some((a) => /view-transition/.test(a.effect.pseudoElement || '') && a.effect.getTiming().duration === 350));
  assert.deepEqual(await p.evaluate(() => window.seen), { lang: 'ar', soft: true, menu: false, dim: 1 }); await p.waitForSelector('html[dir=rtl]:not(.retelling)');
  // The first choice loads slowly, the second one is made meanwhile and stays
  await p.evaluate(() => { const get = window.fetch, held = new Promise((r) => { window.free = r; }); window.fetch = async (u, o) => { if (!/de\.json$/.test(u)) return get(u, o); window.waits = true; await held; const a = await get(u, o); window.late = true; return a; }; });
  await menu(p); await p.locator('#lang-de').click(); await menu(p); await p.locator('#lang-fr').click(); await becomes(p, 'fr'); assert.ok(await p.evaluate(() => window.waits && !window.late)); await p.evaluate(() => window.free()); await p.waitForFunction(() => window.late); await p.waitForTimeout(400);
  assert.equal(await p.getAttribute('html', 'lang'), 'fr'); assert.equal(await p.evaluate(() => localStorage.getItem('bs.lang')), '"fr"'); await p.context().close();
  const q = await page({ reducedMotion: 'reduce' }); await watch(q); await menu(q); await q.locator('#lang-de').click(); await becomes(q, 'de'); assert.equal((await q.evaluate(() => window.seen)).soft, false); await q.context().close();
  const o = await page(); await o.evaluate(() => { document.startViewTransition = undefined; }); await watch(o); await menu(o); await o.locator('#lang-de').click(); await becomes(o, 'de'); assert.ok((await o.evaluate(() => window.seen)).dim < 0.1);
  await settle(o); assert.equal(await o.evaluate(() => getComputedStyle(document.getElementById('app')).opacity), '1'); await o.context().close();
});

step('edit, undo, export, reopen', async () => {
  const p = await page(); await demo(p); await p.locator('.item .hit').first().click();
  await p.fill('.edit .title', 'My title'); await p.fill('.edit .content', 'First line\nSecond line');
  const path = await saveFile(p); // text typed just before the export must be inside
  const q = await page(); await q.locator('.drop input[type=file]').setInputFiles({ name: 'x.jwlibrary', mimeType: 'application/zip', buffer: readFileSync(path) }); await q.waitForSelector('.item');
  await q.fill('#search', 'second LINE'); await q.waitForFunction(() => document.querySelectorAll('.item').length === 1); assert.match(await q.locator('.item').innerText(), /My title/);
  await p.keyboard.press('Escape'); await p.locator('.top .btn[aria-label="Undo"]').click(); await settle(p); assert.notEqual(await p.inputValue('.edit .title'), 'My title');
  await p.context().close(); await q.context().close();
});

step('nothing scrolls sideways: selection, filters, differences', async () => {
  for (const [width, lang] of [[320, 'de-DE'], [390, 'ru-RU'], [768, 'ru-RU'], [1280, 'en-US']]) {
    const touch = width < 1024, w = `${width}-${lang.slice(0, 2)}`, p = await page({ viewport: { width, height: 800 }, hasTouch: touch, isMobile: touch }, lang); await demo(p); const old = readFileSync(await saveFile(p)); await auditPicked(p, w, touch);
    await goto(p, 'notes'); await p.locator('.bar .btn[aria-expanded]').click(); await p.waitForSelector('.filters select'); await p.locator('.filters select').first().selectOption({ index: 1 });
    for (let i = 0; i < 3; i++) { await p.locator('.filters .btn').first().click(); await p.fill('.dialog input', `A saved filter with quite a long name, number ${i}`); await p.locator('.dialog .btn.main').click(); await p.waitForFunction(() => !history.state.box && !document.querySelector('.dialog')); }
    const n = await p.locator('.filters select').count(); for (let i = 0; i < n; i++) await p.locator('.filters select').nth(i).selectOption({ index: 1 });
    await settle(p); await audit(p, w + ' filters', touch); if (shots) await p.screenshot({ path: `${shots}/picked-${w}-filters.png` });
    await goto(p, 'tags'); await p.locator('.rows .btn[aria-label]').last().click(); await settle(p);
    await goto(p, 'merge'); await p.locator('main input[type=file]').setInputFiles({ name: 'old.jwlibrary', mimeType: '', buffer: old }); await p.locator('.copy .hit').nth(1).click(); await p.waitForSelector('.seg'); await settle(p); await audit(p, w + ' merge', touch); if (shots) await p.screenshot({ path: `${shots}/picked-${w}-merge.png` });
    await goto(p, 'changes'); await p.waitForSelector('.seg'); await settle(p); await audit(p, w + ' changes', touch); await p.context().close();
  }
});

step('timeline: years, months, search, highlights by issue', async () => {
  const { open } = await import('./helpers.mjs'), s = await open(30), db = s.b.db;
  // Notes from 2010 to 2024 and highlights in magazines of 2022 and 2023.
  db.raw.exec("UPDATE Note SET Created=(2010+NoteId%15)||'-'||substr('0'||(1+NoteId%11),-2)||'-15T12:00:00Z'");
  for (const [i, issue] of [20220300, 20230500, 20230500].entries()) { const l = db.val('SELECT LocationId FROM Location WHERE IssueTagNumber=?', [issue]) || db.insert("INSERT INTO Location(DocumentId,IssueTagNumber,KeySymbol,MepsLanguage,Type) VALUES(?,?,'w',0,0)", [issue, issue]); db.run('INSERT INTO UserMark VALUES(?,1,?,0,?,1)', [90001 + i, l, 'issue' + i]); }
  const buffer = Buffer.from(await (await s.call('save')).blob.arrayBuffer());
  for (const [width, height, scheme, lang] of [[320, 568, 'light', 'en-US'], [390, 844, 'dark', 'ru-RU'], [1280, 800, 'light', 'en-US'], [375, 812, 'light', 'ar']]) {
    const touch = width < 1024, w = `timeline ${width}-${lang.slice(0, 2)}`, p = await page({ viewport: { width, height }, colorScheme: scheme, hasTouch: touch, isMobile: touch }, lang);
    const cells = p.locator('.when-cells button'), total = () => p.locator('.list [role=list]').getAttribute('aria-label').then((x) => x.replace(/^.*: /, '')), look = async (n) => { await settle(p); await audit(p, `${w} ${n}`, touch); await axe(p, `${w} ${n}`); if (shots) await p.screenshot({ path: `${shots}/${w.replace(' ', '-')}-${n}.png` }); };
    const matches = async (cell) => { const n = (await cell.getAttribute('title')).replace(/^.*: /, ''); await p.waitForFunction((n) => { const l = document.querySelector('.list [role=list]'); return l && l.getAttribute('aria-label').replace(/^.*: /, '') === n; }, n); };
    await p.locator('.drop input[type=file]').setInputFiles({ name: 'years.jwlibrary', mimeType: '', buffer }); await p.waitForSelector('.item'); await p.waitForSelector('.when'); const all = await total();
    // Folded at first: one line above the list.
    const fold = p.locator('.when-fold'); assert.equal(await cells.count(), 0); assert.equal(await fold.getAttribute('aria-expanded'), 'false'); assert.ok((await p.locator('.when').boundingBox()).height < 42); await look('folded'); await fold.click();
    assert.equal(await cells.count(), 15); await look('years');
    const last = (await cells.last().getAttribute('title')).replace(/^.*: /, ''); await cells.last().click(); await p.waitForFunction(() => document.querySelectorAll('.when-cells button').length === 12); await p.waitForFunction((n) => document.querySelector('.list [role=list]').getAttribute('aria-label').replace(/^.*: /, '') === n, last);
    const month = p.locator('.when-cells button:not([disabled])').first(); await month.click(); await p.waitForSelector('.when-cells .on'); await matches(p.locator('.when-cells .on')); await look('month');
    assert.equal(await p.locator('.when-cells .on').getAttribute('aria-pressed'), 'true');
    // The same month again returns to the year, "All time" to everything.
    await p.locator('.when-cells .on').click(); await p.waitForFunction(() => !document.querySelector('.when-cells .on')); await p.locator('.when-head .text').click(); await p.waitForFunction((n) => document.querySelector('.list [role=list]').getAttribute('aria-label').replace(/^.*: /, '') === n, all); assert.equal(await cells.count(), 15);
    // The columns follow the search.
    const before = await cells.first().getAttribute('title'); await p.fill('#search', 'patience'); await p.waitForFunction((x) => document.querySelector('.when-cells button').getAttribute('title') !== x, before); await p.fill('#search', '');
    // The choice stays in sight when folded; another list opens as this one was left.
    await fold.click(); await p.waitForFunction(() => !document.querySelector('.when-cells')); await fold.click(); await p.waitForSelector('.when-cells');
    await goto(p, 'marks'); await p.waitForSelector('.when-cells'); assert.equal(await cells.count(), 2); await cells.last().click(); await p.waitForFunction(() => document.querySelectorAll('.item').length === 2); await fold.click(); assert.match(await fold.innerText(), /\u00b7/); assert.equal(await p.locator('.item').count(), 2); await look('marks');
    await goto(p, 'bookmarks'); assert.equal(await p.locator('.when').count(), 0, 'no magazines, no timeline'); await p.context().close();
  }
});

step('select, tag, recolor, replace, delete', async () => {
  const p = await page(); await demo(p); await p.locator('.count input').check(); await p.locator('.bulk .btn').first().click(); await p.fill('.dialog input[name=tag]', 'Everything'); await p.locator('.dialog .btn.main').click(); await p.waitForSelector('.toast'); await settle(p);
  await goto(p, 'tags'); assert.match(await p.locator('.rows').innerText(), /Everything\s*8/);
  await goto(p, 'marks'); await p.locator('.count input').check(); await p.locator('.bulk .btn', { hasText: 'Color' }).click(); await p.locator('.dialog .swatch.c4').click(); await settle(p); assert.equal(await p.locator('.item .dot:not(.c4)').count(), 0);
  await goto(p, 'notes'); await p.locator('.count input').check(); await p.locator('.bulk .btn', { hasText: 'More' }).click(); await p.locator('.dialog .hit', { hasText: 'Find' }).click(); await p.fill('.dialog input[name=find]', 'day'); await p.fill('.dialog input[name=with]', 'week'); await p.waitForSelector('.dialog .diff'); await p.locator('.dialog .btn.main:not([disabled])').click(); await settle(p);
  await p.locator('.count input').check(); await p.locator('.bulk .btn.danger').click(); await p.waitForSelector('.empty'); await p.locator('.toast .text').first().click(); await p.waitForSelector('.item');
  await goto(p, 'changes'); await p.waitForSelector('.item'); await p.locator('.count input').check(); await p.locator('.foot .btn').click(); await p.waitForSelector('.empty'); await p.context().close();
});

step('merge, repair, playlist, import, password, script, expert', async () => {
  const p = await page(); await demo(p); const a = await saveFile(p), buf = readFileSync(a);
  await p.locator('.item .hit').first().click(); await p.fill('.edit .title', 'Changed'); await goto(p, 'notes'); await p.locator('.item input').nth(1).check(); await p.locator('.bulk .btn.danger').click(); await settle(p);
  await goto(p, 'merge'); await p.locator('main input[type=file]').setInputFiles({ name: 'old.jwlibrary', mimeType: '', buffer: buf }); await p.locator('.copy .hit').nth(1).click(); await p.waitForSelector('.foot .btn:not([disabled])'); await p.locator('.foot .btn').click(); await p.locator('.dialog .btn.main').click(); await p.waitForSelector('.toast:has-text("Added: 1")');
  await goto(p, 'repair'); await p.waitForSelector('.ok');
  await goto(p, 'playlists'); await p.locator('.rows .hit').first().click(); await p.waitForSelector('.media li'); const png = readFileSync('public/icon-192.png');
  await p.locator('main input[type=file]').setInputFiles({ name: 'mine.png', mimeType: 'image/png', buffer: png }); await p.waitForFunction(() => document.querySelectorAll('.media li').length === 3); await p.locator('.media li').nth(2).locator('.btn').first().click(); await settle(p); assert.match(await p.locator('.media li').nth(1).innerText(), /mine/);
  await p.locator('.media li .hit').nth(1).click(); await p.waitForSelector('.dialog img.preview'); await p.fill('.dialog input[name=label]', 'Renamed'); await p.locator('.dialog .btn.main').click(); await settle(p); assert.match(await p.locator('.media').innerText(), /Renamed/);
  await goto(p, 'import'); await p.locator('main input[type=file]').setInputFiles([{ name: 'a.md', mimeType: '', buffer: Buffer.from('# Hello\n\nBody') }, { name: 'b.csv', mimeType: '', buffer: Buffer.from('title,content,tags\nOne,Two,"x; y"') }]); await p.fill('input[name=tag]', 'New'); await p.locator('.page > .btn.main').click(); await p.waitForSelector('.item');
  await goto(p, 'private'); await p.fill('input[name=password]', 'long password'); await p.fill('input[name=repeat]', 'long password'); const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.panel .btn.main').click()]);
  const q = await page(); await q.locator('.drop input[type=file]').setInputFiles(await d.path()); await q.fill('[role=dialog] input', 'wrong one'); await q.locator('[role=dialog] .btn.main').click(); await q.waitForSelector('text=Wrong password'); await q.fill('[role=dialog] input', 'long password'); await q.locator('[role=dialog] .btn.main').click(); await q.waitForSelector('.item'); await q.context().close();
  await goto(p, 'scripts'); await p.locator('.page .btn.main').click(); await p.fill('.dialog input', 'Tidy'); await p.locator('.dialog .btn.main').click(); await p.selectOption('.page select', 'repair'); await p.selectOption('.page > .field select', 'recolor'); await p.locator('.page > .btn.main').click(); await p.waitForSelector('.toast');
  await goto(p, 'expert'); await p.locator('.chip', { hasText: 'Note' }).first().click(); await p.waitForSelector('table'); await p.fill('textarea', 'DROP TABLE Note'); await p.locator('form .btn.main').click(); await p.waitForSelector('.error');
  await p.keyboard.press('Control+k'); await p.waitForSelector('.cmds'); await p.keyboard.type('hello'); await p.waitForSelector('.cmds [role=option]:has-text("Hello")'); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('.edit .title')?.value === 'Hello');
  await p.context().close();
});

/** Backups of three devices, the last one made long ago, and a file that is not a backup. */
const devices = async () => {
  const { open, reopen } = await import('./helpers.mjs'), { readZip, writeZip, makeEntry, entryBytes } = await import('../cli/core.mjs');
  const saved = await (await open()).call('save'), out = [];
  for (const i of [0, 1, 2]) {
    const d = await reopen(saved), [n] = await d.call('ids', { kind: 'notes', filter: { sort: 'created' } });
    d.b.db.run('UPDATE Note SET Title=?,Content=?,LastModified=? WHERE NoteId=?', ['Shared', 'Text from ' + i, `203${i}-01-01T00:00:00Z`, n]);
    // The same two highlights got another length and colour on every device
    const m = d.b.db.col('SELECT UserMarkId FROM UserMark u WHERE UserMarkId NOT IN (SELECT UserMarkId FROM Note WHERE UserMarkId IS NOT NULL) ORDER BY 1 LIMIT 2'); d.b.db.raw.exec(`UPDATE UserMark SET ColorIndex=${i + 1} WHERE UserMarkId IN (${m}); UPDATE BlockRange SET EndToken=EndToken+${i * 6} WHERE UserMarkId IN (${m})`);
    await d.call('noteCreate', { title: 'Only on ' + i }); d.b.manifest.userDataBackup.deviceName = 'Device ' + i;
    let blob = (await d.call('save')).blob;
    if (i === 0) { const z = await readZip(blob), mf = z.find((e) => e.name === 'manifest.json'), j = JSON.parse(new TextDecoder().decode(await entryBytes(mf))); j.creationDate = '2020-02-03T00:00:00Z'; blob = writeZip([...z.filter((e) => e !== mf), makeEntry('manifest.json', new TextEncoder().encode(JSON.stringify(j)))]); }
    out.push({ name: `device-${i}.jwlibrary`, mimeType: '', buffer: Buffer.from(await blob.arrayBuffer()) });
  }
  return out;
};
const broken = { name: 'broken.jwlibrary', mimeType: '', buffer: Buffer.from('not a backup') };

step('an old backup: a hint at the opening, a new one becomes the main copy', async () => {
  const { oldBackup, open: demoCopy } = await import('./helpers.mjs'), bytes = async (b) => Buffer.from(await b.arrayBuffer());
  const old = await bytes(await oldBackup(8, { sql: "INSERT INTO PlaylistMedia VALUES(3,3,'Gone.jpg','gone.jpg',NULL); INSERT INTO PlaylistItem VALUES(3,'Gone',1,NULL,NULL,0,NULL,3)" })), fresh = await bytes((await (await demoCopy()).call('save')).blob);
  const p = await page({ viewport: { width: 375, height: 700 } }); await p.locator('.drop input[type=file]').setInputFiles({ name: 'old.jwlibrary', mimeType: '', buffer: old });
  await p.waitForSelector('.dialog .alert'); assert.match(await p.locator('.dialog').innerText(), /old backup[\s\S]*carried over: 1/); await settle(p); await audit(p, 'old backup'); await axe(p, 'old backup'); if (shots) await p.screenshot({ path: `${shots}/old-1.png` });
  await p.locator('.dialog footer .btn').click(); await p.waitForSelector('.dialog', { state: 'detached' }); assert.equal(await p.locator('.item').count(), 2);
  await goto(p, 'merge'); await p.locator('.pick input[type=file]').first().setInputFiles({ name: 'new.jwlibrary', mimeType: '', buffer: fresh });
  await p.waitForFunction(() => document.querySelectorAll('.copy').length === 2); assert.match(await p.locator('.copy').first().innerText(), /new\.jwlibrary/); assert.match(await p.locator('.copy').nth(1).innerText(), /old format/); await settle(p); await audit(p, 'old backup, merge'); if (shots) await p.screenshot({ path: `${shots}/old-2.png` });
});
step('share notes: by tag and date, the other person adds them, nobody loses anything', async () => {
  const p = await page(); await demo(p); await p.locator('.bar .btn[aria-expanded]').click(); await p.locator('.filters select').first().selectOption({ label: 'Study (2)' }); await p.waitForFunction(() => document.querySelectorAll('.item').length === 2);
  const title = await p.locator('.item b').first().innerText(); await p.locator('.count input').check(); await p.locator('.bulk .btn', { hasText: 'More' }).click(); await p.locator('.dialog .hit', { hasText: 'Share notes' }).click();
  await p.waitForSelector('.dialog fieldset'); assert.equal(await p.locator('.dialog fieldset input:checked').count(), 1); await settle(p); await audit(p, 'share dialog'); await axe(p, 'share dialog'); if (shots) await p.screenshot({ path: `${shots}/share-1.png` });
  await p.fill('.dialog input[name=password]', 'short'); assert.ok(await p.locator('.dialog .btn.main').isDisabled()); await p.fill('.dialog input[name=password]', '');
  await p.locator('.dialog .btn.main').click(); await p.waitForSelector('.dialog .quote'); await settle(p); await audit(p, 'share file'); await axe(p, 'share file'); if (shots) await p.screenshot({ path: `${shots}/share-2.png` });
  assert.match(await p.locator('.dialog .quote').innerText(), /localhost/); const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.dialog .btn.main').click()]); assert.match(d.suggestedFilename(), /^Notes to add, do not restore \d{4}-\d\d-\d\d\.jwlibrary$/);
  const part = { name: d.suggestedFilename(), mimeType: '', buffer: readFileSync(await d.path()) }; await p.keyboard.press('Escape'); await p.waitForSelector('.dialog', { state: 'detached' });
  // By date: everything was created before 2022, nothing after it.
  await p.locator('.row-end .btn').last().click(); await p.fill('.filters input[name=since]', '2022-01-01'); await p.waitForSelector('.empty'); await audit(p, 'date filter'); await p.fill('.filters input[name=since]', ''); await p.fill('.filters input[name=until]', '2022-01-01'); await p.waitForSelector('.item'); assert.match(await p.locator('.chips').first().innerText(), /up to/); await p.context().close();
  // The other person opens the shared file first.
  const { open } = await import('./helpers.mjs'), own = { name: 'own.jwlibrary', mimeType: '', buffer: Buffer.from(await (await (await open()).call('save')).blob.arrayBuffer()) };
  const q = await page({ viewport: { width: 375, height: 812 } }); await q.locator('.drop input[type=file]').setInputFiles(part); await q.waitForSelector('.dialog .alert'); await settle(q); await audit(q, 'shared file opened'); await axe(q, 'shared file opened'); if (shots) await q.screenshot({ path: `${shots}/share-3.png` });
  await q.locator('.dialog input[type=file]').setInputFiles(own); await q.waitForFunction(() => document.querySelectorAll('.copy').length === 2); await settle(q); assert.match(await q.locator('.copy').first().innerText(), /own/); if (shots) await q.screenshot({ path: `${shots}/share-4.png` });
  await q.locator('.panel .btn.main').click(); await q.waitForSelector('text=Backups merged'); await goto(q, 'notes'); assert.equal(await q.locator('.item').count(), 6); assert.ok((await q.locator('.item b').allInnerTexts()).includes(title)); await q.context().close();
  // Only looking: saving warns that the file is not a whole backup.
  const r = await page(); await r.locator('.drop input[type=file]').setInputFiles(part); await r.waitForSelector('.dialog .alert'); await r.locator('.dialog footer .btn').first().click(); await r.waitForSelector('.dialog', { state: 'detached' }); assert.equal(await r.locator('.item').count(), 2); await r.locator('.top .btn.main').click(); assert.match(await r.locator('.dialog .alert').innerText(), /only shared notes/); await r.context().close();
});

step('merge everything at once: warnings, choice, undo, export', async () => {
  const p = await page(), l = await devices();
  await p.locator('.drop input[type=file]').setInputFiles([l[0], broken, l[1], l[2], { ...l[1], name: 'copy.jwlibrary' }]); await p.waitForSelector('.points'); await settle(p);
  assert.equal(await p.locator('.copy').count(), 4); assert.equal(await p.locator('.copy .badge').count(), 1);
  const text = await p.locator('main').innerText();
  for (const w of ['It may lack your latest notes', 'This is the same backup as', 'Could not be opened', 'broken.jwlibrary', 'can come back', 'Your files are not changed']) assert.ok(text.includes(w), w);
  // The main copy can be changed
  const main = () => p.locator('.copy').first().locator('b').first().innerText(), was = await main(); await p.locator('.copy').nth(1).locator('.btn.wide').click(); await p.waitForFunction((n) => { const b = document.querySelector('.copy b'); return b && b.textContent !== n; }, was); assert.equal(await p.locator('.top .file').innerText(), await main());
  // A file that did not open is never skipped silently
  await p.locator('.points ~ .btn').click(); await p.waitForSelector('[role=dialog]'); assert.match(await p.locator('[role=dialog]').innerText(), /broken\.jwlibrary/); await p.locator('[role=dialog] footer .btn').last().click();
  await p.waitForSelector('.clash'); const done = await p.locator('main').innerText(); assert.match(done, /Nothing has changed in JW Library yet/); assert.match(done, /Added: \d/);
  assert.match(await p.locator('.clash:not(.of-marks) .version.on').innerText(), /Text from 2/); assert.match(await p.locator('.clash:not(.of-marks) .version.on').innerText(), /Device 2 · device-2\.jwlibrary/);
  // Highlights: one by one, then all at once
  const hl = p.locator('.of-marks'), kept = (i) => hl.nth(i).locator('.version.on').innerText(); assert.equal(await hl.count(), 2); assert.equal(await hl.first().locator('.version').count(), 3); assert.equal(await hl.first().locator('.strip i').count(), 3);
  await hl.first().locator('.version', { hasText: 'Device 0' }).locator('.btn').click(); await p.waitForFunction(() => /Device 0/.test((document.querySelector('.of-marks .version.on') || {}).textContent)); assert.doesNotMatch(await kept(1), /Device 0/);
  await p.locator('.btn', { hasText: 'Choose for all places' }).click(); await p.locator('.dialog label', { hasText: 'Device 1' }).click(); await settle(p); await axe(p, 'highlight choice'); await p.locator('.dialog .btn.main').click(); await p.waitForFunction(() => [...document.querySelectorAll('.of-marks .version.on')].filter((e) => /Device 1/.test(e.textContent)).length === 2);
  if (shots) await p.screenshot({ path: `${shots}/marks.png`, fullPage: true });
  await p.locator('.version', { hasText: 'Text from 0' }).locator('.btn').click(); await p.waitForFunction(() => /Text from 0/.test((document.querySelector('.clash:not(.of-marks) .version.on') || {}).textContent));
  await p.locator('.top .btn.main').click(); await p.waitForSelector('[role=dialog] .ok'); assert.match(await p.locator('[role=dialog] .alert').innerText(), /replaces everything[\s\S]*will be lost/); await p.keyboard.press('Escape'); await settle(p);
  await p.locator('.bar .btn', { hasText: 'Undo merge' }).click(); assert.match(await p.locator('[role=dialog]').innerText(), /too: 3/); await p.locator('[role=dialog] footer .btn').last().click(); await p.waitForSelector('.points');
  await p.locator('.panel[role=alert] .btn').click(); await p.waitForFunction(() => !document.querySelector('.panel[role=alert]')); await p.locator('.points ~ .btn').click(); await p.waitForSelector('.clash');
  const q = await page(); await q.locator('.drop input[type=file]').setInputFiles(await saveFile(p)); await q.waitForSelector('.item');
  for (const i of [0, 1, 2]) { await q.fill('#search', 'only on ' + i); await q.waitForFunction(() => document.querySelectorAll('.item').length === 1); }
  await p.context().close(); await q.context().close();
});

step('merge on the start screen: one locked file, nothing readable', async () => {
  const p = await page(); await p.locator('.drop input[type=file]').setInputFiles([broken, { ...broken, name: 'second.jwlibrary' }]); await p.waitForSelector('.toast'); assert.match(await p.locator('.toast').innerText(), /second/); assert.equal(await p.locator('.drop').count(), 1);
  const { open, SQL } = await import('./helpers.mjs'), s = await open(), locked = { name: 'locked.locked', mimeType: '', buffer: Buffer.from(await (await s.call('save', { password: 'long password' })).blob.arrayBuffer()) }, [a] = await devices(); void SQL;
  await p.locator('.drop input[type=file]').setInputFiles([a, locked]); await p.waitForSelector('.panel[role=alert]'); await p.locator('.panel[role=alert] .btn').first().click();
  await p.fill('[role=dialog] input', 'wrong one'); await p.locator('[role=dialog] .btn.main').click(); await p.waitForSelector('text=Wrong password'); await p.fill('[role=dialog] input', 'long password'); await p.locator('[role=dialog] .btn.main').click(); await p.waitForSelector('.points'); assert.equal(await p.locator('.copy').count(), 2); assert.equal(await p.locator('.panel[role=alert]').count(), 0); await p.context().close();
});

for (let part = 0; part < 4; part++) step('merge screens in every language, part ' + (part + 1), async () => {
  const l = await devices(), p = await page({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true, colorScheme: part % 2 ? 'dark' : 'light' });
  for (const g of LANGS.filter((_, i) => i % 4 === part)) {
    await p.goto(`${URL0}/${g === 'en' ? '' : g}`); await p.waitForSelector('html[data-ready]'); await p.locator('.drop input[type=file]').setInputFiles([...l, broken]); await p.waitForSelector('.points'); await settle(p); await audit(p, g + ' merge list', true);
    if (shots) await p.screenshot({ path: `${shots}/merge-${g}.png`, fullPage: true }); if (g === 'en' || g === 'ru' || g === 'ar') await axe(p, g + ' merge list');
    await p.locator('.points ~ .btn').click(); await p.waitForSelector('.dialog'); await settle(p); await audit(p, g + ' merge without', true); await p.locator('.dialog footer .btn').last().click(); await p.waitForSelector('.clash'); await settle(p); await audit(p, g + ' merged', true);
    problems.push(...await p.evaluate((w) => [...document.querySelectorAll('.btn > span, .state, .badge')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline').map((e) => `${w}: cut text "${e.textContent.slice(0, 40)}"`), g + ' merged'));
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('.clash')].every((c) => [...c.querySelectorAll('.version')].every((v) => v.getBoundingClientRect().bottom <= c.getBoundingClientRect().bottom))), true, g + ': text outside its frame');
    if (shots) await p.screenshot({ path: `${shots}/merged-${g}.png` }); if (g === 'en' || g === 'ru' || g === 'ar') await axe(p, g + ' merged');
  }
  await p.context().close();
});

step('readable formats and print', async () => {
  const p = await page(); await demo(p); await p.evaluate(() => { window.print = () => { window.printed = true; }; });
  for (const f of [0, 1, 2, 3, 4, 5]) { await goto(p, 'more'); await p.locator('.rows button.hit').first().click(); await p.locator('.dialog input[type=radio]').nth(f).check(); const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.dialog .btn.main').click()]); assert.ok(readFileSync(await d.path()).length > 100); await settle(p); }
  await p.locator('.rows button.hit').first().click(); await p.locator('.dialog input[type=radio]').nth(6).check(); await p.locator('.dialog .btn.main').click(); await p.waitForFunction(() => window.printed); assert.ok(await p.locator('#print article').count() === 8); await p.context().close();
});

step('backups menu: add, switch with and without edits, undo after coming back, exit always asks', async () => {
  const l = await devices(), dialog = '[role=dialog]';
  for (const [w, lang] of [[1280, 'en-US'], [375, 'en-US'], [1100, 'ar']]) {
    const touch = w < 768, p = await page({ viewport: { width: w, height: 760 }, hasTouch: touch, isMobile: touch }, lang), tag = `${w} ${lang} backups`;
    const menu = async () => { await p.waitForFunction(() => !history.state.box); await p.locator('.top .file').click(); await p.waitForSelector('.copies'); await settle(p); }, name = (n) => p.waitForFunction((x) => document.querySelector('.top .file').innerText === x, n);
    const answer = (i) => p.locator(dialog + ' footer .btn').nth(i).click(), closed = () => p.waitForFunction(() => !document.querySelector('[role=dialog]') && !history.state.box);
    await p.locator('.drop input[type=file]').setInputFiles(l[1]); await p.waitForSelector('.item'); await settle(p);
    await menu(); await audit(p, tag, touch); await axe(p, tag); assert.equal(await p.locator('.copies li').count(), 1); assert.equal(await p.locator('.ways .btn').count(), 2);
    if (!touch) { const [a, b] = await p.evaluate(() => ['.top .file', '.dialog'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return document.documentElement.dir === 'rtl' ? r.right : r.left; })); assert.ok(Math.abs(a - b) <= 2, `${tag}: menu at ${b}, name at ${a}`); }
    await p.locator('.dialog input[type=file]').setInputFiles(l[2]); await p.waitForFunction(() => document.querySelectorAll('.copies li').length === 2); await settle(p); await audit(p, tag + ' two', touch);
    // Nothing edited: no question
    await p.locator('.copies button').click(); await name('device-2.jwlibrary'); await closed(); await p.waitForSelector('.item'); assert.equal(await p.locator('.top .badge').count(), 0);
    // Edited: stay, then switch, then come back to the edit and its undo step
    await p.fill('#search', 'Only on 2'); await p.waitForFunction(() => document.querySelectorAll('.item').length === 1); await p.locator('.item .hit').click(); await p.fill('.edit .title', 'Edited here');
    await menu(); await p.locator('.copies button').click(); await p.waitForSelector(dialog + ' footer'); await settle(p); await audit(p, tag + ' question', touch); assert.match(await p.locator(dialog).innerText(), /1/); await answer(0); await closed(); await name('device-2.jwlibrary');
    await menu(); await p.locator('.copies button').click(); await p.waitForSelector(dialog + ' footer'); await answer(2); await name('device-1.jwlibrary'); await closed(); await p.waitForSelector('.item');
    assert.equal(await p.inputValue('#search'), '', 'filters belong to the other backup'); assert.ok(await p.locator('.top .btn.sq').nth(2).isDisabled(), 'nothing to undo here');
    await menu(); await p.locator('.copies button').click(); await name('device-2.jwlibrary'); await closed(); await p.waitForSelector('.item'); assert.match(await p.locator('.list').innerText(), /Edited here/); assert.equal(await p.locator('.top .badge').innerText(), await p.evaluate(() => new Intl.NumberFormat(document.documentElement.lang).format(1)));
    await p.keyboard.press('Control+z'); await p.waitForFunction(() => /Only on 2/.test(document.querySelector('.list').innerText)); await p.keyboard.press('Control+Shift+z'); await p.waitForFunction(() => /Edited here/.test(document.querySelector('.list').innerText));
    // Leaving from the other backup names the edited one, saving first goes there and asks again
    await menu(); await p.locator('.copies button').click(); await p.waitForSelector(dialog + ' footer'); await answer(2); await name('device-1.jwlibrary'); await closed();
    await menu(); await p.locator('.ways .btn').last().click(); await p.waitForSelector(dialog + ' .points'); await settle(p); await audit(p, tag + ' exit', touch); await axe(p, tag + ' exit'); assert.match(await p.locator(dialog + ' .points').innerText(), /device-2/);
    await answer(1); await name('device-2.jwlibrary'); const save = p.locator(dialog + ' footer .btn.main:not([disabled])'); await p.waitForSelector(dialog + ' .fileline'); await Promise.all([p.waitForEvent('download'), save.click()]); await save.click();
    await p.waitForFunction(() => document.querySelectorAll('[role=dialog] footer .btn').length === 2); assert.equal(await p.locator(dialog + ' .points').count(), 0); await answer(0); await closed(); await name('device-2.jwlibrary');
    await goto(p, 'more'); await p.locator('.links button').last().click(); await p.waitForSelector(dialog + ' footer'); await answer(1); await p.waitForSelector('.drop'); await settle(p); assert.equal(await p.locator('.hero .draft').count(), 0); await p.context().close();
  }
  // The narrowest screens have no room for the name, the menu is under More
  const n = await page({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true }); await demo(n); await goto(n, 'more'); await n.locator('.links button:has-text("Backups")').click(); await n.waitForSelector('.copies'); await settle(n); await audit(n, '320 backups', true); await n.context().close();
});

step('the draft is the one of the backup edited last', async () => {
  const p = await page(), l = await devices(); await p.locator('.drop input[type=file]').setInputFiles([l[1], l[2]]); await p.waitForSelector('.points'); await goto(p, 'notes');
  const name = await p.locator('.top .file').innerText(); await p.locator('.item .hit').first().click(); await p.fill('.edit .title', 'Before switching');
  await p.locator('.top .file').click(); await p.locator('.copies button').click(); await p.locator('[role=dialog] footer .btn').last().click(); await p.waitForFunction((x) => document.querySelector('.top .file').innerText !== x, name); await p.waitForTimeout(3200);
  let asked = 0; p.on('dialog', (d) => { asked++; d.accept(); }); await p.goto(URL0 + '/#/'); await p.reload(); await p.waitForSelector('.draft'); assert.equal(asked, 1); assert.match(await p.locator('.draft').innerText(), new RegExp(name)); await p.context().close();
});

step('settings: text size, compact lists, movement, first screen, merging, old backups, reset', async () => {
  const p = await page(), l = await devices(), prefs = () => p.evaluate(() => JSON.parse(localStorage.getItem('bs.prefs')) || {}), attr = (n) => p.evaluate((x) => document.documentElement.getAttribute('data-' + x), n);
  const row = async () => { await goto(p, 'notes'); await p.waitForSelector('.item'); return p.evaluate(() => [document.querySelector('.row').offsetHeight, parseFloat(getComputedStyle(document.querySelector('.line1 b')).fontSize), document.querySelectorAll('.item .line2').length > 0]); };
  await p.locator('.drop input[type=file]').setInputFiles(l[1]); await p.waitForSelector('.item'); const usual = await row(); assert.equal(usual[0], 92); assert.equal(usual[1], 16);
  await goto(p, 'settings'); await audit(p, 'settings'); await axe(p, 'settings'); assert.deepEqual(await prefs(), {});
  await p.locator('input[name=size]').nth(2).check(); assert.equal(await attr('size'), 'huge'); assert.deepEqual(await row(), [115, 20, true]);
  await goto(p, 'settings'); await p.locator('input[name=dense]').check(); assert.deepEqual(await row(), [75, 20, false]);
  await goto(p, 'settings'); await p.locator('input[name=size]').nth(0).check(); assert.equal(await attr('size'), null); assert.deepEqual(await row(), [60, 16, false]);
  // Without movement nothing is animated
  await goto(p, 'settings'); await p.locator('input[name=motion]').nth(1).check(); assert.equal(await attr('still'), 'true'); await p.evaluate(() => { window.moves = 0; const a = Element.prototype.animate; Element.prototype.animate = function (...x) { window.moves++; return a.apply(this, x); }; });
  await p.locator('.side a').first().click(); await p.waitForSelector('.item'); await p.locator('.top .file').click(); await p.waitForSelector('.copies'); await p.keyboard.press('Escape'); await p.waitForTimeout(100); assert.equal(await p.evaluate(() => window.moves), 0);
  await goto(p, 'settings'); await p.locator('.page select').nth(1).selectOption('overview'); await p.locator('.page select').nth(2).selectOption('both'); await p.locator('.page select').nth(3).selectOption('0');
  await p.evaluate(() => { localStorage.setItem('bs.smart', '[{"name":"Mine","f":{"q":"x"}}]'); localStorage.setItem('bs.lang', '"en"'); }); assert.deepEqual(await prefs(), { size: 'normal', dense: true, still: true, first: 'overview', policy: 'both', old: 0 });
  // Applied before the first paint, used by the next file
  await p.reload(); assert.equal(await attr('dense'), 'true'); await p.waitForSelector('html[data-ready]'); await p.locator('.brand').click(); await p.locator('.drop input[type=file]').setInputFiles(l[1]); await p.waitForFunction(() => location.hash === '#/overview');
  await p.locator('.top .file').click(); await p.locator('.dialog input[type=file]').setInputFiles(l[0]); await p.waitForFunction(() => document.querySelectorAll('.copies li').length === 2); await p.locator('.ways .btn').nth(1).click(); await p.waitForSelector('.points'); assert.doesNotMatch(await p.locator('main').innerText(), /It may lack your latest notes/);
  await p.locator('.copy .hit').nth(1).click(); await p.locator('.foot .btn:not([disabled])').click(); await p.waitForSelector('input[name=policy]'); assert.ok(await p.locator('input[name=policy]').nth(3).isChecked()); await p.keyboard.press('Escape'); await p.waitForFunction(() => !history.state.box);
  await goto(p, 'settings'); await p.locator('.reset').click(); await p.locator('.dialog .btn.danger').click(); await settle(p); assert.equal(await attr('dense'), null); assert.equal(await attr('still'), null); assert.equal(await p.locator('.page select').nth(1).inputValue(), 'notes');
  assert.equal(await p.evaluate(() => localStorage.getItem('bs.smart')), '[{"name":"Mine","f":{"q":"x"}}]'); await goto(p, 'merge'); assert.match(await p.locator('main').innerText(), /It may lack your latest notes/); await p.context().close();
});

for (let part = 0; part < 2; part++) step('very large text and compact lists, part ' + (part + 1), async () => {
  for (const [w, h, lang] of [[320, 640, 'en-US'], [375, 812, 'de-DE'], [1024, 768, 'ru-RU'], [375, 812, 'ar']].filter((_, i) => i % 2 === part)) {
    const touch = w < 1024, p = await page({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }, lang); await p.evaluate(() => localStorage.setItem('bs.prefs', JSON.stringify({ size: 'huge', dense: true }))); await p.reload(); await p.waitForSelector('html[data-ready]');
    await audit(p, `huge ${w} start`, touch); await demo(p); for (const s of SECTIONS) { await goto(p, s); await audit(p, `huge ${w} ${lang} ${s}`, touch); if (shots) await p.screenshot({ path: `${shots}/huge-${w}-${lang}-${s}.png` }); }
    for (const k of ['notes', 'marks', 'bookmarks']) { await goto(p, k); const cut = await p.evaluate(() => [...document.querySelectorAll('.item')].filter((e) => { const r = e.getBoundingClientRect(); return [...e.querySelectorAll('.line1,.line2,.line3')].some((x) => x.getBoundingClientRect().bottom > r.bottom + 1); }).length); assert.equal(cut, 0, `huge ${w} ${k}: text leaves its row`); }
    await p.context().close();
  }
});

step('draft survives closing, erase removes it', async () => {
  const p = await page(); await demo(p); await p.locator('.item .hit').first().click(); await p.fill('.edit .title', 'Draft title'); await p.waitForTimeout(4600);
  p.on('dialog', (d) => d.accept()); await p.goto(URL0 + '/#/'); await p.reload(); await p.waitForSelector('.draft'); await p.locator('.draft .btn').first().click(); await p.waitForSelector('.item'); assert.match(await p.locator('.list').innerText(), /Draft title/);
  await goto(p, 'settings'); await p.locator('.page .btn.danger').click(); await p.locator('.dialog .btn.danger').click(); await p.waitForSelector('.drop'); await settle(p); assert.equal(await p.locator('.draft').count(), 0); await p.context().close();
});

step('the logo leads to the start page and keeps the file open', async () => {
  for (const w of [320, 390, 1280]) {
    const p = await page({ viewport: { width: w, height: 700 } }), at = (h) => p.waitForFunction((x) => location.hash === x, h); await demo(p);
    await p.locator('.item .hit').first().click(); await p.fill('.edit .title', 'Kept title'); await settle(p); await audit(p, w + ' note with logo', w < 768);
    await p.locator('.brand').click(); await at('#/'); await p.waitForSelector('.hero .draft'); await settle(p); await audit(p, w + ' start with a file', w < 768); await axe(p, w + ' start with a file');
    if (shots) await p.screenshot({ path: `${shots}/${w}-start-with-file.png` });
    assert.equal(await p.locator('.draft').count(), 1); assert.match(await p.locator('.draft').innerText(), /Changes: [1-9]/); assert.equal(await p.locator('.hero .text').count(), 0); assert.match(await p.title(), /^LibKit: ./);
    await p.locator('.draft .btn').click(); await at('#/notes'); await p.waitForSelector('.item'); assert.match(await p.locator('.list').innerText(), /Kept title/);
    await goto(p, 'settings'); await p.locator('.brand').click(); await at('#/'); await p.goBack(); await at('#/settings'); await p.waitForSelector('input[name=theme]'); await p.context().close();
  }
});

step('works offline', async () => {
  const p = await page(); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500); await p.context().setOffline(true); await p.reload(); await p.waitForSelector('html[data-ready]'); await demo(p); await saveFile(p); await p.context().close();
});

step('a new version appears by itself, but never while a file is open', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'libkit-site-')), port = PORT + 1; cpSync('out', dir, { recursive: true });
  const srv = spawn(process.execPath, ['scripts/serve.mjs', dir, String(port)], { stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((r) => srv.stdout.once('data', r));
  const release = (from, to) => { for (const [f, a, b] of [['engine/lang/en.json', from, to], ['sw.js', /app-[\w]+/, 'app-' + to]]) writeFileSync(join(dir, f), readFileSync(join(dir, f), 'utf8').replace(a, b)); };
  // All files of the new version are downloaded first. That takes over 20 seconds while the other steps keep the computer busy.
  const c = await browser.newContext({ locale: 'en-US' }), p = await c.newPage(); p.setDefaultTimeout(60000);
  const brand = (n) => p.waitForFunction((x) => document.documentElement.hasAttribute('data-ready') && document.querySelector('.brand').textContent === x, n);
  try {
    await p.goto(`http://localhost:${port}`); await brand('LibKit'); await p.waitForFunction(() => navigator.serviceWorker.controller);
    release('LibKit', 'Second'); await p.reload(); await brand('Second');
    await demo(p); release('Second', 'Third'); await p.evaluate(async () => { window.same = true; await (await navigator.serviceWorker.getRegistration()).update(); }); await p.waitForTimeout(1500); assert.equal(await p.evaluate(() => window.same), true);
  } finally { await c.close(); srv.kill(); }
});

step('fallback engine without WebAssembly', async () => {
  const c = await browser.newContext(); const p = await c.newPage(); await p.route('**/engine/worker.js', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: 'self.WebAssembly=undefined;' + (await x.text()) }); });
  await p.goto(URL0); await p.waitForSelector('html[data-ready]'); await demo(p); assert.equal(p.workers().length, 1); assert.equal(await p.workers()[0].evaluate(() => typeof WebAssembly), 'undefined'); await saveFile(p); await c.close();
});

step('100 000 highlights and 35 000 notes', async () => {
  const { open } = await import('./helpers.mjs'), big = Buffer.from(await (await (await open(2500)).call('save')).blob.arrayBuffer());
  const p = await page(), t = Date.now(); await p.locator('.drop input[type=file]').setInputFiles({ name: 'big.jwlibrary', mimeType: '', buffer: big }); await p.waitForSelector('.item'); const opened = Date.now() - t;
  const end = Date.now(); await p.evaluate(() => { const l = document.querySelector('.list'); l.scrollTop = l.scrollHeight; }); await p.waitForSelector('.row[aria-posinset="35000"] .item'); const scrolled = Date.now() - end;
  await goto(p, 'marks'); await p.waitForSelector('.item'); await p.evaluate(() => { const l = document.querySelector('.list'); l.scrollTop = l.scrollHeight; }); await p.waitForSelector('.row[aria-posinset="100000"] .item');
  await goto(p, 'notes'); const q = Date.now(); await p.fill('#search', 'patience 77'); await p.waitForFunction(() => /^Found: \d{1,3}$/.test(document.querySelector('.count [role=status]').textContent)); const found = Date.now() - q;
  assert.ok(await p.locator('.row').count() < 60); console.log(`big library: file ${(big.length / 1e6).toFixed(1)} MB, open ${opened} ms, jump to the end ${scrolled} ms, search ${found} ms`); await p.context().close();
});

if (process.env.BACKUP) step('own backup copy', async () => {
  const p = await page(); const t = Date.now(); await p.locator('.drop input[type=file]').setInputFiles(process.env.BACKUP); await p.waitForSelector('.item'); console.log('own backup opened in', Date.now() - t, 'ms');
  for (const s of SECTIONS) await goto(p, s); await saveFile(p); await p.context().close();
});

await Promise.all(running);
await browser.close(); server.kill();
console.log('passed:', done.join('; '));
const uniq = [...new Set(problems)]; console.log(uniq.length ? `${uniq.length} problems:\n` + uniq.slice(0, 60).join('\n') : 'no problems');
process.exit(uniq.length ? 1 : 0);
