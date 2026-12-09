// Editorial rules of the CMS, as pure functions (tested in cms/test): roles, the post state machine and slots.
import { tehranParts, tehranToUtc } from './util.mjs';

export const ROLES = ['owner', 'editor', 'reviewer', 'writer'];
export const ROLE_FA = { owner: 'مالک', editor: 'سردبیر', reviewer: 'بازبین', writer: 'نویسنده' };

const CAN = {
  owner: ['users', 'tokens', 'waitlist', 'audit', 'settings', 'create', 'editAny', 'approve', 'schedule', 'publishNow', 'pause', 'archive', 'comment'],
  editor: ['create', 'editAny', 'approve', 'schedule', 'pause', 'archive', 'comment'],
  reviewer: ['approve', 'comment'],
  writer: ['create', 'comment'],
};
export const can = (user, action) => !!user && !user.disabled && (CAN[user.role] || []).includes(action);

/* States
   draft     writer is working (also: a refresh of a live post, or a rejected post)
   review    waiting for a second person
   approved  signed off, not on the calendar yet
   scheduled has a slot; the publisher takes it when the slot is due
   published live; `liveRev` is the revision on the site
   failed    the publisher refused it (reason in `error`); fix and send for review again
   archived  removed from the queue (never deletes a live post) */
export const STATES = ['draft', 'review', 'approved', 'scheduled', 'published', 'failed', 'archived'];
export const STATE_FA = { draft: 'پیش‌نویس', review: 'در انتظار بازبینی', approved: 'تأییدشده', scheduled: 'زمان‌بندی‌شده', published: 'منتشرشده', failed: 'ناموفق', archived: 'بایگانی' };

export const isAuthor = (user, post) => !!user && post.author === `user:${user.id}`;

export function canEdit(user, post) {
  if (!user || user.disabled) return false;
  if (post.status === 'archived') return false;
  if (can(user, 'editAny')) return true;
  return user.role === 'writer' && isAuthor(user, post) && ['draft', 'review', 'failed'].includes(post.status) && !post.liveRev;
}

// Which transitions a user may run on a post right now (the API checks gates on top of this).
// solo: the owner is the only person who can approve, so their own posts would never get a second
// pair of eyes; then the owner may sign their own post (the API records it as a self-approval).
export function allowed(user, post, { solo = false } = {}) {
  const out = new Set();
  if (!user || user.disabled) return out;
  const s = post.status;
  if (['draft', 'failed'].includes(s) && (canEdit(user, post))) out.add('submit');
  const own = isAuthor(user, post) && !(solo && user.role === 'owner');
  if (s === 'review' && can(user, 'approve') && !own) out.add('approve');
  if (['review', 'approved', 'scheduled'].includes(s) && can(user, 'approve') && !own) out.add('reject');
  if (s === 'approved' && can(user, 'schedule')) out.add('schedule');
  if (s === 'scheduled' && can(user, 'schedule')) out.add('unschedule');
  if (['approved', 'scheduled'].includes(s) && can(user, 'publishNow')) out.add('publishNow');
  if (!['published', 'archived'].includes(s) && !post.liveRev && can(user, 'archive')) out.add('archive');
  if (s === 'archived' && can(user, 'archive')) out.add('restore');
  if (s === 'published' && can(user, 'editAny')) out.add('refresh');
  return out;
}

/* ---------- slots ---------- */
// New posts: Saturday and Wednesday 11:30 Tehran. Refresh of live posts: Monday 11:30.
export const SLOT_DAYS = { new: ['Sat', 'Wed'], refresh: ['Mon'] };
export const SLOT_TIME = { h: 11, min: 30 };
const DAY = 86400e3;

export function isSlot(kind, iso) {
  const p = tehranParts(new Date(iso));
  return (SLOT_DAYS[kind] || []).includes(p.weekday) && p.h === SLOT_TIME.h && p.min === SLOT_TIME.min;
}

// The next `count` slot instants of a kind strictly after `from`.
export function nextSlots(kind, from = new Date(), count = 10) {
  const out = []; let t = new Date(from.getTime());
  for (let i = 0; i < 400 && out.length < count; i++) {
    const p = tehranParts(t);
    const at = tehranToUtc(p.y, p.m, p.d, SLOT_TIME.h, SLOT_TIME.min);
    if (at > from && (SLOT_DAYS[kind] || []).includes(tehranParts(at).weekday) && !out.some(x => +x === +at)) out.push(at);
    t = new Date(t.getTime() + DAY);
  }
  return out;
}

// Cadence for new posts: at most 1 per 24 h and 2 per rolling 7 days (counting live and scheduled posts).
export function cadenceProblem(slotIso, others) {
  const t = +new Date(slotIso);
  const times = others.map(x => +new Date(x)).filter(Number.isFinite);
  if (times.some(x => Math.abs(x - t) < DAY)) return 'در ۲۴ ساعت اطراف این نوبت مقالهٔ دیگری هست';
  // every 7-day window that contains t starts at t or at an earlier post less than 7 days before it
  const all = [...times, t];
  for (const s of all.filter(x => x <= t && x > t - 7 * DAY)) {
    if (all.filter(x => x >= s && x < s + 7 * DAY).length > 2) return 'در هفت روز بیش از دو مقالهٔ تازه می‌شود';
  }
  return '';
}

export const MAX_VERIFY_AGE_DAYS = 21;
// Facts in a queued post must have been re-checked recently enough before it goes live.
export function verifyProblem(verifiedAt, at = new Date()) {
  if (!verifiedAt) return 'تاریخ آخرین بازبینی منابع ثبت نشده است';
  const age = (+new Date(at) - +new Date(verifiedAt)) / DAY;
  if (!Number.isFinite(age)) return 'تاریخ بازبینی نامعتبر است';
  if (age > MAX_VERIFY_AGE_DAYS) return `منابع این مقاله ${Math.floor(age)} روز پیش بازبینی شده‌اند (حداکثر ${MAX_VERIFY_AGE_DAYS} روز)`;
  return '';
}
