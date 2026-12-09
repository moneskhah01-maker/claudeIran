import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBacklinks, READ_MORE } from '../backlinks.mjs';

const post = (slug, extra = '') => `---\nslug: ${slug}\n---\n\nمتن ${slug}.${extra}\n\n## بخش\n\nمتن.\n\n## سؤالات متداول\n\n### پرسش؟\nپاسخ.\n`;

test('back-links go before the FAQ, once, only into existing older posts', () => {
  const md = new Map([['old-a', post('old-a')], ['old-b', post('old-b', ' [قبلاً](/blog/new-x/)')], ['new-x', post('new-x')]]);
  const out = applyBacklinks(md, [{ slug: 'new-x', title: 'عنوان [تازه]', from: ['old-a', 'old-b', 'missing', 'new-x'] }]);
  assert.deepEqual([...out.keys()], ['old-a'], 'old-b already links, missing does not exist, no self-link');
  const a = out.get('old-a');
  assert.ok(a.includes(`> ${READ_MORE} [عنوان  تازه ](/blog/new-x/)`) || a.includes(`> ${READ_MORE} [عنوان تازه](/blog/new-x/)`));
  assert.ok(a.indexOf(READ_MORE) < a.indexOf('## سؤالات متداول'));
  // running again on the result adds nothing
  const again = applyBacklinks(new Map([['old-a', a], ['new-x', post('new-x')]]), [{ slug: 'new-x', title: 't', from: ['old-a'] }]);
  assert.equal(again.size, 0);
});

test('two new posts into one older post share one line', () => {
  const md = new Map([['old', post('old')], ['n1', post('n1')], ['n2', post('n2')]]);
  const out = applyBacklinks(md, [{ slug: 'n2', title: 'B', from: ['old'] }, { slug: 'n1', title: 'A', from: ['old'] }]);
  const o = out.get('old');
  assert.equal(o.split(READ_MORE).length, 2);
  assert.ok(o.indexOf('/blog/n1/') < o.indexOf('/blog/n2/'));
});
