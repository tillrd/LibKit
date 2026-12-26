// Import and export of readable formats.
import type { Backup } from './backup';
import type { Row } from './db';
import type { Ops } from './ops';
import type { Query, Sel, Kind } from './query';
import { link, place } from './place';
import { nowIso, text, time, utf8, type Bytes } from './bytes';
import { makeEntry, writeZip } from './zip';

export type Format = 'csv' | 'json' | 'md' | 'obsidian' | 'docx' | 'html' | 'txt';
export interface ExportArgs extends Sel { kind: Exclude<Kind, 'tags' | 'media'>; format: Format; books: string[]; names: string[]; title: string; rtl?: boolean }

const xml = (s: unknown) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A leading = + - or @ would run as a formula in spreadsheet apps, so it gets an apostrophe. */
const cell = (v: unknown) => { let s = v == null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const day = (s: string) => { const t = time(s); return t ? new Date(t).toISOString().slice(0, 10) : ''; };

export function exportData(b: Backup, q: Query, a: ExportArgs): { blob: Blob; ext: string } {
  const ids = q.resolve(a.kind, a);
  const tagNames: { [id: string]: string } = {};
  for (const t of b.db.all('SELECT TagId id,Name n FROM Tag')) tagNames[t.id] = t.n;
  const rows: Row[] = [];
  for (let i = 0; i < ids.length; i += 2000) for (const r of q.rows(a.kind, ids.slice(i, i + 2000), true)) {
    const o: Row = { place: place(r, a.books), publication: r.pub || '', language: r.lang == null ? '' : r.lang, link: link(r) };
    if (a.kind === 'notes') rows.push({ title: r.title || '', content: r.content || '', tags: String(r.tags || '').split(',').filter(Boolean).map((t) => tagNames[t]), color: r.color == null ? '' : a.names[r.color], created: r.created, modified: r.modified, ...o, guid: r.guid });
    else if (a.kind === 'marks') rows.push({ color: a.names[r.color], ...o });
    else if (a.kind === 'bookmarks') rows.push({ title: r.title, content: r.snippet || '', slot: r.slot + 1, ...o });
    else rows.push({ content: r.value, field: r.field, ...o });
  }
  const T = 'text/plain;charset=utf-8';
  const head = (r: Row) => r.title || r.place || r.color || '—';
  const meta = (r: Row) => [r.title ? r.place : '', r.tags && r.tags.length ? r.tags.map((t: string) => '#' + t.replace(/\s+/g, '_')).join(' ') : '', r.color && head(r) !== r.color ? r.color : '', day(r.created)].filter(Boolean).join('  |  ');
  if (a.format === 'json') return { ext: 'json', blob: new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' }) };
  if (a.format === 'csv') {
    const cols = rows.length ? Object.keys(rows[0]) : ['title', 'content', 'tags'];
    return { ext: 'csv', blob: new Blob(['\ufeff' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(Array.isArray(r[c]) ? r[c].join('; ') : r[c])).join(','))].join('\r\n')], { type: 'text/csv;charset=utf-8' }) };
  }
  if (a.format === 'txt') return { ext: 'txt', blob: new Blob([rows.map((r) => [head(r), meta(r), r.content].filter(Boolean).join('\n')).join('\n\n———\n\n')], { type: T }) };
  if (a.format === 'md') return { ext: 'md', blob: new Blob([`# ${a.title}\n\n` + rows.map((r) => `## ${head(r)}\n\n${r.link ? `[${String(r.place).replace(/[[\]\\]/g, '\\$&')}](${r.link})\n\n` : ''}${r.content ? r.content + '\n\n' : ''}${meta(r) ? `*${meta(r)}*\n` : ''}`).join('\n')], { type: 'text/markdown;charset=utf-8' }) };
  if (a.format === 'obsidian') {
    const used: { [n: string]: number } = Object.create(null), y = (s: unknown) => JSON.stringify(String(s == null ? '' : s));
    return { ext: 'zip', blob: writeZip(rows.map((r) => {
      let n = String(head(r)).replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80) || 'note';
      const k = n.toLowerCase(); used[k] = (used[k] || 0) + 1; if (used[k] > 1) n += ` (${used[k]})`;
      const tags = (r.tags || []).map((t: string) => y(t.replace(/\s+/g, '-')));
      return makeEntry(n + '.md', utf8(`---\ntitle: ${y(r.title || '')}\ntags: [${tags.join(', ')}]\nplace: ${y(r.place)}\nlink: ${y(r.link)}\ncreated: ${y(r.created)}\nmodified: ${y(r.modified)}\nguid: ${y(r.guid)}\n---\n\n${r.content || ''}\n`));
    })) };
  }
  if (a.format === 'html') {
    const body = rows.map((r) => `<article><h2>${xml(head(r))}</h2>${meta(r) ? `<p class="meta">${xml(meta(r))}</p>` : ''}${r.content ? `<div>${xml(r.content).replace(/\n/g, '<br>')}</div>` : ''}</article>`).join('');
    return { ext: 'html', blob: new Blob([body], { type: 'text/html;charset=utf-8' }) };
  }
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', bidi = a.rtl ? '<w:bidi/>' : '', rt = a.rtl ? '<w:rtl/>' : '';
  const para = (s: string, pr = '', rp = '') => `<w:p><w:pPr>${pr}${bidi}</w:pPr><w:r><w:rPr>${rp}${rt}</w:rPr>${s.split('\n').map((x) => `<w:t xml:space="preserve">${xml(x)}</w:t>`).join('<w:br/>')}</w:r></w:p>`;
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}"><w:body>${para(a.title, '<w:pStyle w:val="Title"/>')}${rows.map((r) => para(head(r), '<w:pStyle w:val="Heading1"/>') + (meta(r) ? para(meta(r), '', '<w:color w:val="666666"/><w:sz w:val="18"/>') : '') + (r.content ? para(r.content) : '')).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const style = (id: string, name: string, sz: number, extra = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="80"/>${extra}</w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', P = 'application/vnd.openxmlformats-officedocument.wordprocessingml.', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return { ext: 'docx', blob: new Blob([writeZip([
    makeEntry('[Content_Types].xml', utf8(`${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${P}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${P}styles+xml"/></Types>`)),
    makeEntry('_rels/.rels', utf8(`${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`)),
    makeEntry('word/_rels/document.xml.rels', utf8(`${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/></Relationships>`)),
    makeEntry('word/styles.xml', utf8(`${X}<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:sz w:val="22"/></w:rPr></w:style>${style('Title', 'Title', 40)}${style('Heading1', 'heading 1', 26, '<w:outlineLvl w:val="0"/>')}</w:styles>`)),
    makeEntry('word/document.xml', utf8(doc)),
  ])], { type: P + 'document' }) };
}

export interface NewNote { title: string; content: string; tags: string[]; created?: string; modified?: string; guid?: string }

export function parseCsv(s: string): string[][] {
  s = s.replace(/^\ufeff/, '');
  const first = s.split(/\r?\n/, 1)[0], sep = [',', ';', '\t'].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], f = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') f += c; else if (s[i + 1] === '"') { f += '"'; i++; } else quoted = false; }
    else if (c === '"' && !f) quoted = true;
    else if (c === sep) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const split = (s: string) => s.replace(/^\[|\]$/g, '').split(/[;,]/).map((t) => t.trim().replace(/^["'#]+|["']+$/g, '')).filter(Boolean);
const COLS: { [k in keyof NewNote]-?: RegExp } = { title: /^(title|name|heading|заголовок|название|título)$/i, content: /^(content|text|note|body|текст|заметка|contenido|texto|nota)$/i, tags: /^(tags?|labels?|теги?|метки|etiquetas?)$/i, created: /^(created|date|дата|создано|fecha)$/i, modified: /^(modified|updated|lastmodified|изменено)$/i, guid: /^(guid)$/i };

export function parseNotes(name: string, data: Bytes): NewNote[] {
  const s = text(data).replace(/^\ufeff/, ''), base = name.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  if (/\.json$/i.test(name)) {
    let j: any;
    try { j = JSON.parse(s); } catch { throw Object.assign(new Error('badImport'), { code: 'badImport', info: name }); }
    return (Array.isArray(j) ? j : j.notes || []).filter((x: any) => x && (x.title || x.content)).map((x: any) => ({ title: String(x.title || ''), content: String(x.content || ''), tags: Array.isArray(x.tags) ? x.tags.map(String) : split(String(x.tags || '')), created: x.created, modified: x.modified, guid: x.guid }));
  }
  if (/\.(csv|tsv)$/i.test(name)) {
    const rows = parseCsv(s);
    if (!rows.length) return [];
    const at: { [k: string]: number } = {};
    rows[0].forEach((h, i) => { for (const k in COLS) if (at[k] === undefined && COLS[k as keyof NewNote].test(h.trim())) at[k] = i; });
    const headed = at.title !== undefined || at.content !== undefined;
    if (!headed) { if (rows[0].length > 1) { at.title = 0; at.content = 1; at.tags = 2; } else at.content = 0; }
    const g = (r: string[], k: string) => (at[k] === undefined ? '' : r[at[k]] || '').replace(/^'(?=[=+\-@\t\r])/, '');
    return rows.slice(headed ? 1 : 0).map((r) => ({ title: g(r, 'title'), content: g(r, 'content'), tags: split(g(r, 'tags')), created: g(r, 'created') || undefined, modified: g(r, 'modified') || undefined, guid: g(r, 'guid') || undefined })).filter((n) => n.title || n.content);
  }
  const n: NewNote = { title: base, content: s.trim(), tags: [] };
  const fm = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(s);
  if (fm && /\.(md|markdown)$/i.test(name)) {
    n.content = s.slice(fm[0].length).trim();
    let list = '';
    for (const l of fm[1].split(/\r?\n/)) {
      const m = /^(\w+):\s*(.*)$/.exec(l), li = /^\s*-\s+(.+)$/.exec(l);
      if (li && list === 'tags') { n.tags.push(...split(li[1])); continue; }
      if (!m) continue;
      list = m[1].toLowerCase();
      let v = m[2]; if (/^".*"$/.test(v)) try { v = JSON.parse(v); } catch { v = v.slice(1, -1); }
      if (list === 'title') n.title = v; else if (list === 'tags') n.tags = split(v); else if (list === 'created') n.created = v; else if (list === 'modified') n.modified = v; else if (list === 'guid') n.guid = v || undefined;
    }
  } else if (/\.(md|markdown)$/i.test(name)) {
    const h = /^#\s+(.+)\r?\n+/.exec(n.content);
    if (h) { n.title = h[1].trim(); n.content = n.content.slice(h[0].length).trim(); }
  }
  return n.title || n.content ? [n] : [];
}

export function importNotes(b: Backup, ops: Ops, notes: NewNote[], tag?: string): { added: number; updated: number; skipped: number } {
  const iso = (s?: string) => { const t = time(s); return t ? new Date(t).toISOString().slice(0, 19) + 'Z' : ''; };
  return b.db.tx('import', () => {
    const r = { added: 0, updated: 0, skipped: 0 }, now = nowIso(), ids: { [n: string]: number } = Object.create(null);
    const tid = (n: string) => ids[n] || (ids[n] = ops.tagId(1, n));
    for (const n of notes) {
      const have = n.guid && b.db.one("SELECT NoteId id,ifnull(Title,'') t,ifnull(Content,'') c FROM Note WHERE Guid=?", [n.guid]);
      let id: number;
      if (have) {
        id = have.id;
        if (have.t === n.title && have.c === n.content) r.skipped++;
        else { b.db.run('UPDATE Note SET Title=?,Content=?,LastModified=? WHERE NoteId=?', [n.title, n.content, now, id]); r.updated++; }
      } else { id = ops.addNote(n.title, n.content, iso(n.created) || now, iso(n.modified) || iso(n.created) || now, n.guid); r.added++; }
      for (const t of n.tags.concat(tag ? [tag] : [])) if (t.trim()) ops.tagOn(tid(t.trim()), 'NoteId', id);
    }
    return r;
  });
}
