// The re-verification mailbox: a private GitHub repo between this server (in Iran) and the cloud
// fact-checker (which cannot reach this server directly). Runs hourly from claudeiran-mailbox.timer.
//
//   outbox/queue.json   written here: the posts going live in the next 14 days, with their text
//                       (rewritten only when the queue changed, so an idle hour makes no commit)
//   outbox/calendar.json written here: every queued post (slug, title, primary keyword, slot) and the live slugs
//   inbox/*.json        written by the cloud agent: { markdown, verifiedAt, slot, factCheck }
//   done/*.json         an inbox file after it was sent to the panel, with the panel's answer
//   models.json         written by the cloud agent: retired model IDs (copied to <CMS_DATA>/models.json)
//   alerts/active.json  written here: the pipeline's open problems (cms/health.mjs); a GitHub workflow in
//                       the mailbox repo opens an issue for each new one and closes it when it clears
//   alerts/heartbeat.txt written here once a day, so the workflow notices a silent server
//
// Every inbox file goes through the panel's own /ingest API with an autopilot token, so it meets the
// same gates, the same "people always win" rules and the same slot checks as any other submission.
// Env (/etc/claudeiran.env): MAILBOX_REMOTE (git@github.com:owner/repo.git), CMS_MAILBOX_TOKEN, CMS_DATA.
import { execFile } from 'node:child_process';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { createStore } from './store.mjs';
import { healthProblems } from './health.mjs';
import { validModels } from './lint.mjs';
import { readJsonFile, writeJsonFile, tehranDate } from './util.mjs';

const DIR = process.env.MAILBOX_DIR || '/var/lib/claudeiran/mailbox';
const REPO = path.join(DIR, 'repo');
const KEY = path.join(DIR, 'ssh', 'id_ed25519');
const REMOTE = process.env.MAILBOX_REMOTE;
const TOKEN = process.env.CMS_MAILBOX_TOKEN;
const API = process.env.MAILBOX_API || 'http://127.0.0.1:3600/api/cms';
const HOST = process.env.ADMIN_HOST || 'admin.claudeiran.com';
const DATA = process.env.CMS_DATA || '/var/lib/claudeiran/cms';
const STATUS = path.join(DATA, 'mailbox-status.json');
const log = (...a) => console.log(new Date().toISOString(), ...a);

const env = { ...process.env, HOME: DIR, GIT_SSH_COMMAND: `ssh -i ${KEY} -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=${path.join(DIR, 'ssh', 'known_hosts')}` };
const git = (...args) => new Promise((res, rej) => execFile('git', ['-c', 'user.name=claudeiran-server', '-c', 'user.email=server@claudeiran.invalid', ...args], { cwd: REPO, env, timeout: 120e3 }, (e, out, err) => (e ? rej(new Error(`git ${args[0]}: ${err || e.message}`)) : res(out))));
// node:http, not fetch: fetch drops a custom Host header, and the panel only answers on ADMIN_HOST
const api = (p, { method = 'GET', body } = {}) => new Promise((res, rej) => {
  const u = new URL(API + p);
  const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method, timeout: 60e3,
    headers: { Host: HOST, Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) } }, r => {
    let data = ''; r.setEncoding('utf8'); r.on('data', c => (data += c));
    r.on('end', () => { let json = null; try { json = JSON.parse(data); } catch {} res({ status: r.statusCode, body: json }); });
  });
  req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', rej);
  if (body) req.write(body); req.end();
});
const stable = v => JSON.stringify(v, null, 2) + '\n';
async function writeIfChanged(file, text) {
  let old = null; try { old = await readFile(file, 'utf8'); } catch {}
  if (old === text) return false;
  await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, text); return true;
}

if (!REMOTE || !TOKEN) { log('MAILBOX_REMOTE or CMS_MAILBOX_TOKEN not set; nothing to do'); process.exit(0); }
const prev = await readJsonFile(STATUS, {}).catch(() => ({}));
const rejected = (prev.rejected || []).filter(x => Date.now() - +new Date(x.at) < 7 * 86400e3);

try {
  await mkdir(DIR, { recursive: true });
  if (!existsSync(path.join(REPO, '.git'))) {
    await new Promise((res, rej) => execFile('git', ['clone', '--quiet', REMOTE, REPO], { env, timeout: 120e3 }, (e, o, err) => (e ? rej(new Error(err || e.message)) : res())));
    log('cloned the mailbox');
  }
  await git('fetch', '--quiet', 'origin');
  await git('reset', '--quiet', '--hard', 'origin/main');

  // 0. models.json from the cloud re-verification task -> the panel's copy (the gates merge it with the release's list)
  try {
    const m = validModels(JSON.parse(await readFile(path.join(REPO, 'models.json'), 'utf8')));
    if (m && (m.retired.length || m.retiring.length)) {
      let old = null; try { old = validModels(JSON.parse(await readFile(path.join(DATA, 'models.json'), 'utf8'))); } catch {}
      if (JSON.stringify(old) !== JSON.stringify(m)) {
        await writeJsonFile(path.join(DATA, 'models.json'), { updatedAt: new Date().toISOString(), from: 'mailbox', ...m });
        log('models.json updated:', m.retired.length, 'retired,', m.retiring.length, 'retiring');
      }
    }
  } catch (e) { if (e.code !== 'ENOENT') log('models.json ignored:', e.message); }

  // 1. inbox -> panel
  await mkdir(path.join(REPO, 'inbox'), { recursive: true });
  await mkdir(path.join(REPO, 'done'), { recursive: true });
  let sent = 0;
  for (const name of (await readdir(path.join(REPO, 'inbox'))).filter(n => n.endsWith('.json')).sort()) {
    const file = path.join(REPO, 'inbox', name);
    let item, result;
    try { item = JSON.parse(await readFile(file, 'utf8')); } catch (e) { result = { status: 'unreadable', error: e.message }; }
    if (item) {
      // a new article from the content engine also carries its images (base64), back-link sources, BV and evidence
      const body = { markdown: String(item.markdown || ''), verifiedAt: item.verifiedAt, slot: item.slot || undefined, factCheck: item.factCheck,
        ...(item.assets && typeof item.assets === 'object' ? { assets: item.assets } : {}),
        ...(Array.isArray(item.backlinksFrom) ? { backlinksFrom: item.backlinksFrom } : {}),
        ...(item.bv ? { bv: item.bv } : {}), ...(item.evidence ? { evidence: String(item.evidence) } : {}) };
      const r = await api('/ingest', { method: 'POST', body: JSON.stringify(body) });
      result = { status: r.status, answer: r.body };
      sent++;
      log('ingest', name, r.status, r.body?.status || r.body?.error || '');
    }
    const slug = item?.markdown?.match(/^slug:\s*(\S+)/m)?.[1] || null;
    if (result.status === 'unreadable' || result.status >= 400) rejected.push({ at: new Date().toISOString(), file: name, slug, status: result.status, error: result.answer?.error || result.error || '' });
    await writeFile(path.join(REPO, 'done', name), JSON.stringify({ processedAt: new Date().toISOString(), file: name, result, slug }, null, 2));
    await rm(file, { force: true }); // staged as a removal below
  }
  // the health check below reads this run's rejections from the status file
  if (sent) await writeJsonFile(STATUS, { ...prev, rejected });

  // 2. panel -> outbox (after the inbox, so the outbox shows the fresh state)
  const q = await api('/queue?days=14');
  if (q.status !== 200) throw new Error(`queue: HTTP ${q.status} ${JSON.stringify(q.body).slice(0, 200)}`);
  const outFile = path.join(REPO, 'outbox', 'queue.json');
  let oldQ = null; try { oldQ = JSON.parse(await readFile(outFile, 'utf8')); } catch {}
  if (!oldQ || JSON.stringify(oldQ.posts) !== JSON.stringify(q.body.posts) || oldQ.days !== q.body.days) {
    const { now, ...rest } = q.body;
    await writeIfChanged(outFile, stable({ generatedAt: new Date().toISOString(), ...rest }));
  }

  // 2b. the whole calendar without text (slugs, titles, primary keywords, slots) for the content engine
  const cal = await api('/queue?days=400&text=0');
  if (cal.status !== 200) throw new Error(`calendar: HTTP ${cal.status}`);
  const live = (await readdir(path.join(process.env.SITE_ROOT || '/opt/claudeiran/current', 'content', 'blog')).catch(() => [])).filter(f => f.endsWith('.md') && !f.startsWith('_')).map(f => f.slice(0, -3)).sort();
  await writeIfChanged(path.join(REPO, 'outbox', 'calendar.json'), stable({ posts: cal.body.posts, live }));

  // 3. health -> alerts, plus the daily heartbeat
  const problems = await healthProblems({ store: createStore(DATA), dataDir: DATA, checkMailbox: false });
  await writeIfChanged(path.join(REPO, 'alerts', 'active.json'), stable({ problems }));
  await writeIfChanged(path.join(REPO, 'alerts', 'heartbeat.txt'), `${tehranDate()}\n`);

  // stage exactly the paths that changed (new, modified or removed)
  const paths = (await git('status', '--porcelain', '-z', '--untracked-files=all')).split('\0').filter(Boolean).map(l => l.slice(3));
  if (paths.length) {
    await git('add', '--', ...paths);
    await git('commit', '--quiet', '-m', `mailbox: ${sent} processed, ${q.body.posts.length} in the next 14 days, ${problems.length} alert(s)`);
    await git('push', '--quiet', 'origin', 'HEAD:main');
    log('pushed', sent, 'processed;', q.body.posts.length, 'queued;', problems.length, 'alerts');
  } else log('no change');
  await writeJsonFile(STATUS, { at: new Date().toISOString(), ok: true, processed: sent, alerts: problems.length, rejected });
} catch (e) {
  await writeJsonFile(STATUS, { ...prev, at: new Date().toISOString(), ok: false, error: String(e.message).slice(0, 500), rejected }).catch(() => {});
  throw e;
}
