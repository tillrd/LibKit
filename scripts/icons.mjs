// Draws every icon file from the logo shapes in src/ui/app.tsx. Run after changing the logo: node scripts/icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const d = /const BOOK = '([^']+)', RIBBON = '([^']+)'/.exec(readFileSync('src/ui/logo.tsx', 'utf8')).slice(1).join('');
// size of the mark inside a 512 tile, corner radius of the tile
const svg = (mark, radius) => {
  const k = mark / 24, at = (512 - mark) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="#171717"/><path fill="#fff" transform="translate(${at} ${at}) scale(${k})" d="${d}"/></svg>`;
};
writeFileSync('public/icon.svg', svg(336, 112) + '\n');
const browser = await chromium.launch({ channel: 'chrome' });
for (const [file, size, mark, radius] of [['icon-180', 180, 312, 0], ['icon-192', 192, 336, 112], ['icon-512', 512, 336, 112], ['icon-mask', 512, 264, 0]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${svg(mark, radius)}`);
  await page.screenshot({ path: `public/${file}.png`, omitBackground: true });
  await page.close();
}
// The picture that messengers and social networks show next to a link. It has no sentences, so it suits every language.
const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await card.setContent(`<style>body{margin:0;height:630px;display:flex;align-items:center;justify-content:center;background:#171717;color:#fff;font:600 132px -apple-system,system-ui,sans-serif;letter-spacing:-.04em}svg{width:208px;margin-right:44px}small{display:block;font-size:44px;font-weight:400;letter-spacing:0;color:#b4b4b4}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="3 1 18 22"><path fill="#fff" d="${d}"/></svg><div>LibKit<small>.jwlibrary</small></div>`);
await card.screenshot({ path: 'public/og.png' });
await browser.close();
