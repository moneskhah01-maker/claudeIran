// Unit tests of the pipeline health check (cms/health.mjs) and the retired-model lists (cms/lint.mjs).
//   node --test cms/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createStore } from '../store.mjs';
import { healthProblems } from '../health.mjs';
import { modelRules, validModels } from '../lint.mjs';
import { writeJsonFile } from '../util.mjs';

const DAY = 86400e3;
const fresh = () => { const site = mkdtempSync(path.join(tmpdir(), 'cms-health-')); const data = path.join(site, 'cms'); mkdirSync(data); return { site, data, store: createStore(data) }; };
const keys = list => list.map(p => p.key);

test('a healthy pipeline has no problems', async () => {
  const { site, data, store } = fresh();
  const now = Date.now();
  await writeJsonFile(path.join(data, 'publisher-status.json'), { at: new Date(now - 60e3).toISOString(), state: 'idle' });
  await writeJsonFile(path.join(site, 'backup-status.json'), { at: new Date(now - 3600e3).toISOString(), ok: true, offsite: true });
  await writeJsonFile(path.join(data, 'mailbox-status.json'), { at: new Date(now - 600e3).toISOString(), ok: true });
  for (let i = 1; i <= 4; i++) await store.createPost({ slug: `p${i}`, title: `P${i}`, status: 'scheduled', kind: 'new', slot: new Date(now + i * 3 * DAY).toISOString(), verifiedAt: new Date(now - DAY).toISOString() });
  assert.deepEqual(await healthProblems({ store, dataDir: data, now }), []);
});

test('stale facts, failures, holds, low queue, pause, missing backup and silent jobs are reported', async () => {
  const { data, store } = fresh();
  const now = Date.now();
  await store.settings.update(s => ({ ...s, paused: true }));
  await writeJsonFile(path.join(data, 'publisher-status.json'), { at: new Date(now - 2 * 3600e3).toISOString(), state: 'idle' });
  await writeJsonFile(path.join(data, 'mailbox-status.json'), { at: new Date(now - 5 * 3600e3).toISOString(), ok: true, rejected: [{ at: new Date(now - DAY).toISOString(), file: 'x.json', slug: 'x', status: 422, error: 'gates' }] });
  // verified 20 days ago, goes live in 3 days -> 23 days old on publish day
  await store.createPost({ slug: 'stale', title: 'Stale', status: 'scheduled', kind: 'new', slot: new Date(now + 3 * DAY).toISOString(), verifiedAt: new Date(now - 20 * DAY).toISOString() });
  // the same post 10 days out is not reported yet (warning window is 7 days)
  await store.createPost({ slug: 'later', title: 'Later', status: 'scheduled', kind: 'new', slot: new Date(now + 10 * DAY).toISOString(), verifiedAt: new Date(now - 20 * DAY).toISOString() });
  await store.createPost({ slug: 'broken', title: 'Broken', status: 'failed', rev: 2, error: 'build failed' });
  await store.createPost({ slug: 'held', title: 'Held', status: 'approved', error: 'نگه داشته شد: منابع قدیمی' });
  const k = keys(await healthProblems({ store, dataDir: data, now }));
  for (const want of ['stale:stale', 'failed:broken:2', 'held:held', 'queue-low', 'queue-paused', 'publisher-silent', 'backup-missing', 'mailbox-silent', 'ingest:x.json']) assert.ok(k.includes(want), `missing ${want} in ${k}`);
  assert.ok(!k.includes('stale:later'));
  // the mailbox itself does not report its own silence
  assert.ok(!keys(await healthProblems({ store, dataDir: data, now, checkMailbox: false })).includes('mailbox-silent'));
});

test('backup problems: failed, old, not offsite', async () => {
  const { site, data, store } = fresh();
  const now = Date.now();
  const at = h => new Date(now - h * 3600e3).toISOString();
  await writeJsonFile(path.join(site, 'backup-status.json'), { at: at(1), ok: false, error: 'gpg' });
  assert.ok(keys(await healthProblems({ store, dataDir: data, now })).includes('backup-failed'));
  await writeJsonFile(path.join(site, 'backup-status.json'), { at: at(40), ok: true, offsite: true });
  assert.ok(keys(await healthProblems({ store, dataDir: data, now })).includes('backup-old'));
  await writeJsonFile(path.join(site, 'backup-status.json'), { at: at(1), ok: true, offsite: false, offsiteError: 'push' });
  assert.ok(keys(await healthProblems({ store, dataDir: data, now })).includes('backup-offsite'));
});

test('retired model lists: validation and the union of the release and mailbox copies', () => {
  assert.deepEqual(validModels({ retired: ['claude-x-1', 'not a model', 5], retiring: [{ id: 'claude-yy', on: '2027-01-22' }, { id: 'claude-zz', on: 'soon' }] }),
    { retired: ['claude-x-1'], retiring: [{ id: 'claude-yy', on: '2027-01-22' }] });
  const root = mkdtempSync(path.join(tmpdir(), 'cms-models-'));
  mkdirSync(path.join(root, 'cms'));
  writeFileSync(path.join(root, 'cms', 'models.json'), JSON.stringify({ retired: ['claude-aa'], retiring: [{ id: 'claude-bb', on: '2027-02-01' }] }));
  const data = mkdtempSync(path.join(tmpdir(), 'cms-models-data-'));
  writeFileSync(path.join(data, 'models.json'), JSON.stringify({ retired: ['claude-aa', 'claude-cc'], retiring: [{ id: 'claude-bb', on: '2027-01-15' }] }));
  const r = modelRules(root, data);
  assert.deepEqual(r.retired.sort(), ['claude-aa', 'claude-cc']);
  assert.deepEqual(r.retiring, [{ id: 'claude-bb', on: '2027-01-15' }]); // the earlier date wins
  assert.deepEqual(modelRules(root, path.join(data, 'missing')).retired, ['claude-aa']);
});

test('the shipped models.json is valid and names no ID used by live posts', async () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');
  const r = modelRules(root, null);
  assert.ok(r.retired.length >= 5 && r.retiring.length >= 1);
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = path.join(root, 'content', 'blog');
  for (const f of readdirSync(dir).filter(f => f.endsWith('.md'))) {
    const md = readFileSync(path.join(dir, f), 'utf8');
    for (const id of [...r.retired, ...r.retiring.map(x => x.id)]) assert.ok(!md.includes(id), `${f} names ${id}`);
  }
});
