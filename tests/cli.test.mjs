import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open } from './helpers.mjs';

const dir = mkdtempSync(join(tmpdir(), 'libkit-')), at = (n) => join(dir, n);
const run = (args, env = {}) => { const r = spawnSync(process.execPath, ['cli/libkit.mjs', ...args], { encoding: 'utf8', env: { ...process.env, ...env } }); return { code: r.status, text: r.stdout + r.stderr }; };
const a = at('a.jwlibrary');
writeFileSync(a, Buffer.from(await (await (await open()).call('save')).blob.arrayBuffer()));
const before = readFileSync(a), count = (f, table = 'Note') => +run(['sql', f, `SELECT count(*) FROM ${table}`]).text.trim().split('\n').pop();

test('command line: read, change, never overwrite', () => {
  assert.equal(run(['help']).code, 0);
  assert.equal(run(['info']).code, 2);
  assert.equal(run(['nonsense', a]).code, 2);
  assert.equal(JSON.parse(run(['info', a]).text).counts.notes, count(a));
  const n = count(a);
  assert.ok(n > 1);
  assert.match(run(['sql', a, "UPDATE Note SET Title='X'"]).text, /Nothing was saved/);
  assert.equal(run(['sql', a, "UPDATE Note SET Title='X'", '-o', at('x.jwlibrary')]).code, 0);
  assert.match(run(['sql', at('x.jwlibrary'), "SELECT count(*) FROM Note WHERE Title='X'"]).text, new RegExp(`\\n${n}\\n`));
  const again = run(['repair', a, '-o', at('x.jwlibrary')]);
  assert.equal(again.code, 2); assert.match(again.text, /already exists/);
  assert.equal(run(['repair', a, '-o', at('r.jwlibrary')]).code, 0);
  assert.equal(run(['check', at('r.jwlibrary')]).code, 0);
  assert.deepEqual(readFileSync(a), before);
});

test('command line: merge, export, password, anonymous', () => {
  assert.equal(run(['merge', a, a, '-o', at('m.jwlibrary')]).code, 0);
  assert.equal(count(at('m.jwlibrary')), count(a)); assert.equal(count(at('m.jwlibrary'), 'UserMark'), count(a, 'UserMark'));
  for (const f of ['csv', 'json', 'md', 'txt', 'html', 'docx', 'obsidian']) assert.equal(run(['export', a, '--format', f, '-o', at('e.' + f)]).code, 0, f);
  assert.match(readFileSync(at('e.csv'), 'utf8'), /Patience/);
  assert.equal(run(['lock', a, '-o', at('l')], { BACKUP_PASSWORD: 'short' }).code, 2);
  assert.equal(run(['lock', a, '-o', at('l')], { BACKUP_PASSWORD: 'long password' }).code, 0);
  assert.equal(run(['info', at('l')], { BACKUP_PASSWORD: 'wrong password' }).code, 2);
  assert.equal(run(['unlock', at('l'), '-o', at('u.jwlibrary')], { BACKUP_PASSWORD: 'long password' }).code, 0);
  assert.equal(count(at('u.jwlibrary')), count(a));
  assert.equal(run(['anonymous', a, '-o', at('n.jwlibrary')]).code, 0);
  assert.doesNotMatch(run(['sql', at('n.jwlibrary'), 'SELECT Title,Content FROM Note']).text, /Patience|Small steps/);
  assert.deepEqual(readFileSync(a), before);
});
