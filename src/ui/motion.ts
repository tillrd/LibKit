// Movement. Everything here is decoration: the data and the focus have already changed when it starts, so nothing waits for it.
// Browsers without Element.animate and people who asked for less movement simply see the result.
import { useEffect, useRef, useState } from 'preact/hooks';

export const EASE = 'cubic-bezier(.32,.72,0,1)';
const wants = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
export const calm = () => typeof Element.prototype.animate !== 'function' || document.documentElement.hasAttribute('data-still') || wants('(prefers-reduced-motion: reduce)');
export const phone = () => wants('(max-width: 767px)');
export const sheet = () => wants('(max-width: 599px)');
const dir = () => (document.documentElement.dir === 'rtl' ? -1 : 1);
/** Sideways shift that follows the reading direction. */
export const side = (n: number, unit = '%') => `translateX(${n * dir()}${unit})`;
export function play(el: Element | null, frames: any[], ms: number, easing = EASE) { if (el && !calm()) el.animate(frames, { duration: ms, easing }); }

let fades = 0;
/** One theme melts into the other. Browsers without view transitions move each colour instead. */
export function fadeTheme(change: () => void) {
  const d = document as any, c = document.documentElement.classList;
  if (calm()) { change(); return; }
  // The timer lets the button and the settings redraw before the new picture is taken
  if (d.startViewTransition) { d.startViewTransition(() => { change(); return new Promise((r) => setTimeout(r, 0)); }).ready.catch(() => {}); return; }
  const n = ++fades; c.add('fading'); document.body.getBoundingClientRect(); change(); setTimeout(() => { if (n === fades) c.remove('fading'); }, 500);
}

let turns = 0;
/** The page melts into the same page in another language. Browsers without view transitions dim it for a moment instead. */
export function fadeLang(change: () => void) {
  const d = document as any, c = document.documentElement.classList, app = document.getElementById('app');
  if (calm() || !app) { change(); return; }
  if (d.startViewTransition) {
    const n = ++turns, end = () => { if (n === turns) c.remove('retelling'); };
    c.add('retelling');
    // The timer lets the whole page redraw before the new picture is taken
    const v = d.startViewTransition(() => { change(); return new Promise((r) => setTimeout(r, 0)); });
    v.ready.catch(() => {}); v.finished.then(end, end); return;
  }
  const out = app.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, easing: 'ease-in', fill: 'forwards' });
  let done = false;
  const turn = () => { if (done) return; done = true; change(); setTimeout(() => { out.cancel(); app.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }); }, 0); };
  // A hidden tab may never finish the movement, the language changes there all the same
  out.onfinish = turn; setTimeout(turn, 600);
}

/** Shows a removed piece of the page for a moment while it leaves. It can be neither touched, focused nor read aloud. */
export function leave(el: HTMLElement, parent: Element, moves: [Element, any[]][], ms: number) {
  el.setAttribute('aria-hidden', 'true'); el.setAttribute('inert', ''); el.style.pointerEvents = 'none';
  parent.appendChild(el);
  moves.forEach(([e, frames]) => e.animate(frames, { duration: ms, easing: EASE, fill: 'forwards' }));
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, ms);
}

// A file opens: the book from the logo appears while the file is read, opens, lets the highlights out and flies to its place in the header.
let book: HTMLElement | null = null, born = 0;
const run = (e: Element | null, frames: any[], duration: number, delay = 0, fill = 'both', easing = EASE) => { if (e) e.animate(frames, { duration, delay, easing, fill } as any); };
const drop = (e: HTMLElement) => { if (e.parentNode) e.parentNode.removeChild(e); };
const COVER = 'M7.25 2h13v15h-13a3.5 3.5 0 00-3.5 3.5v-15A3.5 3.5 0 017.25 2z', SPRING = 'cubic-bezier(.3,1.25,.5,1)';

export function bookRead(shape: string, ribbon: string) {
  if (book || calm()) return;
  const el = book = document.createElement('div'), top = document.querySelector('.top');
  const line = (y: number, w: number, c = 0) => `<path d="M8 ${y}h${w}" class="${c ? 'ink' + c : 'line'}"/>`, svg = (s: string, c = '') => `<svg class="${c}" viewBox="0 0 24 24">${s}</svg>`;
  el.className = 'opening'; el.setAttribute('aria-hidden', 'true'); born = Date.now();
  el.innerHTML = '<div class="veil"></div><div class="tome"><div class="beat">'
    + svg(`<path d="${shape}"/><path class="paper" d="M6 3h13.250v13H6z"/>${line(5.5, 9)}${line(8, 7, 1)}${line(10.5, 9.500)}${line(13, 5, 3)}`)
    + '<div class="sparks"></div>' + svg(`<path d="${COVER}"/><path class="paper clasp" d="${ribbon}"/>`, 'cover') + '</div></div>';
  const veil = el.firstChild as HTMLElement; if (top) veil.style.top = top.getBoundingClientRect().bottom + 'px';
  document.body.appendChild(el);
  run(veil, [{ opacity: 0 }, { opacity: 1 }], 200);
  run(el.querySelector('.beat'), [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], 240, 120, 'backwards', SPRING);
}
/** The file did not open: the start screen comes back. */
export function bookGone() {
  const el = book; if (!el) return;
  book = null; el.style.pointerEvents = 'none'; run(el, [{ opacity: 1 }, { opacity: 0 }], 180); setTimeout(() => drop(el), 180);
}
/** The new screen is already there and can be used. The first touch ends the show. */
export function bookOpen() {
  const el = book; if (!el) return;
  book = null; el.style.pointerEvents = 'none';
  const at = Math.max(0, 300 - (Date.now() - born)), ms = 1000, q = (s: string) => el.querySelector(s), tome = q('.tome')!, sparks = q('.sparks')!, logo = document.querySelector('.brand svg');
  const from = tome.getBoundingClientRect(), to = logo ? logo.getBoundingClientRect() : from, mid = (r: any) => [r.left + r.width / 2, r.top + r.height / 2], [x, y] = mid(from), [X, Y] = mid(to);
  const aside = `translate(${from.width * 0.2}px, 0) scale(1.06)`, shut = 'perspective(620px) rotateY(0deg)', wide = 'perspective(620px) rotateY(-158deg)';
  run(q('.cover'), [{ transform: shut, easing: EASE }, { transform: wide, offset: 0.4, easing: 'linear' }, { transform: wide, offset: 0.52, easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: shut, offset: 0.86 }, { transform: shut }], ms, at, 'both', 'linear');
  run(tome, [{ transform: 'none', easing: EASE }, { transform: aside, offset: 0.4, easing: 'linear' }, { transform: aside, offset: 0.52, easing: 'cubic-bezier(.6,0,.2,1)' }, { transform: `translate(${X - x}px, ${Y - y}px) scale(${to.width / from.width})` }], ms, at, 'both', 'linear');
  run(q('.clasp'), [{ opacity: 1 }, { opacity: 0 }], 90, at + 10);
  const N = 18, reach = Math.min(innerWidth * 0.46, innerHeight * 0.42, 340);
  for (let i = 0; i < N; i++) {
    const s = document.createElement('i'), a = (-170 + (160 * ((i * 7) % N)) / (N - 1)) * Math.PI / 180, r = reach * (0.55 + 0.45 * ((i * 5) % 7) / 6), dx = Math.cos(a) * r, dy = Math.sin(a) * r, tilt = Math.cos(a) * 24;
    s.className = 'c' + (1 + (i % 6)); s.style.width = 26 + ((i * 11) % 34) + 'px'; sparks.appendChild(s);
    run(s, [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.55 }, { opacity: 0, transform: `translate(${dx}px, ${dy}px) rotate(${tilt}deg)` }], 640, at + 170 + i * 11, 'both', 'cubic-bezier(.15,.7,.3,1)');
  }
  run(q('.veil'), [{ opacity: 1 }, { opacity: 0 }], 360, at + 480, 'both', 'ease-out');
  const rows = setTimeout(() => {
    const m = document.getElementById('main'), l = m ? m.querySelectorAll('.item') : [], list: ArrayLike<Element> = l.length || !m ? l : m.querySelectorAll('.page > *');
    for (let i = 0; i < list.length && i < 14; i++) run(list[i], [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], 420, 40 + i * 32, 'backwards');
    run(document.querySelector('.brand .ribbon'), [{ transform: 'translateY(-9px)' }, { transform: 'none' }], 480, at + ms - (at + 450) - 30, 'backwards', SPRING);
  }, at + 450);
  const end = () => { clearTimeout(rows); clearTimeout(last); ['mousedown', 'touchstart', 'keydown'].forEach((k) => document.removeEventListener(k, end, true)); drop(el); }, last = setTimeout(end, at + ms);
  ['mousedown', 'touchstart', 'keydown'].forEach((k) => document.addEventListener(k, end, true));
}

/** Counts up once, when it first appears. */
export function Count({ n, show }: { n: number; show: (n: number) => string }): any {
  const [at, setAt] = useState(calm() || n < 2 ? 1 : 0), id = useRef(0);
  useEffect(() => {
    if (at === 1) return;
    const from = Date.now(), tick = () => { const p = Math.min(1, (Date.now() - from) / 600); setAt(1 - Math.pow(1 - p, 3)); if (p < 1) id.current = requestAnimationFrame(tick); };
    id.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id.current);
  }, []);
  return show(Math.round(n * at));
}
