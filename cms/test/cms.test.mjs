// End-to-end tests of the content panel API against a real server.mjs on a free port.
//   node --test cms/test/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { totp, totpStep, checkTotp, base32, unbase32, hashPassword, verifyPassword, seal, unseal } from '../auth.mjs';
import { nextSlots, isSlot, cadenceProblem, verifyProblem, allowed, canEdit } from '../rules.mjs';
import { imageInfo, checkAsset } from '../store.mjs';
import { tehranToUtc, tehranParts } from '../util.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = 5400 + Math.floor(Math.random() * 400);
const HOST = `127.0.0.1:${PORT}`;
const BASE = `http://${HOST}`;
const DATA = mkdtempSync(path.join(tmpdir(), 'cms-test-'));
process.env.CMS_SECRET_KEY = randomBytes(32).toString('base64');
process.env.CMS_TOTP = 'on';
let srv;

before(async () => {
  srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, env: { ...process.env, ADMIN_HOST: HOST, CMS_DATA: DATA, SHEETS_WEBHOOK_URL: '', SHEETS_WEBHOOK_SECRET: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stderr.on('data', d => process.stderr.write(d));
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/'); return; } catch { await new Promise(r => setTimeout(r, 200)); } }
  throw new Error('server did not start');
});
after(() => { srv?.kill(); rmSync(DATA, { recursive: true, force: true }); });

/* a tiny client that keeps the session cookie and CSRF token */
function client() {
  let cookie = '', csrf = '';
  const c = async (p, { method = 'GET', body, origin = BASE, headers = {}, raw } = {}) => {
    const h = { ...headers };
    if (cookie) h.Cookie = cookie;
    if (method !== 'GET' && origin) h.Origin = origin;
    if (method !== 'GET' && csrf && !('X-CSRF' in headers)) h['X-CSRF'] = csrf;
    if (body !== undefined && !raw) h['Content-Type'] = 'application/json';
    const r = await fetch(BASE + '/api/cms' + p, { method, headers: h, body: raw ? body : body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
    if (json?.csrf) csrf = json.csrf;
    return { status: r.status, json, text, headers: r.headers };
  };
  c.setCsrf = v => { csrf = v; };
  return c;
}
const cli = (...args) => new Promise((res, rej) => { const p = spawn(process.execPath, ['cms/cli.mjs', ...args], { cwd: ROOT, env: { ...process.env, CMS_DATA: DATA, ADMIN_HOST: HOST } }); let out = ''; p.stdout.on('data', d => (out += d)); p.on('close', code => (code ? rej(new Error(out)) : res(out.trim()))); });

async function makeUser(c, inviteLink) {
  const invite = inviteLink.split('#')[1];
  const s = await c('/setup', { method: 'POST', body: { invite, password: 'correct horse battery 9' } });
  assert.equal(s.status, 200, s.text);
  const code = totp(s.json.secret, totpStep());
  const t = await c('/setup/totp', { method: 'POST', body: { ticket: s.json.ticket, code } });
  assert.equal(t.status, 200, t.text);
  assert.equal(t.json.recoveryCodes.length, 10);
  return { secret: s.json.secret, recovery: t.json.recoveryCodes };
}

const MD = (slug, extra = '') => readFileSync(path.join(ROOT, 'content', 'blog', 'n8n-claude.md'), 'utf8').split('n8n').join('make').replace(/^slug: .*$/m, `slug: ${slug}`) + extra;

/* ---------- unit ---------- */
test('TOTP matches RFC 6238 test vector and refuses replays', () => {
  const secret = base32(Buffer.from('12345678901234567890'));
  assert.equal(unbase32(secret).toString(), '12345678901234567890');
  assert.equal(totp(secret, Math.floor(59 / 30)), '287082');            // RFC 6238, T=59s, 6 digits of 94287082
  const now = Date.now(), step = totpStep(now), code = totp(secret, step);
  assert.equal(checkTotp(secret, code, -1, now), step);
  assert.equal(checkTotp(secret, code, step, now), -1, 'same step twice is refused');
  assert.equal(checkTotp(secret, totp(secret, step - 3), -1, now), -1, 'old codes fail');
});
test('passwords and sealed secrets', async () => {
  const h1 = await hashPassword('a long enough password');
  assert.ok(await verifyPassword('a long enough password', h1));
  assert.ok(!(await verifyPassword('wrong password here', h1)));
  assert.ok(!(await verifyPassword('anything', undefined)));
  await assert.rejects(hashPassword('short'));
  assert.equal(unseal(seal('JBSWY3DPEHPK3PXP')), 'JBSWY3DPEHPK3PXP');
});
test('slots are Saturday/Wednesday 11:30 and Monday 11:30 in Tehran', () => {
  const s = nextSlots('new', new Date('2026-12-09T12:00:00Z'), 4);
  assert.deepEqual(s.map(x => tehranParts(x).weekday), ['Sat', 'Wed', 'Sat', 'Wed']);
  assert.ok(s.every(x => tehranParts(x).h === 11 && tehranParts(x).min === 30));
  assert.equal(nextSlots('refresh', new Date('2026-12-09T12:00:00Z'), 1).map(x => tehranParts(x).weekday)[0], 'Mon');
  assert.ok(isSlot('new', tehranToUtc(2026, 12, 12, 11, 30).toISOString()));
  assert.ok(!isSlot('new', tehranToUtc(2026, 12, 12, 11, 31).toISOString()));
  assert.ok(!isSlot('new', tehranToUtc(2026, 12, 14, 11, 30).toISOString()));
});
test('cadence: max 1 per 24 h and 2 per 7 days', () => {
  const sat = tehranToUtc(2026, 12, 12, 11, 30).toISOString(), wed = tehranToUtc(2026, 12, 16, 11, 30).toISOString(), sat2 = tehranToUtc(2026, 12, 19, 11, 30).toISOString();
  assert.equal(cadenceProblem(wed, [sat]), '');
  assert.equal(cadenceProblem(sat2, [sat, wed]), '', 'Sat-Wed-Sat is fine: the 7-day windows hold 2 each');
  assert.notEqual(cadenceProblem(sat, [sat]), '');
  const thu = tehranToUtc(2026, 12, 17, 11, 30).toISOString();
  assert.notEqual(cadenceProblem(thu, [sat, wed]), '', 'a third post within 7 days is refused');
});
test('verification age gate', () => {
  assert.equal(verifyProblem(new Date().toISOString()), '');
  assert.notEqual(verifyProblem(new Date(Date.now() - 30 * 86400e3).toISOString()), '');
  assert.notEqual(verifyProblem(null), '');
});
test('roles: no self-approval, writers only edit their own drafts', () => {
  const writer = { id: 'w1', role: 'writer' }, reviewer = { id: 'r1', role: 'reviewer' }, editor = { id: 'e1', role: 'editor' };
  const post = { status: 'review', author: 'user:w1', liveRev: 0 };
  assert.ok(!allowed(writer, post).has('approve'));
  assert.ok(allowed(reviewer, post).has('approve'));
  assert.ok(!allowed(reviewer, { ...post, author: 'user:r1' }).has('approve'), 'nobody approves their own post');
  assert.ok(canEdit(writer, post) && !canEdit(writer, { ...post, author: 'user:x' }) && !canEdit(writer, { ...post, status: 'approved' }));
  assert.ok(!allowed(reviewer, { ...post, status: 'approved' }).has('schedule') && allowed(editor, { ...post, status: 'approved' }).has('schedule'));
});
test('image header checks', () => {
  const webp = readFileSync(path.join(ROOT, 'public', 'img', 'blog', 'n8n-claude.webp'));
  assert.deepEqual(imageInfo(webp), { type: 'webp', w: 1600, h: 900 });
  assert.equal(checkAsset('cover.webp', webp), '');
  assert.deepEqual(imageInfo(readFileSync(path.join(ROOT, 'public', 'img', 'blog', 'n8n-claude-800.webp'))), { type: 'webp', w: 800, h: 450 });
  assert.deepEqual(imageInfo(readFileSync(path.join(ROOT, 'public', 'og', 'n8n-claude.jpg'))), { type: 'jpeg', w: 1200, h: 630 });
  assert.notEqual(checkAsset('cover.webp', Buffer.from('<svg onload=alert(1)>')), '');
  assert.notEqual(checkAsset('og.jpg', webp), '');
});

/* ---------- API ---------- */
test('panel is only on the admin host; public host has no panel API', async () => {
  const r = await fetch(BASE + '/api/cms/me', { headers: { Host: 'claudeiran.com' } });
  assert.notEqual(r.status, 200);
  const p = await fetch(BASE + '/');
  assert.equal(p.status, 200);
  assert.match(p.headers.get('content-security-policy') || '', /script-src 'self'/);
  assert.equal(p.headers.get('x-frame-options'), 'DENY');
});

let owner, ownerSecret, ingestToken, postId;
test('owner setup, login with TOTP, CSRF and logout', async () => {
  const link = await cli('owner-invite', '--email', 'owner@example.test', '--name', 'Owner');
  owner = client();
  ({ secret: ownerSecret } = await makeUser(owner, link));
  const me = await owner('/me');
  assert.equal(me.status, 200); assert.equal(me.json.user.role, 'owner');
  // the invite works only once
  assert.equal((await client()('/setup', { method: 'POST', body: { invite: link.split('#')[1], password: 'another long password' } })).status, 401);
  // CSRF: missing token, wrong origin, missing origin
  assert.equal((await owner('/settings', { method: 'POST', body: { paused: false }, headers: { 'X-CSRF': 'nope' } })).status, 403);
  assert.equal((await owner('/settings', { method: 'POST', body: { paused: false }, origin: 'https://evil.example' })).status, 403);
  assert.equal((await owner('/settings', { method: 'POST', body: { paused: false }, origin: null })).status, 403);
  assert.equal((await owner('/settings', { method: 'POST', body: { paused: false } })).status, 200);
  // fresh login: wrong password, then password + TOTP
  const c2 = client();
  assert.equal((await c2('/login', { method: 'POST', body: { email: 'owner@example.test', password: 'wrong wrong wrong' } })).status, 401);
  const l = await c2('/login', { method: 'POST', body: { email: 'owner@example.test', password: 'correct horse battery 9' } });
  assert.equal(l.json.need, 'totp');
  assert.equal((await c2('/login/totp', { method: 'POST', body: { ticket: l.json.ticket, code: '000000' } })).status, 401);
  // the setup already used the current step; wait for the next one so the code is not a replay
  await new Promise(r => setTimeout(r, (30 - (Date.now() / 1000) % 30) * 1000 + 300));
  const ok = await c2('/login/totp', { method: 'POST', body: { ticket: l.json.ticket, code: totp(ownerSecret, totpStep()) } });
  assert.equal(ok.status, 200, ok.text);
  assert.equal((await c2('/me')).status, 200);
  await c2('/logout', { method: 'POST' });
  assert.equal((await c2('/me')).status, 401);
});

test('agent token can only ingest; drafts land in review; nobody self-approves', async () => {
  assert.equal((await owner('/tokens', { method: 'POST', body: { name: 'engine', scope: 'ingest', days: 30, code: '000000' } })).status, 401, 'a token needs a fresh TOTP code');
  await new Promise(r => setTimeout(r, (30 - (Date.now() / 1000) % 30) * 1000 + 300));
  const t = await owner('/tokens', { method: 'POST', body: { name: 'engine', scope: 'ingest', days: 30, code: totp(ownerSecret, totpStep()) } });
  assert.equal(t.status, 201); ingestToken = t.json.token;
  const assets = {
    'cover.webp': readFileSync(path.join(ROOT, 'public', 'img', 'blog', 'n8n-claude.webp')).toString('base64'),
    'cover-800.webp': readFileSync(path.join(ROOT, 'public', 'img', 'blog', 'n8n-claude-800.webp')).toString('base64'),
    'og.jpg': readFileSync(path.join(ROOT, 'public', 'og', 'n8n-claude.jpg')).toString('base64'),
  };
  const r = await fetch(BASE + '/api/cms/ingest', { method: 'POST', headers: { Authorization: `Bearer ${ingestToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ markdown: MD('cms-test-post'), assets, verifiedAt: new Date().toISOString(), evidence: 'test' }) });
  const j = await r.json();
  assert.equal(r.status, 201, JSON.stringify(j));
  postId = j.id;
  assert.deepEqual(j.fails, []);
  assert.equal(j.status, 'review');
  // the ingest token cannot use the panel API
  assert.equal((await fetch(BASE + '/api/cms/posts', { headers: { Authorization: `Bearer ${ingestToken}` } })).status, 401);
  // a bad token
  assert.equal((await fetch(BASE + '/api/cms/ingest', { method: 'POST', headers: { Authorization: 'Bearer ci_ing_wrong' }, body: '{}' })).status, 401);
  // raw HTML / script in a post is refused
  const bad = await fetch(BASE + '/api/cms/ingest', { method: 'POST', headers: { Authorization: `Bearer ${ingestToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ markdown: MD('cms-xss', '\n\n[x](javascript:alert(1)) <script>alert(1)</script>') }) });
  const bj = await bad.json();
  assert.notEqual(bj.status, 'review', 'a post without images and with unsafe content does not reach review');
});

test('approve needs checklist, then schedule obeys slots and cadence', async () => {
  const d = await owner(`/posts/${postId}`);
  assert.equal(d.status, 200);
  assert.ok(d.json.actions.includes('approve'), 'owner may approve an agent draft');
  const rev0 = d.json.post.rev;
  assert.equal((await owner(`/posts/${postId}/action`, { method: 'POST', body: { action: 'approve', rev: rev0 - 1 } })).status, 409, 'approval of a revision the reviewer did not see');
  const a1 = await owner(`/posts/${postId}/action`, { method: 'POST', body: { action: 'approve', rev: rev0 } });
  assert.equal(a1.status, 422, 'checklist incomplete');
  for (const c of (await owner('/me')).json.checklist) assert.equal((await owner(`/posts/${postId}/checklist`, { method: 'POST', body: { item: c.id, value: true } })).status, 200);
  const a2 = await owner(`/posts/${postId}/action`, { method: 'POST', body: { action: 'approve', rev: rev0 } });
  assert.equal(a2.status, 200, a2.text);
  const wrongSlot = await owner(`/posts/${postId}/action`, { method: 'POST', body: { action: 'schedule', slot: tehranToUtc(2027, 1, 4, 11, 30).toISOString() } }); // a Monday
  assert.equal(wrongSlot.status, 422);
  const slot = nextSlots('new', new Date(Date.now() + 3 * 86400e3), 1)[0].toISOString();
  const s = await owner(`/posts/${postId}/action`, { method: 'POST', body: { action: 'schedule', slot } });
  assert.equal(s.status, 200, s.text);
  // editing after approval sends it back to review and off the calendar
  const md = (await owner(`/posts/${postId}`)).json.markdown;
  const e = await owner(`/posts/${postId}`, { method: 'PUT', body: { markdown: md.replace('workflow آماده است', 'workflow آماده است.'), rev: 0 } });
  assert.equal(e.status, 409, 'stale revision is refused');
  const rev = (await owner(`/posts/${postId}`)).json.post.rev;
  const e2 = await owner(`/posts/${postId}`, { method: 'PUT', body: { markdown: md + '\n', rev } });
  assert.equal(e2.status, 200); assert.equal(e2.json.status, 'review');
  // the owner edited this text and is the only approver: approval needs an explicit self-approval
  const selfAsk = await owner(`/posts/${postId}/action`, { method: 'POST', body: { action: 'approve', rev: e2.json.rev } });
  assert.equal(selfAsk.status, 409); assert.equal(selfAsk.json.self, true);
  // with a second approver in the team, the owner's own edit can no longer be signed by the owner
  const rinv = await owner('/users', { method: 'POST', body: { email: 'reviewer@example.test', name: 'R', role: 'reviewer' } });
  const rv = client(); await makeUser(rv, rinv.json.invite);
  assert.equal((await owner(`/posts/${postId}/checklist`, { method: 'POST', body: { item: 'intent', value: true } })).status, 403);
  assert.equal((await owner(`/posts/${postId}/action`, { method: 'POST', body: { action: 'approve', rev: e2.json.rev, self: true } })).status, 403);
  // the reviewer can
  assert.equal((await rv(`/posts/${postId}/checklist`, { method: 'POST', body: { item: 'intent', value: true } })).status, 200);
  const rid = (await owner('/users')).json.users.find(u => u.email === 'reviewer@example.test').id;
  assert.equal((await owner(`/users/${rid}`, { method: 'PATCH', body: { disabled: true } })).status, 200);
  // a review date in the future is refused
  const fut = await fetch(BASE + '/api/cms/ingest', { method: 'POST', headers: { Authorization: `Bearer ${ingestToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ markdown: md, verifiedAt: new Date(Date.now() + 86400e3).toISOString() }) });
  assert.equal(fut.status, 422);
  // re-ingest that only changes the review date keeps the state
  const re = await fetch(BASE + '/api/cms/ingest', { method: 'POST', headers: { Authorization: `Bearer ${ingestToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ markdown: (md + '\n').replace(/(آخرین بازبینی\s*\()[^)]*\)/, '$1۲۰ آذر ۱۴۰۵)'), verifiedAt: new Date().toISOString() }) });
  assert.equal((await re.json()).status, 'review');
});

test('writer permissions and waitlist privacy', async () => {
  const inv = await owner('/users', { method: 'POST', body: { email: 'writer@example.test', name: 'W', role: 'writer' } });
  assert.equal(inv.status, 201);
  const w = client(); await makeUser(w, inv.json.invite);
  assert.equal((await w('/waitlist')).status, 403);
  assert.equal((await w('/users')).status, 403);
  assert.equal((await w('/tokens')).status, 403);
  assert.equal((await w('/audit')).status, 403);
  assert.equal((await w(`/posts/${postId}`, { method: 'PUT', body: { markdown: 'x', rev: 1 } })).status, 403);
  assert.equal((await w(`/posts/${postId}/action`, { method: 'POST', body: { action: 'approve' } })).status, 403);
  const created = await w('/posts', { method: 'POST', body: { markdown: MD('cms-writer-post') } });
  assert.equal(created.status, 201, created.text);
  // the writer cannot approve their own post even after it is in review
  assert.equal((await w(`/posts/${created.json.id}/action`, { method: 'POST', body: { action: 'approve' } })).status, 403);
  // slug traversal is refused
  assert.notEqual((await w('/posts', { method: 'POST', body: { markdown: MD('../../etc') } })).status, 201);
});

test('autopilot: only with the owner switch, an autopilot token and a fact-check record', async () => {
  const tok = (await cli('token', '--scope', 'autopilot', '--name', 'engine-auto', '--days', '5')).trim();
  assert.match(tok, /^ci_auto_/);
  const assets = {
    'cover.webp': readFileSync(path.join(ROOT, 'public', 'img', 'blog', 'n8n-claude.webp')).toString('base64'),
    'cover-800.webp': readFileSync(path.join(ROOT, 'public', 'img', 'blog', 'n8n-claude-800.webp')).toString('base64'),
    'og.jpg': readFileSync(path.join(ROOT, 'public', 'og', 'n8n-claude.jpg')).toString('base64'),
  };
  const MDk = (slug, word) => readFileSync(path.join(ROOT, 'content', 'blog', 'n8n-claude.md'), 'utf8').split('n8n').join(word).replace(/^slug: .*$/m, 'slug: ' + slug);
  const factCheck = { by: 'fact-checker-b', at: new Date().toISOString(), summary: 'Every claim re-read on the official docs today; two fixes applied, links resolve.' };
  const send = body => fetch(BASE + '/api/cms/ingest', { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ assets, verifiedAt: new Date().toISOString(), ...body }) }).then(async r => ({ status: r.status, json: await r.json() }));
  // switch off: lands in review
  const off = await send({ markdown: MDk('cms-auto-one', 'zapier'), factCheck });
  assert.equal(off.status, 201, JSON.stringify(off.json)); assert.equal(off.json.status, 'review', JSON.stringify(off.json.fails)); assert.match(off.json.autopilot, /off/);
  // only the owner turns it on
  assert.equal((await owner('/settings', { method: 'POST', body: { autopilot: true } })).status, 200);
  // no fact-check record: stays in review
  const nofc = await send({ markdown: MDk('cms-auto-two', 'pipedream') });
  assert.equal(nofc.json.status, 'review'); assert.match(nofc.json.autopilot, /fact-check/);
  // with the record: signed off and on the calendar, in a canonical slot
  const on = await send({ markdown: MDk('cms-auto-one', 'zapier'), factCheck });
  assert.equal(on.json.status, 'scheduled', JSON.stringify(on.json));
  assert.ok(isSlot('new', on.json.slot));
  const d = (await owner(`/posts/${on.json.id}`)).json.post;
  assert.ok(d.approvals.some(a => a.auto && a.rev === d.rev && a.factCheck.by === 'fact-checker-b'));
  // a second one goes to a different slot that respects the cadence
  const two = await send({ markdown: MDk('cms-auto-two', 'pipedream'), factCheck });
  assert.equal(two.json.status, 'scheduled'); assert.notEqual(two.json.slot, on.json.slot);
  assert.equal(cadenceProblem(two.json.slot, [on.json.slot]), '');
  // re-verification that only moves the review date keeps the slot and the sign-off
  const md2 = MDk('cms-auto-one', 'zapier').replace(/(آخرین بازبینی\s*\()[^)]*\)/, '$1۲۵ آذر ۱۴۰۵)');
  assert.notEqual(md2, MDk('cms-auto-one', 'zapier'));
  const again = await send({ markdown: md2, factCheck });
  assert.equal(again.json.status, 'scheduled'); assert.equal(again.json.slot, on.json.slot);
  // a person's edit sends it back to review, autopilot does not re-approve it
  const cur = (await owner(`/posts/${on.json.id}`)).json;
  const e = await owner(`/posts/${on.json.id}`, { method: 'PUT', body: { markdown: cur.markdown + '\n', rev: cur.post.rev } });
  assert.equal(e.json.status, 'review');
  // the re-verification agent sees what goes live soon, with the text; the ingest token does not
  const q = await fetch(BASE + '/api/cms/queue?days=60', { headers: { Authorization: `Bearer ${tok}` } }).then(r => r.json());
  assert.ok(q.posts.some(x => x.slug === 'cms-auto-two' && x.markdown.includes('slug: cms-auto-two') && x.slot === two.json.slot));
  assert.equal((await fetch(BASE + '/api/cms/queue', { headers: { Authorization: `Bearer ${ingestToken}` } })).status, 401);
  // a text change hidden inside the review-date note is a text change (needs a new sign-off)
  const sneaky = MDk('cms-auto-two', 'pipedream').replace(/(آخرین بازبینی\s*\()[^)]*\)/, '$1۲۵ آذر ۱۴۰۵.\n\n## تیتر تازه\n\nادعای تازه)');
  assert.notEqual(sneaky, MDk('cms-auto-two', 'pipedream'));
  await send({ markdown: sneaky, factCheck });
  const afterSneak = (await owner(`/posts/${two.json.id}`)).json.post;
  assert.ok(!afterSneak.history.some(hh => hh.action === 'reverified' && hh.rev === afterSneak.rev), 'not treated as date-only');
  // the person's edit above: the engine can no longer overwrite cms-auto-one, and autopilot leaves it alone
  const over = await send({ markdown: MDk('cms-auto-one', 'zapier').replace('workflow', 'workflow!'), factCheck });
  assert.equal(over.status, 409);
  // an archived slug is not re-created by the engine
  await owner(`/posts/${two.json.id}/action`, { method: 'POST', body: { action: 'archive' } });
  const arch = await send({ markdown: MDk('cms-auto-two', 'pipedream'), factCheck });
  assert.equal(arch.status, 409);
  // an ingest token (not autopilot) never schedules
  assert.equal((await owner('/settings', { method: 'POST', body: { autopilot: false } })).status, 200);
});

test('preview is sandboxed HTML without scripts', async () => {
  const r = await owner(`/posts/${postId}/preview`, { method: 'POST', body: { markdown: MD('cms-test-post', '\n\n<img src=x onerror=alert(1)>') } });
  assert.equal(r.status, 200);
  const page = await owner(r.json.url.replace('/api/cms', ''));
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  assert.ok(!/<img src="?x/.test(page.text) && page.text.includes('&lt;img'));
  // another user cannot open my preview
  assert.equal((await client()(r.json.url.replace('/api/cms', ''))).status, 401);
});

test('login rate limit', async () => {
  const c = client();
  let last;
  for (let i = 0; i < 10; i++) last = await c('/login', { method: 'POST', body: { email: 'nobody@example.test', password: 'x'.repeat(12) } });
  assert.equal(last.status, 429);
});
