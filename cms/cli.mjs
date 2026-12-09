// Owner commands for the content panel, run on the server as the site user:
//   node cms/cli.mjs owner-invite --email you@example.com --name "Your name"   → one-time setup link (72 h)
//   node cms/cli.mjs token --name content-engine --scope ingest --days 120       → prints the token once
//   node cms/cli.mjs autopilot on|off|status                                     → the owner's autopilot switch
//   node cms/cli.mjs users                                                       → list accounts
// It reads CMS_DATA and ADMIN_HOST from the environment (/etc/claudeiran.env).
import { randomBytes } from 'node:crypto';
import { createStore } from './store.mjs';
import { sha256, newId, nowIso } from './util.mjs';
import { newToken, tokenHash } from './auth.mjs';

const DATA = process.env.CMS_DATA || '/var/lib/claudeiran/cms';
const HOST = process.env.ADMIN_HOST || 'admin.claudeiran.com';
const store = createStore(DATA);
const [cmd, ...rest] = process.argv.slice(2);
const arg = k => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };

if (cmd === 'owner-invite') {
  const email = String(arg('email') || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.error('--email is required'); process.exit(1); }
  const invite = randomBytes(24).toString('base64url');
  await store.users.update(list => {
    let u = list.find(x => x.role === 'owner');
    if (u && u.email !== email && u.passwordHash) throw new Error(`an owner already exists (${u.email}); reset that account instead`);
    if (!u) { u = { id: newId(8), role: 'owner', createdAt: nowIso() }; list.push(u); }
    Object.assign(u, { email, name: String(arg('name') || '').slice(0, 80), passwordHash: null, totpSecret: null, recovery: [], inviteHash: sha256(invite), inviteExp: Date.now() + 72 * 3600e3 });
    return list;
  });
  await store.sessions.update(s => ({}));
  await store.audit({ actor: 'cli', action: 'owner.invite', email });
  console.log(`https://${HOST}/setup#${invite}`);
} else if (cmd === 'token') {
  const scope = arg('scope'); if (!['ingest', 'autopilot', 'export'].includes(scope)) { console.error('--scope ingest|autopilot|export'); process.exit(1); }
  const days = Math.min(Math.max(Number(arg('days')) || 90, 1), 365);
  const token = newToken(scope === 'export' ? 'ci_exp' : scope === 'autopilot' ? 'ci_auto' : 'ci_ing');
  await store.tokens.update(list => { list.push({ id: newId(6), name: String(arg('name') || scope).slice(0, 60), scope, created: nowIso(), expires: new Date(Date.now() + days * 86400e3).toISOString(), revoked: false, hash: tokenHash(token), lastUsed: null }); return list; });
  await store.audit({ actor: 'cli', action: 'token.create', scope });
  console.log(token);
} else if (cmd === 'token-revoke') {
  const name = arg('name'); if (!name) { console.error('--name required'); process.exit(1); }
  let n = 0; await store.tokens.update(list => { for (const t of list) if (t.name === name && !t.revoked) { t.revoked = true; n++; } return list; });
  await store.audit({ actor: 'cli', action: 'token.revoke', name, count: n });
  console.log('revoked', n);
} else if (cmd === 'autopilot') {
  const v = rest[0];
  if (v === 'on' || v === 'off') { await store.settings.update(x => ({ ...x, autopilot: v === 'on', autopilotBy: 'cli', autopilotAt: nowIso() })); await store.audit({ actor: 'cli', action: v === 'on' ? 'autopilot.on' : 'autopilot.off' }); }
  console.log('autopilot:', (await store.settings.read()).autopilot ? 'on' : 'off');
} else if (cmd === 'users') {
  for (const u of await store.users.read()) console.log(u.role.padEnd(9), u.email, u.passwordHash ? 'active' : 'invite pending', u.disabled ? 'DISABLED' : '');
} else {
  console.error('usage: cli.mjs owner-invite --email E [--name N] | token --scope ingest|export [--name N] [--days D] | token-revoke --name N | autopilot on|off|status | users');
  process.exit(1);
}
