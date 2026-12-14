// Owner commands for the content panel, run on the server as the site user:
//   node cms/cli.mjs owner-invite --email you@example.com --name "Your name"   → one-time setup link (72 h)
//   node cms/cli.mjs token --name content-engine --scope ingest --days 120       → prints the token once
//   node cms/cli.mjs autopilot on|off|status                                     → the owner's autopilot switch
//   node cms/cli.mjs users                                                       → list accounts
//   node cms/cli.mjs reslot --plan plan.json [--apply]                           → reorder scheduled posts
//       plan.json: [{ "slug": "...", "slot": "ISO" }, ...]. The slots must be exactly the slots the scheduled
//       new posts hold now (a permutation), so cadence and the Sat/Wed 11:30 rule stay as they were. Without
//       --apply it only prints the checks. Links to queued posts must point to posts that go live earlier,
//       and no post may name a model ID that retires by its new slot. With --free the target slots only have
//       to be canonical Sat/Wed 11:30 slots, unique and 24 h apart from each other and the other posts.
// It reads CMS_DATA and ADMIN_HOST from the environment (/etc/claudeiran.env).
import { randomBytes } from 'node:crypto';
import { createStore } from './store.mjs';
import { sha256, newId, nowIso } from './util.mjs';
import { newToken, tokenHash } from './auth.mjs';
import { readFileSync } from 'node:fs';
import { modelRules } from './lint.mjs';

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
} else if (cmd === 'reslot') {
  const plan = JSON.parse(readFileSync(String(arg('plan')), 'utf8'));
  const apply = rest.includes('--apply');
  const posts = (await store.listPosts()).filter(p => p.status === 'scheduled' && p.kind !== 'refresh');
  const bySlug = new Map(posts.map(p => [p.slug, p]));
  const problems = [];
  const norm = s => new Date(s).toISOString();
  const have = posts.map(p => norm(p.slot)).sort();
  const want = plan.map(x => norm(x.slot)).sort();
  const free = rest.includes('--free');
  if (!free && JSON.stringify(have) !== JSON.stringify(want)) problems.push('the plan slots are not exactly the current slots of the scheduled new posts (use --free to move into empty slots)');
  if (free) {
    const { isSlot } = await import('./rules.mjs');
    if (new Set(want).size !== want.length) problems.push('two posts on one slot');
    for (const w of want) if (!isSlot('new', w)) problems.push(`${w.slice(0, 10)} is not a Saturday/Wednesday 11:30 slot`);
    for (let i = 1; i < want.length; i++) if (+new Date(want[i]) - +new Date(want[i - 1]) < 86400e3) problems.push(`slots less than 24 h apart: ${want[i - 1].slice(0, 10)}, ${want[i].slice(0, 10)}`);
  }
  if (new Set(plan.map(x => x.slug)).size !== plan.length || plan.length !== posts.length) problems.push('every scheduled post must appear exactly once');
  for (const x of plan) if (!bySlug.has(x.slug)) problems.push(`not a scheduled post: ${x.slug}`);
  const newSlot = new Map(plan.map(x => [x.slug, +new Date(x.slot)]));
  const rules = modelRules(process.env.SITE_ROOT || '/opt/claudeiran/current', DATA);
  for (const x of plan) {
    const p = bySlug.get(x.slug); if (!p) continue;
    if (+new Date(x.slot) < Date.now() + 60 * 60e3) problems.push(`${x.slug}: slot is less than an hour away`);
    if (!p.approvals?.some(a => a.rev === p.rev)) problems.push(`${x.slug}: no sign-off for the current revision`);
    const md = await store.readRev(p.id, p.rev);
    for (const m of md.matchAll(/\]\(\/blog\/([a-z0-9-]+)\//g)) if (newSlot.has(m[1]) && m[1] !== x.slug && newSlot.get(m[1]) >= newSlot.get(x.slug)) problems.push(`${x.slug}: links to ${m[1]}, which would go live later`);
    for (const id of rules.retired) if (md.includes(id)) problems.push(`${x.slug}: names retired model ${id}`);
    for (const r of rules.retiring) if (md.includes(r.id) && +new Date(x.slot) >= +new Date(`${r.on}T00:00:00Z`)) problems.push(`${x.slug}: names ${r.id}, retiring ${r.on}`);
  }
  for (const x of [...plan].sort((a, b) => a.slot.localeCompare(b.slot))) { const p = bySlug.get(x.slug); console.log(norm(x.slot).slice(0, 10), x.slug.padEnd(28), p && norm(p.slot) !== norm(x.slot) ? `(was ${norm(p.slot).slice(0, 10)})` : ''); }
  if (problems.length) { console.error('NOT APPLIED:\n- ' + problems.join('\n- ')); process.exit(1); }
  if (!apply) { console.log('checks passed (dry run; add --apply)'); process.exit(0); }
  const at = nowIso(); let n = 0;
  for (const x of plan) {
    const p = bySlug.get(x.slug); const slot = norm(x.slot);
    if (norm(p.slot) === slot) continue;
    await store.updatePost(p.id, y => {
      if (y.status !== 'scheduled' || y.rev !== p.rev) throw new Error(`${x.slug} changed meanwhile; nothing more applied`);
      return { ...y, slot, history: [...y.history, { at, by: 'cli:owner', action: 'reslot', note: `${norm(p.slot).slice(0, 10)} -> ${slot.slice(0, 10)}`, rev: y.rev }].slice(-200) };
    });
    n++;
  }
  await store.audit({ actor: 'cli', action: 'queue.reslot', moved: n, plan: plan.map(x => `${x.slug}@${norm(x.slot).slice(0, 10)}`) });
  console.log('applied:', n, 'posts moved');
} else if (cmd === 'users') {
  for (const u of await store.users.read()) console.log(u.role.padEnd(9), u.email, u.passwordHash ? 'active' : 'invite pending', u.disabled ? 'DISABLED' : '');
} else {
  console.error('usage: cli.mjs owner-invite --email E [--name N] | token --scope ingest|export [--name N] [--days D] | token-revoke --name N | autopilot on|off|status | users');
  process.exit(1);
}
