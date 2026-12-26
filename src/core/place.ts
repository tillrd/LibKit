// Turns location columns into readable text and a jw.org link.
import type { Row } from './db';
import { languages } from './languages';

export function place(r: Row | undefined, books: string[]): string {
  if (!r || (r.pub == null && r.doc == null && r.book == null)) return '';
  const block = r.block == null || r.block === '' ? '' : String(r.block);
  if (r.book > 0) {
    const name = books[r.book - 1] || '#' + r.book;
    // Chapter 0 or none means a book introduction.
    return name + (r.chapter ? ' ' + r.chapter + (block && r.btype === 2 ? ':' + block : '') : '');
  }
  const issue = r.issue ? String(r.issue) : '';
  const when = issue.length >= 6 ? ` ${issue.slice(0, 4)}/${issue.slice(4, 6)}` : '';
  const base = r.ltitle ? String(r.ltitle).replace(/\s+/g, ' ') : (r.pub || '') + when || '#' + r.doc;
  return base + (r.ltitle && r.pub ? ` (${r.pub}${when})` : '') + (r.track ? ` · ${r.track}` : '') + (block ? ` · ¶ ${block}` : '');
}

export function link(r: Row | undefined): string {
  if (!r) return '';
  const l = languages()[r.lang == null ? 0 : r.lang];
  const wt = 'https://www.jw.org/finder?wtlocale=' + (l ? l.code : 'E');
  // Columns of a damaged or hostile file can hold text, and only numbers belong into the address.
  const int = (v: unknown) => { const n = Math.floor(Number(v)); return n > 0 && n < 1e15 ? n : 0; };
  const pad = (n: number, w: number) => ('000' + n).slice(-w);
  if (int(r.book)) {
    const c = int(r.chapter) || 1, base = `${wt}&bible=${pad(int(r.book), 2)}${pad(c, 3)}${pad((r.btype === 2 && int(r.block)) || 1, 3)}`;
    return r.pub ? `${base}&pub=${encodeURIComponent(r.pub)}` : base;
  }
  if (int(r.doc)) return `${wt}&docid=${int(r.doc)}${r.btype === 1 && int(r.block) ? '&par=' + int(r.block) : ''}`;
  return '';
}
