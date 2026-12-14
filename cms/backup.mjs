// Nightly backup of everything the site keeps outside its releases: /var/lib/claudeiran (panel posts and
// images, users, tokens, settings, audit, sign-ups). Run by claudeiran-backup.timer as user claudeiran.
//
//   1. tar.gz of /var/lib/claudeiran (without the mailbox's git clone, which GitHub already holds)
//   2. encrypted with GPG to the public key in ops/backup-public.asc; the private key exists only on the
//      owner's PC (E:\VeeJay\claudeIran-secrets\backup-private.asc), so neither the server nor GitHub can read it
//   3. kept in /var/lib/claudeiran-backups/files (last 14)
//   4. the last 7 are force-pushed as one orphan commit to the `backups` branch of the private mailbox repo,
//      so the branch never grows past 7 files and each night uploads only the new one
//   5. the result goes to /var/lib/claudeiran/backup-status.json, which the panel's health check reads
//
// Restore: docs/cms/backup-restore.md.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, stat, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeJsonFile } from './util.mjs';

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_DATA = process.env.SITE_DATA_DIR || '/var/lib/claudeiran';
const OUT = process.env.BACKUP_DIR || '/var/lib/claudeiran-backups';
const FILES = path.join(OUT, 'files');
const GIT_DIR = path.join(OUT, 'git');
const PUBKEY = process.env.BACKUP_PUBKEY || path.join(HERE, 'ops', 'backup-public.asc');
const REMOTE = process.env.MAILBOX_REMOTE;
const SSH_KEY = path.join(SITE_DATA, 'mailbox', 'ssh', 'id_ed25519');
const KEEP_LOCAL = 14;
const KEEP_OFFSITE = 7;
const log = (...a) => console.log(new Date().toISOString(), ...a);
const run = (cmd, args, opts = {}) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 16 * 1024 * 1024, timeout: 10 * 60e3, ...opts }, (e, out, err) => (e ? rej(new Error(`${cmd} ${args[0]}: ${String(err || e.message).trim().slice(-400)}`)) : res(out))));
const STATUS = path.join(SITE_DATA, 'backup-status.json');

const stamp = () => { const d = new Date(Date.now() + 3.5 * 3600e3); return d.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-'); }; // Tehran time

async function makeBackup() {
  await mkdir(FILES, { recursive: true, mode: 0o700 });
  const tmp = await mkdtemp(path.join(tmpdir(), 'ci-backup-'));
  try {
    const tgz = path.join(tmp, 'data.tgz');
    const base = path.basename(SITE_DATA);
    await run('tar', ['-czf', tgz, `--exclude=${base}/mailbox/repo`, '--exclude=*.tmp', '-C', path.dirname(SITE_DATA), base]);
    const gnupg = path.join(tmp, 'gnupg'); await mkdir(gnupg, { mode: 0o700 });
    const file = path.join(FILES, `claudeiran-${stamp()}.tgz.gpg`);
    await run('gpg', ['--batch', '--yes', '--quiet', '--homedir', gnupg, '--trust-model', 'always', '--recipient-file', PUBKEY, '--output', file, '--encrypt', tgz]);
    return file;
  } finally { await rm(tmp, { recursive: true, force: true }); }
}

async function prune() {
  const list = (await readdir(FILES)).filter(f => f.endsWith('.tgz.gpg')).sort();
  for (const f of list.slice(0, Math.max(0, list.length - KEEP_LOCAL))) await rm(path.join(FILES, f), { force: true });
  return list.slice(-KEEP_LOCAL);
}

async function offsite(files) {
  if (!REMOTE) throw new Error('MAILBOX_REMOTE not set');
  const env = { ...process.env, HOME: OUT, GIT_SSH_COMMAND: `ssh -i ${SSH_KEY} -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=${path.join(SITE_DATA, 'mailbox', 'ssh', 'known_hosts')}` };
  const git = (...args) => run('git', ['-c', 'user.name=claudeiran-server', '-c', 'user.email=server@claudeiran.invalid', '-C', GIT_DIR, ...args], { env });
  if (!existsSync(path.join(GIT_DIR, '.git'))) {
    await mkdir(GIT_DIR, { recursive: true, mode: 0o700 });
    await git('init', '--quiet');
    await git('remote', 'add', 'origin', REMOTE);
    await git('fetch', '--quiet', 'origin', '+refs/heads/backups:refs/remotes/origin/backups').catch(() => {});
  }
  // the worktree holds exactly the last KEEP_OFFSITE files
  const want = files.slice(-KEEP_OFFSITE);
  for (const f of (await readdir(GIT_DIR)).filter(f => f.endsWith('.tgz.gpg') && !want.includes(f))) await rm(path.join(GIT_DIR, f), { force: true });
  for (const f of want) if (!existsSync(path.join(GIT_DIR, f))) await copyFile(path.join(FILES, f), path.join(GIT_DIR, f));
  await git('read-tree', '--empty');
  await git('add', '--', ...want);
  const tree = (await git('write-tree')).trim();
  const commit = (await git('commit-tree', tree, '-m', `backup ${want.at(-1)} (last ${want.length})`)).trim();
  await git('push', '--quiet', '--force', 'origin', `${commit}:refs/heads/backups`);
  // keep the pushed commit reachable (the next push then uploads only the new file), drop everything older
  await git('update-ref', 'refs/remotes/origin/backups', commit);
  await git('update-ref', 'refs/heads/backups', commit);
  await git('reflog', 'expire', '--expire=now', '--all');
  await git('gc', '--quiet', '--prune=now');
}

const result = { at: new Date().toISOString() };
try {
  const file = await makeBackup();
  result.file = path.basename(file);
  result.bytes = (await stat(file)).size;
  const files = await prune();
  log('backup', result.file, result.bytes, 'bytes');
  try { await offsite(files); result.offsite = true; log('pushed to the backups branch'); }
  catch (e) { result.offsite = false; result.offsiteError = e.message; log('offsite failed:', e.message); }
  result.ok = true;
} catch (e) {
  result.ok = false; result.error = e.message;
  log('backup failed:', e.message);
}
await writeJsonFile(STATUS, result);
process.exit(result.ok ? 0 : 1);
