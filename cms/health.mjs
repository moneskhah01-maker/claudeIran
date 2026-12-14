// Health of the publishing pipeline, in one list of problems. Used by the panel (/status, banner on the
// dashboard) and by the hourly mailbox, which mirrors the list to the private mailbox repo where a GitHub
// workflow opens an issue (and so an email to the owner) for each new problem and closes it when it clears.
//
// Every problem has a stable key: the same situation keeps the same key from hour to hour, so it is
// reported once and closed once.
import path from 'node:path';
import { readJsonFile } from './util.mjs';
import { verifyProblem } from './rules.mjs';

const HOUR = 3600e3;
const DAY = 24 * HOUR;
export const MIN_BUFFER = 4;            // scheduled new posts; fewer means under two weeks of publishing
export const STALE_WARN_DAYS = 7;       // warn this many days before a post would be held for old facts
export const PUBLISHER_SILENT_MIN = 30; // the publisher timer runs every 5 minutes
export const BACKUP_MAX_AGE_H = 36;     // the backup runs nightly
export const MAILBOX_MAX_AGE_H = 3;     // the mailbox runs hourly

const age = (iso, now) => (iso && Number.isFinite(+new Date(iso)) ? now - +new Date(iso) : Infinity);

export async function healthProblems({ store, dataDir, now = Date.now(), checkMailbox = true }) {
  const out = [];
  const add = (key, level, text) => out.push({ key, level, text });
  const siteData = path.dirname(dataDir);
  const [settings, posts, pub, backup, mailbox] = await Promise.all([
    store.settings.read(), store.listPosts(),
    readJsonFile(path.join(dataDir, 'publisher-status.json'), null).catch(() => null),
    readJsonFile(path.join(siteData, 'backup-status.json'), null).catch(() => null),
    readJsonFile(path.join(dataDir, 'mailbox-status.json'), null).catch(() => null),
  ]);

  if (settings.paused) add('queue-paused', 'warn', 'صف انتشار متوقف است؛ هیچ مقاله‌ای منتشر نمی‌شود تا کسی آن را از پنل ادامه دهد.');
  if (age(pub?.at, now) > PUBLISHER_SILENT_MIN * 60e3) add('publisher-silent', 'error', `انتشارگر بیش از ${PUBLISHER_SILENT_MIN} دقیقه است اجرا نشده (آخرین اجرا: ${pub?.at || 'هرگز'}).`);

  for (const p of posts) {
    if (p.status === 'failed') add(`failed:${p.slug}:${p.rev}`, 'error', `انتشار «${p.title}» (${p.slug}) ناموفق بود: ${String(p.error || '').slice(0, 300)}`);
    if (p.status === 'approved' && !p.slot && String(p.error || '').startsWith('نگه داشته شد')) add(`held:${p.slug}`, 'error', `«${p.title}» (${p.slug}) در روز انتشار نگه داشته شد و از تقویم بیرون رفت: ${String(p.error).slice(0, 300)}`);
    if (p.status === 'scheduled' && p.slot && +new Date(p.slot) - now < STALE_WARN_DAYS * DAY) {
      const vp = verifyProblem(p.verifiedAt, new Date(p.slot));
      if (vp) add(`stale:${p.slug}`, 'error', `«${p.title}» (${p.slug}، نوبت ${p.slot.slice(0, 10)}) بازبینی تازهٔ منابع ندارد و در روز انتشار نگه داشته می‌شود: ${vp}. وظیفهٔ ابری بازبینی منابع را بررسی کنید.`);
    }
  }

  const buffer = posts.filter(p => p.status === 'scheduled' && p.kind !== 'refresh').length;
  if (buffer < MIN_BUFFER) add('queue-low', 'warn', `فقط ${buffer} مقالهٔ تازهٔ زمان‌بندی‌شده در صف است (کمتر از ${MIN_BUFFER}).`);

  if (!backup) add('backup-missing', 'error', 'هیچ پشتیبانی از داده‌های پنل ثبت نشده است.');
  else if (!backup.ok) add('backup-failed', 'error', `آخرین پشتیبان‌گیری شکست خورد (${backup.at}): ${String(backup.error || '').slice(0, 300)}`);
  else if (age(backup.at, now) > BACKUP_MAX_AGE_H * HOUR) add('backup-old', 'error', `آخرین پشتیبان موفق ${backup.at} است (بیش از ${BACKUP_MAX_AGE_H} ساعت پیش).`);
  else if (backup.offsite === false) add('backup-offsite', 'warn', `پشتیبان ${backup.at} فقط روی سرور ماند و به GitHub نرسید: ${String(backup.offsiteError || '').slice(0, 200)}`);

  if (checkMailbox) {
    if (age(mailbox?.at, now) > MAILBOX_MAX_AGE_H * HOUR) add('mailbox-silent', 'error', `همگام‌سازی صندوق (GitHub) بیش از ${MAILBOX_MAX_AGE_H} ساعت است اجرا نشده (آخرین اجرا: ${mailbox?.at || 'هرگز'}).`);
    else if (mailbox && !mailbox.ok) add('mailbox-failed', 'error', `همگام‌سازی صندوق شکست خورد (${mailbox.at}): ${String(mailbox.error || '').slice(0, 300)}`);
  }
  for (const f of (mailbox?.rejected || []).filter(x => age(x.at, now) < 7 * DAY)) add(`ingest:${f.file}`, 'warn', `پنل مقالهٔ ارسالی ${f.slug || f.file} را نپذیرفت (HTTP ${f.status}): ${String(f.error || '').slice(0, 300)}`);

  return out.sort((a, b) => a.key.localeCompare(b.key));
}
