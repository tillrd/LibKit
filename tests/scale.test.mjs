import test from 'node:test';
import assert from 'node:assert/strict';
import { open, reopen } from './helpers.mjs';

test('large library: 100 000 highlights and 35 000 notes', async () => {
  const log = {}, time = async (n, f) => { const t = performance.now(), r = await f(); log[n] = Math.round(performance.now() - t); return r; };
  const s = await time('create', () => open(2500)), saved = await time('save', () => s.call('save')), b = await time('open', () => reopen(saved));
  await time('list', () => b.call('page', { kind: 'notes', filter: {}, offset: 0, limit: 100 }));
  await time('scroll', () => b.call('page', { kind: 'notes', filter: {}, offset: 30000, limit: 100 }));
  await time('search', () => b.call('page', { kind: 'notes', filter: { q: 'patience' }, offset: 0, limit: 100 }));
  await time('marks', () => b.call('page', { kind: 'marks', filter: {}, offset: 90000, limit: 100 }));
  await time('recolor', () => b.call('marksColor', { filter: { color: 1 }, color: 2 })); await time('tag', () => b.call('notesTag', { filter: {}, create: 'All' }));
  await time('undo', () => b.call('undo')); await time('check', () => b.call('check')); await time('similar', () => b.call('similar', {}));
  await time('changes', () => b.call('changes', {})); await time('delete', () => b.call('notesDelete', { filter: {} })); await time('stats', () => b.call('stats'));
  const id = await b.call('otherOpen', { file: saved.blob, name: 'o' }); await time('merge', () => b.call('take', { id, policy: 'newest' }));
  console.log(JSON.stringify({ sizeMB: +(saved.blob.size / 1e6).toFixed(1), ms: log }));
  assert.ok(log.scroll < 200 && log.search < 1500 && log.list < 1500);
});
