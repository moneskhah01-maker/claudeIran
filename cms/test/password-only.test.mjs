// The production mode: two-step login off (CMS_TOTP unset). Email + password only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = 5800 + Math.floor(Math.random() * 300);
const HOST = `127.0.0.1:${PORT}`, BASE = `http://${HOST}`;
const DATA = mkdtempSync(path.join(tmpdir(), 'cms-pw-'));
const env = { ...process.env, ADMIN_HOST: HOST, CMS_DATA: DATA, CMS_SECRET_KEY: randomBytes(32).toString('base64'), CMS_TOTP: '', SHEETS_WEBHOOK_URL: '', SHEETS_WEBHOOK_SECRET: '' };
let srv;
before(async () => {
  srv = spawn(process.execPath, ['server.mjs', String(PORT)], { cwd: ROOT, env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/'); return; } catch { await new Promise(r => setTimeout(r, 200)); } }
  throw new Error('server did not start');
});
after(() => { srv?.kill(); rmSync(DATA, { recursive: true, force: true }); });
const cli = (...a) => new Promise(res => { const p = spawn(process.execPath, ['cms/cli.mjs', ...a], { cwd: ROOT, env }); let o = ''; p.stdout.on('data', d => (o += d)); p.on('close', () => res(o.trim())); });
function client() {
  let cookie = '', csrf = '';
  return async (p, { method = 'GET', body } = {}) => {
    const h = { Origin: BASE };
    if (cookie) h.Cookie = cookie; if (csrf && method !== 'GET') h['X-CSRF'] = csrf; if (body) h['Content-Type'] = 'application/json';
    const r = await fetch(BASE + '/api/cms' + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    let json = null; try { json = await r.json(); } catch {}
    if (json?.csrf) csrf = json.csrf;
    return { status: r.status, json };
  };
}

test('password-only: setup, login, wrong password, sensitive actions need the password', async () => {
  const invite = (await cli('owner-invite', '--email', 'o@example.test', '--name', 'O')).split('#')[1];
  const c = client();
  const s = await c('/setup', { method: 'POST', body: { invite, password: 'correct-horse-battery' } });
  assert.equal(s.status, 200); assert.equal(s.json.ok, true);
  assert.equal((await c('/me')).json.totp, false);
  assert.equal((await c('/setup', { method: 'POST', body: { invite, password: 'correct-horse-battery' } })).status, 401, 'an invite works once');
  // a new token needs the password again
  assert.equal((await c('/tokens', { method: 'POST', body: { scope: 'autopilot', name: 'x', days: 1 } })).status, 401);
  assert.equal((await c('/tokens', { method: 'POST', body: { scope: 'autopilot', name: 'x', days: 1, password: 'correct-horse-battery' } })).status, 201);
  // password change needs the current password
  assert.equal((await c('/password', { method: 'POST', body: { current: 'nope-nope-nope', password: 'another-long-password' } })).status, 401);
  const d = client();
  assert.equal((await d('/login', { method: 'POST', body: { email: 'o@example.test', password: 'wrong-password-123' } })).status, 401);
  const l = await d('/login', { method: 'POST', body: { email: 'o@example.test', password: 'correct-horse-battery' } });
  assert.equal(l.status, 200); assert.equal(l.json.ok, true);
  assert.equal((await d('/me')).status, 200);
});
