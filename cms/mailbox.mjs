// The re-verification mailbox: a private GitHub repo between this server (in Iran) and the cloud
// fact-checker (which cannot reach this server directly). Runs hourly from claudeiran-mailbox.timer.
//
//   outbox/queue.json   written here: the posts going live in the next 14 days, with their text
//   inbox/*.json        written by the cloud agent: { markdown, verifiedAt, slot, factCheck }
//   done/*.json         an inbox file after it was sent to the panel, with the panel's answer
//
// Every inbox file goes through the panel's own /ingest API with an autopilot token, so it meets the
// same gates, the same "people always win" rules and the same slot checks as any other submission.
// Env (/etc/claudeiran.env): MAILBOX_REMOTE (git@github.com:owner/repo.git), CMS_MAILBOX_TOKEN.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const DIR = process.env.MAILBOX_DIR || '/var/lib/claudeiran/mailbox';
const REPO = path.join(DIR, 'repo');
const KEY = path.join(DIR, 'ssh', 'id_ed25519');
const REMOTE = process.env.MAILBOX_REMOTE;
const TOKEN = process.env.CMS_MAILBOX_TOKEN;
const API = process.env.MAILBOX_API || 'http://127.0.0.1:3600/api/cms';
const HOST = process.env.ADMIN_HOST || 'admin.claudeiran.com';
const log = (...a) => console.log(new Date().toISOString(), ...a);

const env = { ...process.env, HOME: DIR, GIT_SSH_COMMAND: `ssh -i ${KEY} -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=${path.join(DIR, 'ssh', 'known_hosts')}` };
const git = (...args) => new Promise((res, rej) => execFile('git', ['-c', 'user.name=claudeiran-server', '-c', 'user.email=server@claudeiran.invalid', ...args], { cwd: REPO, env, timeout: 120e3 }, (e, out, err) => (e ? rej(new Error(`git ${args[0]}: ${err || e.message}`)) : res(out))));
const api = async (p, opts = {}) => {
  const r = await fetch(API + p, { ...opts, headers: { Host: HOST, Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  let body = null; try { body = await r.json(); } catch {}
  return { status: r.status, body };
};

if (!REMOTE || !TOKEN) { log('MAILBOX_REMOTE or CMS_MAILBOX_TOKEN not set; nothing to do'); process.exit(0); }
await mkdir(DIR, { recursive: true });
if (!existsSync(path.join(REPO, '.git'))) {
  await new Promise((res, rej) => execFile('git', ['clone', '--quiet', REMOTE, REPO], { env, timeout: 120e3 }, (e, o, err) => (e ? rej(new Error(err || e.message)) : res())));
  log('cloned the mailbox');
}
await git('fetch', '--quiet', 'origin');
await git('reset', '--quiet', '--hard', 'origin/main');

// 1. inbox -> panel
await mkdir(path.join(REPO, 'inbox'), { recursive: true });
await mkdir(path.join(REPO, 'done'), { recursive: true });
let sent = 0;
for (const name of (await readdir(path.join(REPO, 'inbox'))).filter(n => n.endsWith('.json')).sort()) {
  const file = path.join(REPO, 'inbox', name);
  let item, result;
  try { item = JSON.parse(await readFile(file, 'utf8')); } catch (e) { result = { status: 'unreadable', error: e.message }; }
  if (item) {
    const body = { markdown: String(item.markdown || ''), verifiedAt: item.verifiedAt, slot: item.slot || undefined, factCheck: item.factCheck };
    const r = await api('/ingest', { method: 'POST', body: JSON.stringify(body) });
    result = { status: r.status, answer: r.body };
    sent++;
    log('ingest', name, r.status, r.body?.status || r.body?.error || '');
  }
  await writeFile(path.join(REPO, 'done', name), JSON.stringify({ processedAt: new Date().toISOString(), file: name, result, slug: item?.markdown?.match(/^slug:\s*(\S+)/m)?.[1] || null }, null, 2));
  await rm(file, { force: true }); // `git add -A` below records the removal
}

// 2. panel -> outbox (after the inbox, so the outbox shows the fresh state)
const q = await api('/queue?days=14');
if (q.status !== 200) throw new Error(`queue: HTTP ${q.status} ${JSON.stringify(q.body).slice(0, 200)}`);
await mkdir(path.join(REPO, 'outbox'), { recursive: true });
await writeFile(path.join(REPO, 'outbox', 'queue.json'), JSON.stringify({ generatedAt: new Date().toISOString(), ...q.body }, null, 2));

await git('add', '-A');
const changed = (await git('status', '--porcelain')).trim();
if (changed) {
  await git('commit', '--quiet', '-m', `mailbox: ${sent} processed, ${q.body.posts.length} in the next 14 days`);
  await git('push', '--quiet', 'origin', 'HEAD:main');
  log('pushed', sent, 'processed;', q.body.posts.length, 'queued');
} else log('no change');
