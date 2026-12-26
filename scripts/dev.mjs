// Development server: Next.js serves the pages, the editor is rebuilt whenever something in src changes.
// Open pages reload by themselves when public/engine/version.json changes (see pages/_document.tsx).
import { spawn } from 'node:child_process';
import { watch, writeFileSync } from 'node:fs';

const node = (...args) => spawn(process.execPath, args, { stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' } });
const engine = () => new Promise((done) => node('scripts/build-engine.mjs').on('exit', (code) => done(code === 0)));

let timer, running = false, again = false;
async function rebuild() {
  if (running) { again = true; return; }
  running = true;
  do {
    again = false;
    const start = Date.now();
    console.log(await engine() ? `Editor rebuilt in ${Date.now() - start} ms` : 'Editor build failed, waiting for the next change');
  } while (again);
  running = false;
}

// Watching starts first, so changes made during the first build are not lost.
watch('src', { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(rebuild, 100); });
await rebuild();
// Next.js renders the pages again by itself, so only the reload is needed.
let pages;
watch('pages', { recursive: true }, () => { clearTimeout(pages); pages = setTimeout(() => writeFileSync('public/engine/version.json', JSON.stringify({ version: `pages-${Date.now()}` })), 300); });
// Only this computer can open the pages. To test on a phone in the same network: npm run dev -- -H 0.0.0.0
const args = process.argv.slice(2), host = args.some((a) => /^(-H|--hostname)/.test(a)) ? [] : ['-H', 'localhost'];
const next = node('node_modules/next/dist/bin/next', 'dev', ...host, ...args);
next.on('exit', (code) => process.exit(code ?? 0));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => next.kill(s));
