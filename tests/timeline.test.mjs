// The timeline above the lists. The time zone is fixed before the first date is made.
process.env.TZ = 'America/New_York';
import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './helpers.mjs';

const sum = (l) => l.reduce((a, r) => a + r.n, 0);
const total = async (s, kind, filter) => (await s.call('page', { kind, filter, offset: 0, limit: 1000 })).total;

test('notes by month: time zone, search, order, missing dates', async () => {
  const s = await open(), db = s.b.db, periods = (filter) => s.call('periods', { kind: 'notes', filter });
  await s.call('notesDelete', { filter: {} });
  const add = async (title, created) => { const id = await s.call('noteCreate', { title, content: '', tags: [] }); db.run('UPDATE Note SET Created=?,LastModified=? WHERE NoteId=?', [created, '2025-01-01T00:00:00Z', id]); return id; };
  const a = await add('apple', '2024-01-01T02:00:00Z'), b = await add('pear', '2024-01-01T12:00:00Z'), c = await add('apple pie', '2024-01-31T23:30:00-0500'), d = await add('apple cake', '2024-03-05T12:00:00Z');
  await add('apple without a date', ''); await add('apple with a bad date', 'yesterday'); db.rev++;
  assert.deepEqual(await periods({}), [{ v: '2023-12', n: 1 }, { v: '2024-01', n: 2 }, { v: '2024-03', n: 1 }]);
  assert.deepEqual(await periods({ q: 'apple' }), [{ v: '2023-12', n: 1 }, { v: '2024-01', n: 1 }, { v: '2024-03', n: 1 }]);
  assert.deepEqual(await periods({ q: 'apple', when: '2024-03' }), await periods({ q: 'apple' }), 'the chosen month does not hide the others');
  assert.deepEqual(await periods({ q: 'nothing like this' }), []);
  assert.deepEqual(await s.call('ids', { kind: 'notes', filter: { when: '2024' } }), [d, c, b], 'newest created first');
  assert.deepEqual(await s.call('ids', { kind: 'notes', filter: { when: '2023-12' } }), [a]);
  assert.deepEqual(await s.call('ids', { kind: 'notes', filter: { when: '2024-01', q: 'apple' } }), [c]);
  assert.deepEqual(await s.call('ids', { kind: 'notes', filter: { year: 2024, sort: 'title' } }), [a, d, c, b], 'filters saved before keep working');
  // An action on everything found touches only the chosen month.
  await s.call('notesDelete', { filter: { when: '2024-01' } }); assert.equal(await total(s, 'notes', {}), 4); assert.equal(await total(s, 'notes', { when: '2024-01' }), 0);
});

test('highlights, bookmarks and answers by the issue of the magazine', async () => {
  const s = await open(), db = s.b.db;
  const at = (issue, doc) => db.insert("INSERT INTO Location(DocumentId,IssueTagNumber,KeySymbol,MepsLanguage,Type) VALUES(?,?,'w',0,0)", [doc, issue]);
  const x = at(20240300, 1), y = at(20240515, 2), z = at(20230000, 3), odd = at(5, 4); let n = 1000;
  for (const l of [x, x, y, z, odd]) db.run('INSERT INTO UserMark VALUES(?,1,?,0,?,1)', [++n, l, 'g' + n]);
  db.run("INSERT INTO InputField VALUES(?,'t','answer')", [x]); db.run("INSERT INTO Bookmark(LocationId,PublicationLocationId,Slot,Title) VALUES(?,?,0,'b')", [y, y]); db.rev++;
  assert.deepEqual(await s.call('periods', { kind: 'marks' }), [{ v: '2023-01', n: 1 }, { v: '2024-03', n: 2 }, { v: '2024-05', n: 1 }]);
  assert.deepEqual(await s.call('periods', { kind: 'fields' }), [{ v: '2024-03', n: 1 }]); assert.deepEqual(await s.call('periods', { kind: 'bookmarks' }), [{ v: '2024-05', n: 1 }]);
  for (const [kind, when, want] of [['marks', '2024', 3], ['marks', '2023-01', 1], ['marks', '2024-04', 0], ['fields', '2024-03', 1], ['bookmarks', '2024-05', 1]]) assert.equal(await total(s, kind, { when }), want, kind + when);
});

test('every column leads to as many items as it shows, also in a large library', async () => {
  const s = await open(2500), log = {}, clock = async (n, f) => { const t = performance.now(), r = await f(); log[n] = Math.round(performance.now() - t); return r; };
  const all = await clock('all', () => s.call('periods', { kind: 'notes', filter: {} })); assert.equal(sum(all), 35000);
  const found = await clock('search', () => s.call('periods', { kind: 'notes', filter: { q: 'patience' } })); assert.equal(sum(found), await total(s, 'notes', { q: 'patience' }));
  await clock('month', () => total(s, 'notes', { when: all[5].v })); await clock('marks', () => s.call('periods', { kind: 'marks', filter: { color: 1 } }));
  for (const r of all.slice(0, 12)) assert.equal(await total(s, 'notes', { when: r.v }), r.n);
  console.log(JSON.stringify(log)); for (const k in log) assert.ok(log[k] < 1500, k + ' ' + log[k]);
});
