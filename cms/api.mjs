// HTTP API of the content panel (admin host only). server.mjs hands every /api/cms/* request here.
// Auth: per-user password + mandatory TOTP; persisted sessions (only the token's hash is stored);
// CSRF: Origin must match the admin host and X-CSRF must match the session. Agents use bearer tokens.
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { createStore, ASSETS, checkAsset } from './store.mjs';
import { hashPassword, verifyPassword, newTotpSecret, checkTotp, otpauthUri, seal, unseal, newRecoveryCodes, hashCode, newToken, tokenHash, limiter, PASSWORD_MIN } from './auth.mjs';
import { can, canEdit, allowed, isAuthor, ROLES, isSlot, nextSlots, cadenceProblem, verifyProblem, SLOT_DAYS } from './rules.mjs';
import { healthProblems } from './health.mjs';
import { lintPost, livePosts } from './lint.mjs';
import { sha256, nowIso, newId, withLock } from './util.mjs';
import { splitFaq, renderBody, parseText } from '../tools/lib/blog-core.mjs';

const IDLE_MS = 60 * 60e3, ABS_MS = 12 * 60 * 60e3, TICKET_MS = 5 * 60e3, INVITE_MS = 72 * 60 * 60e3;
const MD_MAX = 200 * 1024;
// posts published before the panel took over the calendar do not count toward the 2-per-week cadence
const CADENCE_SINCE = process.env.CMS_CADENCE_SINCE || '2026-12-10';
// The "last reviewed" note: exactly a Persian date inside the parentheses, nothing else.
const NOTE_DATE = /(آخرین بازبینی\s*\()([۰-۹0-9]{1,2} [\u0600-\u06FF\u200c]{2,10} [۰-۹0-9]{4})(\))/;
const NOTE_DATE_G = new RegExp(NOTE_DATE.source, 'g');
// the text with its single review-date note blanked, or null when there is not exactly one note
const withoutNoteDate = md => ((md.match(NOTE_DATE_G) || []).length === 1 ? md.replace(NOTE_DATE, '$1$3') : null);

const err = (code, message, extra) => Object.assign(new Error(message), { code, extra });

// Two-step login (TOTP) is a server setting: CMS_TOTP=on turns it on. The owner chose
// email + password only on 2026-12-09, so it is off unless the env says otherwise.
const TOTP = process.env.CMS_TOTP === 'on';

export function createCms({ root, dataDir, adminHost, send }) {
  const store = createStore(dataDir);
  const secure = !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(adminHost);
  const COOKIE = secure ? '__Host-ci_cms' : 'ci_cms';
  const previews = new Map();             // rendered previews, per user, 10 minutes
  const tickets = new Map();               // login / setup tickets, in memory for 5 minutes
  const ipLimit = limiter({ max: 8, windowMs: 15 * 60e3 });
  const attemptLimit = limiter({ max: 20, windowMs: 15 * 60e3 }); // all password attempts, also successful ones
  const userLimit = limiter({ max: 10, windowMs: 15 * 60e3 });
  const ingestLimit = limiter({ max: 40, windowMs: 60 * 60e3 });
  let live = { at: 0, posts: [] };
  const getLive = () => { if (Date.now() - live.at > 30e3) live = { at: Date.now(), posts: livePosts(root) }; return live.posts; };

  /* ---------- helpers ---------- */
  const ipOf = req => String(req.headers['x-real-ip'] || req.socket.remoteAddress || '');
  function readCookie(req) {
    for (const part of String(req.headers.cookie || '').split(';')) { const [k, ...v] = part.trim().split('='); if (k === COOKIE) return v.join('='); }
    return '';
  }
  async function body(req, limit = 64 * 1024) {
    let size = 0; const chunks = [];
    for await (const c of req) { size += c.length; if (size > limit) throw err(413, 'درخواست بیش از حد بزرگ است'); chunks.push(c); }
    try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); if (!v || typeof v !== 'object' || Array.isArray(v)) throw 0; return v; }
    catch { throw err(400, 'بدنهٔ درخواست JSON معتبر نیست'); }
  }
  const audit = (req, actor, action, extra = {}) => store.audit({ actor, ip: ipOf(req), action, ...extra });
  const publicUser = u => ({ id: u.id, email: u.email, name: u.name, role: u.role, disabled: !!u.disabled, totp: !!u.totpSecret, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || null, invitePending: !!u.inviteHash && !u.passwordHash });

  async function newSession(res, user, req) {
    const token = randomBytes(32).toString('base64url'), csrf = randomBytes(24).toString('base64url');
    await store.sessions.update(s => {
      const now = Date.now();
      for (const [k, v] of Object.entries(s)) if (now - v.seen > IDLE_MS || now - v.created > ABS_MS) delete s[k];
      s[sha256(token)] = { uid: user.id, created: now, seen: now, csrf, ip: ipOf(req) };
      return s;
    });
    res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}; Max-Age=${ABS_MS / 1000}`);
    return csrf;
  }
  async function session(req) {
    const token = readCookie(req);
    if (!token) return null;
    const key = sha256(token);
    const sessions = await store.sessions.read();
    const s = sessions[key];
    const now = Date.now();
    if (!s || now - s.seen > IDLE_MS || now - s.created > ABS_MS) return null;
    const user = (await store.users.read()).find(u => u.id === s.uid);
    if (!user || user.disabled || !user.passwordHash || (TOTP && !user.totpSecret)) return null;
    if (now - s.seen > 60e3) store.sessions.update(all => { if (all[key]) all[key].seen = now; return all; }).catch(() => {});
    return { user, key, csrf: s.csrf };
  }
  async function revokeSessions(uid, exceptKey = '') {
    await store.sessions.update(s => { for (const [k, v] of Object.entries(s)) if (v.uid === uid && k !== exceptKey) delete s[k]; return s; });
  }
  function csrfOk(req, sess) {
    const origin = req.headers.origin;
    if (!origin) return false;
    try { if (new URL(origin).host !== adminHost) return false; } catch { return false; }
    const site = req.headers['sec-fetch-site'];
    if (site && site !== 'same-origin') return false;
    return !!sess && req.headers['x-csrf'] === sess.csrf;
  }

  /* ---------- posts ---------- */
  const queueOf = posts => posts.filter(p => ['review', 'approved', 'scheduled'].includes(p.status))
    .map(p => ({ id: p.id, slug: p.slug, primary: p.primary, slot: p.status === 'scheduled' ? p.slot : null }));
  async function currentMd(p) { return p.rev ? store.readRev(p.id, p.rev) : ''; }
  async function lint(p, md, slot) {
    const posts = await store.listPosts();
    return lintPost(md, {
      root, slug: p.slug, selfId: p.id, slot: slot ?? (p.status === 'scheduled' ? p.slot : null),
      live: getLive(), queue: queueOf(posts), allowExistingSlug: !!p.liveRev,
      hasAsset: n => store.hasAsset(p.id, n), coverStale: !!p.coverStale,
    });
  }
  const summary = p => ({ id: p.id, slug: p.slug, title: p.title, status: p.status, kind: p.kind, author: p.author, slot: p.slot || null, publishedAt: p.publishedAt || null, updatedAt: p.updatedAt, rev: p.rev, liveRev: p.liveRev, primary: p.primary, bv: p.bv || null, verifiedAt: p.verifiedAt || null, error: p.error || null, approvals: p.approvals.length, comments: p.comments.length });

  // A new revision of the Markdown. Edits after approval send the post back to review.
  async function saveRevision(id, md, by, { baseRev, keepApproval = false } = {}) {
    if (typeof md !== 'string' || !md.trim() || md.length > MD_MAX) throw err(400, 'متن مقاله خالی یا بیش از حد بلند است');
    let parsed; try { parsed = parseText(md, 'post'); } catch (e) { throw err(400, e.message); }
    return store.updatePost(id, async p => {
      if (baseRev !== undefined && Number(baseRev) !== p.rev) throw err(409, 'این مقاله در این فاصله ویرایش شده است؛ صفحه را تازه کنید', { rev: p.rev });
      if (p.slug && parsed.slug !== p.slug) throw err(400, `نامک (slug) نباید عوض شود: ${p.slug}`);
      const n = p.rev + 1;
      await store.writeRev(id, n, md);
      const titleChanged = p.coverTitle && (p.coverTitle !== `${parsed.title}|${parsed.cluster}`);
      const next = { ...p, rev: n, slug: parsed.slug, title: parsed.title, cluster: parsed.cluster, primary: parsed.keywords[0] || '', coverStale: !!titleChanged };
      if (p.status === 'published') { next.status = 'draft'; next.kind = 'refresh'; }
      // any edit after sign-off needs a new sign-off
      if (['approved', 'scheduled', 'review'].includes(p.status) && !keepApproval) { next.approvals = []; next.status = 'review'; next.slot = null; next.forceNow = false; }
      // the review checklist belongs to one revision: a new text needs new ticks
      if (!keepApproval) next.checklist = {};
      next.editors = [...new Set([...(p.approvals?.length && !keepApproval ? [] : p.editors || []), by])];
      next.history = [...p.history, { at: nowIso(), by, action: 'edit', rev: n }].slice(-200);
      return next;
    });
  }

  // What an image change does to the workflow: approved or scheduled posts go back to review,
  // a live post becomes a refresh draft (the site keeps the published copy of the images).
  function imageChangePatch(x, by) {
    const history = [...x.history, { at: nowIso(), by, action: 'image', rev: x.rev }].slice(-200);
    if (['approved', 'scheduled'].includes(x.status)) return { status: 'review', approvals: [], slot: null, forceNow: false, checklist: {}, history };
    if (x.status === 'published') return { status: 'draft', kind: 'refresh', approvals: [], checklist: {}, history };
    return { history };
  }

  // Why a new-post or refresh slot cannot take this post ('' when it can).
  async function slotProblem(p, slot, posts) {
    const kind = p.kind === 'refresh' ? 'refresh' : 'new';
    // only the canonical slot instants (11:30:00.000 Tehran) are accepted
    if (Number.isNaN(+slot) || !isSlot(kind, slot.toISOString()) || !nextSlots(kind, new Date(), 80).some(s => +s === +slot)) return kind === 'new' ? 'نوبت مقالهٔ تازه فقط شنبه یا چهارشنبه ساعت ۱۱:۳۰ است' : 'نوبت به‌روزرسانی فقط دوشنبه ساعت ۱۱:۳۰ است';
    if (+slot < Date.now() + 10 * 60e3) return 'این نوبت گذشته یا کمتر از ۱۰ دقیقه به آن مانده است';
    if (kind === 'new') {
      if (posts.some(x => x.id !== p.id && x.status === 'scheduled' && x.kind !== 'refresh' && +new Date(x.slot) === +slot)) return 'این نوبت پر است';
      const settingsNow = await store.settings.read();
      const since = settingsNow.cadenceSince || CADENCE_SINCE;
      const times = [...posts.filter(x => x.id !== p.id && x.status === 'scheduled' && x.kind !== 'refresh').map(x => x.slot), ...posts.filter(x => x.id !== p.id && x.publishedAt && x.author !== 'git' && x.publishedAt.slice(0, 10) >= since).map(x => new Date(Math.floor(+new Date(x.publishedAt) / 60000) * 60000).toISOString()), ...getLive().filter(x => (x.fm?.date || '') >= since && !posts.some(c => c.slug === x.slug && c.liveRev)).map(x => `${x.fm?.date}T08:00:00Z`)];
      // a post that went live seconds after its slot (the publisher runs every 5 minutes) counts at the minute, so a slot exactly 7 days later stays valid
      return cadenceProblem(slot.toISOString(), times);
    }
    if (posts.filter(x => x.id !== p.id && x.status === 'scheduled' && x.kind === 'refresh' && +new Date(x.slot) === +slot).length >= 2) return 'در هر دوشنبه حداکثر دو به‌روزرسانی';
    return '';
  }

  // true when nobody but this owner can approve (one-person team)
  async function soloOwner(user) {
    if (user.role !== 'owner') return false;
    return !(await store.users.read()).some(u => u.id !== user.id && !u.disabled && can(u, 'approve') && (u.passwordHash || (u.inviteHash && u.inviteExp > Date.now())));
  }

  async function transition(req, user, p, action, b) {
    const by = `user:${user.id}`;
    const solo = await soloOwner(user);
    if (!allowed(user, p, { solo }).has(action)) throw err(403, 'این کار برای نقش شما یا در این وضعیت مجاز نیست');
    const md = await currentMd(p);
    const gate = async slot => { const r = await lint(p, md, slot); if (r.fails.length) throw err(422, 'گیت‌های کیفیت رد شدند', { fails: r.fails }); return r; };
    const posts = await store.listPosts();
    const note = String(b.note || '').slice(0, 2000);
    let patch = {};
    if (action === 'submit') { await gate(); patch = { status: 'review', error: null }; }
    if (action === 'approve') {
      // the approver signs exactly the revision they saw, and never a text they wrote themselves
      if (Number(b.rev) !== p.rev) throw err(409, 'متن مقاله پس از باز کردن صفحه عوض شده است؛ صفحه را تازه کنید و دوباره بخوانید');
      if ((p.editors || []).includes(by) && !solo) throw err(403, 'شما این متن را ویرایش کرده‌اید؛ تأیید باید با نفر دیگری باشد');
      if (solo && (isAuthor(user, p) || (p.editors || []).includes(by)) && b.self !== true) throw err(409, 'این متن را خودتان نوشته یا ویرایش کرده‌اید و بازبین دیگری در تیم نیست؛ تأیید خودتان را جداگانه تأیید کنید', { self: true });
      await gate();
      const vp = verifyProblem(p.verifiedAt); if (vp) throw err(422, vp);
      const missing = CHECKLIST.filter(c => !(p.checklist?.[c.id]?.rev === p.rev));
      if (missing.length) throw err(422, 'چک‌لیست بازبینی کامل نیست', { fails: missing.map(c => c.fa) });
      patch = { status: 'approved', approvals: [...p.approvals, { by, at: nowIso(), rev: p.rev, ...(solo && (isAuthor(user, p) || (p.editors || []).includes(by)) ? { self: true } : {}) }] };
    }
    if (action === 'reject') { if (!note) throw err(400, 'دلیل برگرداندن را بنویسید'); patch = { status: 'draft', approvals: [], slot: null }; }
    if (action === 'schedule') {
      const slot = new Date(b.slot);
      const sp = await slotProblem(p, slot, posts); if (sp) throw err(sp === 'این نوبت پر است' ? 409 : 422, sp);
      await gate(slot.toISOString());
      // facts must be fresh now; on publish day the publisher checks again and holds the post if they are not
      const vp = verifyProblem(p.verifiedAt); if (vp) throw err(422, vp);
      patch = { status: 'scheduled', slot: slot.toISOString(), error: null };
    }
    if (action === 'unschedule') patch = { status: 'approved', slot: null };
    if (action === 'publishNow') { await gate(new Date().toISOString()); patch = { status: 'scheduled', slot: new Date().toISOString(), forceNow: true, error: null }; }
    if (action === 'archive') patch = { status: 'archived', slot: null, prevStatus: p.status };
    if (action === 'restore') patch = { status: 'draft' };
    if (action === 'refresh') patch = { status: 'draft', kind: 'refresh', approvals: [], checklist: {}, editors: [] };
    if (['reject', 'restore'].includes(action)) patch.checklist = {};
    const out = await store.updatePost(p.id, cur => {
      if (cur.rev !== p.rev || cur.status !== p.status) throw err(409, 'وضعیت مقاله در این فاصله عوض شده است؛ صفحه را تازه کنید');
      return { ...cur, ...patch, history: [...cur.history, { at: nowIso(), by, action, note, rev: cur.rev }].slice(-200) };
    });
    if (action === 'publishNow') await requestPublish();
    await audit(req, by, `post.${action}`, { post: p.id, slug: p.slug, slot: out.slot || undefined });
    return out;
  }
  async function requestPublish() {
    const dir = path.join(dataDir, 'requests');
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'publish'), nowIso());
  }

  /* ---------- the routes ---------- */
  async function route(req, res, url) {
    const p = url.pathname.replace(/^\/api\/cms/, '') || '/';
    const m = req.method;
    const json = (code, v) => send(req, res, code, v);

    // agent endpoints (bearer token)
    if (p === '/ingest' || p === '/export' || p === '/queue') return agentRoute(req, res, p, url);

    // public auth endpoints
    if (m === 'POST' && p === '/login') {
      const ip = ipOf(req);
      if (ipLimit.blocked(ip)) throw err(429, 'تلاش زیاد؛ ۱۵ دقیقهٔ دیگر دوباره امتحان کنید');
      if (!sameOriginLoose(req)) throw err(403, 'درخواست نامعتبر');
      const b = await body(req, 4096);
      const email = String(b.email || '').trim().toLowerCase();
      if (userLimit.blocked(email)) throw err(429, 'تلاش زیاد برای این حساب؛ ۱۵ دقیقهٔ دیگر دوباره امتحان کنید');
      // every attempt counts before the (slow) hash, so a burst cannot queue hundreds of hashes
      if (attemptLimit.blocked(ip)) throw err(429, 'تلاش زیاد؛ ۱۵ دقیقهٔ دیگر دوباره امتحان کنید');
      attemptLimit.hit(ip);
      const user = (await store.users.read()).find(u => u.email === email);
      const ok = await verifyPassword(String(b.password || ''), user?.passwordHash);
      if (!ok || !user || user.disabled || (TOTP && !user.totpSecret)) { ipLimit.hit(ip); userLimit.hit(email); await audit(req, `email:${email.slice(0, 80)}`, 'login.fail'); throw err(401, 'ایمیل یا رمز درست نیست'); }
      if (!TOTP) {
        ipLimit.reset(ip); userLimit.reset(email);
        await store.users.update(list => { const u = list.find(x => x.id === user.id); if (u) u.lastLoginAt = nowIso(); return list; });
        const csrf = await newSession(res, user, req);
        await audit(req, `user:${user.id}`, 'login');
        return json(200, { ok: true, csrf });
      }
      for (const [k, v] of tickets) if (v.uid === user.id && v.kind === 'login') tickets.delete(k); // one live ticket per user
      const ticket = newId(18); tickets.set(ticket, { uid: user.id, kind: 'login', exp: Date.now() + TICKET_MS, tries: 0 });
      return json(200, { need: 'totp', ticket });
    }
    if (m === 'POST' && p === '/login/totp') {
      const ip = ipOf(req);
      if (ipLimit.blocked(ip)) throw err(429, 'تلاش زیاد؛ ۱۵ دقیقهٔ دیگر دوباره امتحان کنید');
      if (!sameOriginLoose(req)) throw err(403, 'درخواست نامعتبر');
      const b = await body(req, 4096);
      const t = tickets.get(String(b.ticket || ''));
      if (!t || t.kind !== 'login' || t.exp < Date.now() || t.tries >= 5) { tickets.delete(String(b.ticket || '')); throw err(401, 'زمان ورود تمام شد؛ دوباره وارد شوید'); }
      t.tries++;
      let user = (await store.users.read()).find(u => u.id === t.uid);
      if (!user || user.disabled) throw err(401, 'حساب غیرفعال است');
      if (userLimit.blocked(user.email)) throw err(429, 'تلاش زیاد برای این حساب؛ ۱۵ دقیقهٔ دیگر دوباره امتحان کنید');
      const code = String(b.code || '').trim();
      let usedRecovery = false;
      // the code is checked and consumed inside the users lock, so two parallel requests cannot both use it
      await store.users.update(list => {
        const u = list.find(x => x.id === user.id);
        let step = -1;
        if (/^\d{6}$/.test(code)) step = checkTotp(unseal(u.totpSecret), code, u.totpLastStep ?? -1);
        else if (code && (u.recovery || []).includes(hashCode(code))) usedRecovery = true;
        if (step < 0 && !usedRecovery) return list;
        if (step >= 0) u.totpLastStep = step;
        if (usedRecovery) u.recovery = u.recovery.filter(h => h !== hashCode(code));
        u.lastLoginAt = nowIso(); t.ok = true;
        return list;
      });
      if (!t.ok) { ipLimit.hit(ip); userLimit.hit(user.email); await audit(req, `user:${user.id}`, 'login.totp_fail'); throw err(401, 'کد دومرحله‌ای درست نیست'); }
      tickets.delete(String(b.ticket));
      ipLimit.reset(ip); userLimit.reset(user.email);
      const csrf = await newSession(res, user, req);
      await audit(req, `user:${user.id}`, usedRecovery ? 'login.recovery_code' : 'login');
      return json(200, { ok: true, csrf });
    }
    // invite link: set a password, then scan the TOTP secret, then confirm a code
    if (m === 'POST' && p === '/setup') {
      if (!sameOriginLoose(req)) throw err(403, 'درخواست نامعتبر');
      const ip = ipOf(req); if (ipLimit.blocked(ip)) throw err(429, 'تلاش زیاد');
      const b = await body(req, 4096);
      const inv = String(b.invite || '');
      const user = (await store.users.read()).find(u => u.inviteHash && u.inviteHash === sha256(inv));
      if (!user || Date.now() > user.inviteExp) { ipLimit.hit(ip); throw err(401, 'لینک دعوت نامعتبر یا منقضی است'); }
      if (String(b.password || '').length < PASSWORD_MIN) throw err(400, `رمز باید دست‌کم ${PASSWORD_MIN} نویسه باشد`);
      const passwordHash = await hashPassword(b.password);
      if (!TOTP) {
        let done;
        await store.users.update(list => {
          done = list.find(x => x.id === user.id);
          if (!done || done.inviteHash !== user.inviteHash) throw err(401, 'لینک دعوت دیگر معتبر نیست');
          Object.assign(done, { passwordHash, inviteHash: null, inviteExp: 0, passwordChangedAt: nowIso(), lastLoginAt: nowIso() });
          return list;
        });
        await revokeSessions(done.id);
        const csrf = await newSession(res, done, req);
        await audit(req, `user:${done.id}`, 'user.setup_done');
        return json(200, { ok: true, csrf });
      }
      const secret = newTotpSecret();
      const ticket = newId(18); tickets.set(ticket, { uid: user.id, kind: 'setup', exp: Date.now() + 10 * 60e3, tries: 0, passwordHash, secret, invite: user.inviteHash });
      return json(200, { ticket, secret, uri: otpauthUri(user.email, secret) });
    }
    if (m === 'POST' && p === '/setup/totp') {
      if (!sameOriginLoose(req)) throw err(403, 'درخواست نامعتبر');
      const b = await body(req, 4096);
      const t = tickets.get(String(b.ticket || ''));
      if (!t || t.kind !== 'setup' || t.exp < Date.now() || t.tries >= 6) throw err(401, 'زمان تنظیم تمام شد؛ لینک دعوت را دوباره باز کنید');
      t.tries++;
      const step = checkTotp(t.secret, String(b.code || ''), -1);
      if (step < 0) throw err(401, 'کد درست نیست؛ ساعت گوشی را چک کنید و کد تازه را وارد کنید');
      const codes = newRecoveryCodes();
      let user;
      await store.users.update(list => {
        user = list.find(x => x.id === t.uid);
        if (!user || user.inviteHash !== t.invite) throw err(401, 'لینک دعوت دیگر معتبر نیست');
        Object.assign(user, { passwordHash: t.passwordHash, totpSecret: seal(t.secret), totpLastStep: step, recovery: codes.map(hashCode), inviteHash: null, inviteExp: 0, passwordChangedAt: nowIso(), lastLoginAt: nowIso() });
        return list;
      });
      tickets.delete(String(b.ticket));
      await revokeSessions(user.id);
      const csrf = await newSession(res, user, req);
      await audit(req, `user:${user.id}`, 'user.setup_done');
      return json(200, { ok: true, csrf, recoveryCodes: codes });
    }

    // everything below needs a session; non-GET also needs CSRF
    const sess = await session(req);
    if (!sess) throw err(401, 'وارد نشده‌اید');
    const user = sess.user, by = `user:${user.id}`;
    if (m !== 'GET' && m !== 'HEAD' && !csrfOk(req, sess)) throw err(403, 'درخواست نامعتبر (CSRF)');

    if (m === 'GET' && p === '/me') {
      const settings = await store.settings.read();
      return json(200, { totp: TOTP, user: publicUser(user), csrf: sess.csrf, can: Object.fromEntries(['users', 'tokens', 'waitlist', 'audit', 'settings', 'create', 'editAny', 'approve', 'schedule', 'publishNow', 'pause'].map(a => [a, can(user, a)])), settings, checklist: CHECKLIST });
    }
    if (m === 'POST' && p === '/logout') {
      await store.sessions.update(s => { delete s[sess.key]; return s; });
      res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}; Max-Age=0`);
      return json(200, { ok: true });
    }
    if (m === 'POST' && p === '/password') {
      const b = await body(req, 4096);
      if (!(await verifyPassword(String(b.current || ''), user.passwordHash))) throw err(401, 'رمز فعلی درست نیست');
      if (String(b.password || '').length < PASSWORD_MIN) throw err(400, `رمز باید دست‌کم ${PASSWORD_MIN} نویسه باشد`);
      const step = TOTP ? checkTotp(unseal(user.totpSecret), String(b.code || ''), user.totpLastStep ?? -1) : null;
      if (TOTP && step < 0) throw err(401, 'کد دومرحله‌ای درست نیست');
      const passwordHash = await hashPassword(String(b.password || ''));
      await store.users.update(list => { const u = list.find(x => x.id === user.id); Object.assign(u, { passwordHash, passwordChangedAt: nowIso() }, TOTP ? { totpLastStep: step } : {}); return list; });
      await revokeSessions(user.id, sess.key);
      await audit(req, by, 'user.password_changed');
      return json(200, { ok: true });
    }

    /* posts */
    if (m === 'GET' && p === '/posts') {
      const posts = (await store.listPosts()).filter(x => x.status !== 'archived' || url.searchParams.get('archived'));
      return json(200, { posts: posts.map(summary).sort((a, b) => (a.slot || '9').localeCompare(b.slot || '9') || b.updatedAt.localeCompare(a.updatedAt)), live: getLive().map(x => ({ slug: x.slug, title: x.fm?.title, date: x.fm?.date, primary: (x.fm?.keywords || '').split(/[,،]/)[0]?.trim() })) });
    }
    if (m === 'POST' && p === '/posts') {
      if (!can(user, 'create')) throw err(403, 'اجازهٔ ساخت مقاله ندارید');
      const b = await body(req, MD_MAX + 4096);
      let parsed; try { parsed = parseText(String(b.markdown || ''), 'post'); } catch (e) { throw err(400, e.message); }
      const post = await withLock('slugs', async () => {
        const posts = await store.listPosts();
        if (posts.some(x => x.slug === parsed.slug && x.status !== 'archived') || getLive().some(x => x.slug === parsed.slug)) throw err(409, `نامک «${parsed.slug}» قبلاً استفاده شده است`);
        return store.createPost({ slug: parsed.slug, title: parsed.title, primary: parsed.keywords[0] || '', status: 'draft', kind: 'new', author: by });
      });
      await saveRevision(post.id, String(b.markdown), by);
      await audit(req, by, 'post.create', { post: post.id, slug: parsed.slug });
      return json(201, { id: post.id });
    }
    // adopt a live post (from git) into the panel for a Monday refresh
    if (m === 'POST' && p === '/posts/adopt') {
      if (!can(user, 'editAny')) throw err(403, 'اجازه ندارید');
      const b = await body(req, 4096);
      const slug = String(b.slug || '');
      const live = getLive().find(x => x.slug === slug);
      if (!live) throw err(404, 'این مقاله روی سایت نیست');
      const posts = await store.listPosts();
      const have = posts.find(x => x.slug === slug && x.status !== 'archived');
      if (have) return json(200, { id: have.id });
      const md = await readFile(path.join(root, 'content', 'blog', `${slug}.md`), 'utf8');
      const post = await store.createPost({ slug, title: live.fm?.title || slug, primary: (live.fm?.keywords || '').split(/[,،]/)[0]?.trim(), status: 'published', kind: 'refresh', author: 'git', liveRev: 1, cluster: live.fm?.cluster, publishedAt: `${live.fm?.date}T08:00:00Z` });
      await store.writeRev(post.id, 1, md);
      for (const [name, spec] of Object.entries(ASSETS)) { try { await store.writeAsset(post.id, name, await readFile(path.join(root, 'dist', spec.public(slug).replace(/^public\//, '')))); } catch { /* covers optional */ } }
      await store.updatePost(post.id, x => ({ ...x, rev: 1, coverTitle: `${live.fm?.title}|${live.fm?.cluster}`, verifiedAt: null }));
      await audit(req, by, 'post.adopt', { post: post.id, slug });
      return json(201, { id: post.id });
    }
    let mm;
    if ((mm = p.match(/^\/posts\/([A-Za-z0-9_-]{6,40})(?:\/(.+))?$/))) {
      const [, id, sub = ''] = mm;
      const post = await store.getPost(id);
      if (!post) throw err(404, 'مقاله پیدا نشد');
      if (m === 'GET' && sub === '') {
        const md = await currentMd(post);
        const l = md ? await lint(post, md) : { fails: [], warns: [], seo: {} };
        return json(200, { post: { ...post, history: post.history.slice(-50) }, markdown: md, lint: { fails: l.fails, warns: l.warns, seo: l.seo }, actions: [...allowed(user, post, { solo: await soloOwner(user) })], canEdit: canEdit(user, post), assets: Object.fromEntries(Object.keys(ASSETS).map(n => [n, store.hasAsset(id, n)])), slots: post.kind === 'refresh' ? nextSlots('refresh', new Date(), 6) : nextSlots('new', new Date(), 10) });
      }
      if (m === 'GET' && /^rev\/\d+$/.test(sub)) {
        const n = Number(sub.split('/')[1]); if (n < 1 || n > post.rev) throw err(404, 'نسخه پیدا نشد');
        return json(200, { rev: n, markdown: await store.readRev(id, n) });
      }
      if (m === 'PUT' && sub === '') {
        if (!canEdit(user, post)) throw err(403, 'اجازهٔ ویرایش این مقاله را ندارید');
        const b = await body(req, MD_MAX + 4096);
        const out = await saveRevision(id, String(b.markdown || ''), by, { baseRev: b.rev });
        await audit(req, by, 'post.edit', { post: id, rev: out.rev });
        return json(200, { rev: out.rev, status: out.status });
      }
      if (m === 'POST' && sub === 'lint') {
        const b = await body(req, MD_MAX + 4096);
        const l = await lint(post, String(b.markdown ?? await currentMd(post)), b.slot || null);
        return json(200, { fails: l.fails, warns: l.warns, seo: l.seo });
      }
      if (m === 'POST' && sub === 'preview') {
        const b = await body(req, MD_MAX + 4096);
        const key = newId(18);
        previews.set(key, { html: previewHtml(String(b.markdown ?? await currentMd(post)), id), uid: user.id, exp: Date.now() + 10 * 60e3 });
        for (const [k, v] of previews) if (v.exp < Date.now() || previews.size > 200) previews.delete(k);
        return json(200, { url: `/api/cms/preview/${key}` });
      }
      if (m === 'POST' && sub === 'action') {
        const b = await body(req, 8192);
        const action = String(b.action || '');
        // actions that take a calendar slot run under the same lock as the engine's ingest
        const out = ['schedule', 'publishNow'].includes(action)
          ? await withLock('slugs', async () => transition(req, user, await store.getPost(id), action, b))
          : await transition(req, user, post, action, b);
        return json(200, { post: summary(out) });
      }
      if (m === 'POST' && sub === 'comments') {
        if (!can(user, 'comment')) throw err(403, 'اجازه ندارید');
        const b = await body(req, 8192);
        const text = String(b.text || '').trim().slice(0, 4000); if (!text) throw err(400, 'متن نظر خالی است');
        const out = await store.updatePost(id, x => ({ ...x, comments: [...x.comments, { id: newId(6), by, name: user.name, at: nowIso(), rev: x.rev, text }].slice(-300) }));
        return json(200, { comments: out.comments });
      }
      if (m === 'POST' && sub === 'checklist') {
        // the checklist is the reviewer's sign-off: never the author or someone who edited this text
        if (!can(user, 'approve') || ((isAuthor(user, post) || (post.editors || []).includes(by)) && !(await soloOwner(user)))) throw err(403, 'چک‌لیست را بازبینی می‌زند که این متن را ننوشته و ویرایش نکرده است');
        const b = await body(req, 2048);
        const item = CHECKLIST.find(c => c.id === b.item); if (!item) throw err(400, 'مورد نامعتبر');
        const out = await store.updatePost(id, x => ({ ...x, checklist: { ...x.checklist, [item.id]: b.value ? { by, at: nowIso(), rev: x.rev } : undefined } }));
        await audit(req, by, 'post.checklist', { post: id, item: item.id, value: !!b.value });
        return json(200, { checklist: out.checklist });
      }
      if (m === 'POST' && sub === 'verified') {
        if (!can(user, 'approve')) throw err(403, 'اجازه ندارید');
        const out = await store.updatePost(id, x => ({ ...x, verifiedAt: nowIso(), verifiedBy: by }));
        await audit(req, by, 'post.verified', { post: id });
        return json(200, { verifiedAt: out.verifiedAt });
      }
      if (m === 'PUT' && sub.startsWith('assets/')) {
        const name = sub.slice(7);
        if (!canEdit(user, post)) throw err(403, 'اجازه ندارید');
        const buf = await rawBody(req, 2 * 1024 * 1024);
        const problem = checkAsset(name, buf); if (problem) throw err(422, problem);
        await store.writeAsset(id, name, buf);
        const allThere = Object.keys(ASSETS).every(n => n === name || store.hasAsset(id, n));
        // a new image needs a new sign-off like a new text (the live site keeps its own copy until then)
        await store.updatePost(id, x => ({ ...x, ...(allThere ? { coverStale: false, coverTitle: `${x.title}|${x.cluster}` } : {}), ...imageChangePatch(x, by) }));
        await audit(req, by, 'post.asset', { post: id, name });
        return json(200, { ok: true });
      }
      if (m === 'GET' && sub.startsWith('assets/')) {
        const name = sub.slice(7);
        const file = store.assetPath(id, name);
        try { return send(req, res, 200, await readFile(file), ASSETS[name].type === 'webp' ? 'image/webp' : 'image/jpeg', { 'Cache-Control': 'private, no-store' }); }
        catch { throw err(404, 'تصویر نیست'); }
      }
    }

    if (m === 'GET' && (mm = p.match(/^\/preview\/([A-Za-z0-9_-]{20,30})$/))) {
      const v = previews.get(mm[1]);
      if (!v || v.uid !== user.id || v.exp < Date.now()) throw err(404, 'پیش‌نمایش منقضی شده است');
      return send(req, res, 200, v.html, 'text/html; charset=utf-8', PREVIEW_HEADERS);
    }

    /* calendar, settings */
    if (m === 'GET' && p === '/calendar') {
      const posts = await store.listPosts();
      const sched = posts.filter(x => x.status === 'scheduled').map(summary);
      const ready = posts.filter(x => ['approved', 'scheduled'].includes(x.status) && x.kind !== 'refresh').length;
      return json(200, { slots: { new: nextSlots('new', new Date(), 12), refresh: nextSlots('refresh', new Date(), 6) }, scheduled: sched, buffer: ready, settings: await store.settings.read(), days: SLOT_DAYS });
    }
    if (m === 'POST' && p === '/settings') {
      if (!can(user, 'pause')) throw err(403, 'اجازه ندارید');
      const b = await body(req, 2048);
      if (b.autopilot !== undefined && !can(user, 'settings')) throw err(403, 'فقط مالک انتشار خودکار را روشن یا خاموش می‌کند');
      const out = await store.settings.update(s => ({
        ...s,
        ...(b.paused !== undefined ? { paused: !!b.paused, pausedBy: by, pausedAt: nowIso() } : {}),
        ...(b.autopilot !== undefined ? { autopilot: !!b.autopilot, autopilotBy: by, autopilotAt: nowIso() } : {}),
      }));
      if (b.paused !== undefined) await audit(req, by, b.paused ? 'queue.pause' : 'queue.resume');
      if (b.autopilot !== undefined) await audit(req, by, b.autopilot ? 'autopilot.on' : 'autopilot.off');
      return json(200, out);
    }
    if (m === 'GET' && p === '/status') {
      let last = null; try { last = JSON.parse(await readFile(path.join(dataDir, 'publisher-status.json'), 'utf8')); } catch {}
      return json(200, { publisher: last, problems: await healthProblems({ store, dataDir }) });
    }

    /* owner only */
    if (p.startsWith('/users')) return usersRoute(req, res, user, p, m);
    if (p.startsWith('/tokens')) return tokensRoute(req, res, user, p, m);
    if (m === 'GET' && p === '/audit') { if (!can(user, 'audit')) throw err(403, 'فقط مالک'); return json(200, { entries: await store.readAudit(400) }); }
    if (m === 'GET' && p === '/waitlist') {
      if (!can(user, 'waitlist')) throw err(403, 'فقط مالک');
      let list = []; try { list = JSON.parse(await readFile(path.join(process.env.SITE_DATA_DIR || path.join(root, 'data'), 'waitlist.json'), 'utf8')); } catch {}
      await audit(req, by, 'waitlist.view', { count: list.length });
      return json(200, { entries: list.map(x => ({ name: x.name, email: x.email, mobile: x.mobile || x.phone || '', role: x.role, usecase: x.usecase || x.useCase || '', page: x.page, createdAt: x.createdAt, source: x.source })) });
    }
    throw err(404, 'مسیر پیدا نشد');
  }

  async function usersRoute(req, res, user, p, m) {
    if (!can(user, 'users')) throw err(403, 'فقط مالک');
    const by = `user:${user.id}`;
    if (m === 'GET' && p === '/users') return send(req, res, 200, { users: (await store.users.read()).map(publicUser) });
    if (m === 'POST' && p === '/users') {
      const b = await body(req, 4096);
      const email = String(b.email || '').trim().toLowerCase();
      if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(email)) throw err(400, 'ایمیل نامعتبر است');
      if (!ROLES.includes(b.role) || b.role === 'owner') throw err(400, 'نقش نامعتبر است');
      const invite = randomBytes(24).toString('base64url');
      await store.users.update(list => {
        if (list.some(u => u.email === email)) throw err(409, 'این ایمیل قبلاً عضو است');
        list.push({ id: newId(8), email, name: String(b.name || '').slice(0, 80), role: b.role, createdAt: nowIso(), inviteHash: sha256(invite), inviteExp: Date.now() + INVITE_MS });
        return list;
      });
      await audit(req, by, 'user.invite', { email, role: b.role });
      return send(req, res, 201, { invite: `/setup#${invite}` });
    }
    const mm = p.match(/^\/users\/([A-Za-z0-9_-]{6,40})(\/reset)?$/);
    if (mm && m === 'PATCH') {
      const b = await body(req, 2048);
      if (mm[1] === user.id) throw err(400, 'نقش یا وضعیت حساب خودتان را از اینجا عوض نکنید');
      await store.users.update(list => {
        const u = list.find(x => x.id === mm[1]); if (!u) throw err(404, 'کاربر پیدا نشد');
        if (u.role === 'owner') throw err(400, 'حساب مالک را نمی‌شود تغییر داد');
        if (b.role !== undefined) { if (!ROLES.includes(b.role) || b.role === 'owner') throw err(400, 'نقش نامعتبر'); u.role = b.role; }
        if (b.disabled !== undefined) u.disabled = !!b.disabled;
        return list;
      });
      await revokeSessions(mm[1]);
      await audit(req, by, 'user.update', { target: mm[1], role: b.role, disabled: b.disabled });
      return send(req, res, 200, { ok: true });
    }
    if (mm && mm[2] && m === 'POST') {
      const invite = randomBytes(24).toString('base64url');
      await store.users.update(list => {
        const u = list.find(x => x.id === mm[1]); if (!u) throw err(404, 'کاربر پیدا نشد');
        if (u.role === 'owner') throw err(400, 'حساب مالک فقط از خط فرمان سرور بازنشانی می‌شود');
        Object.assign(u, { passwordHash: null, totpSecret: null, recovery: [], inviteHash: sha256(invite), inviteExp: Date.now() + INVITE_MS });
        return list;
      });
      await revokeSessions(mm[1]);
      await audit(req, by, 'user.reset', { target: mm[1] });
      return send(req, res, 200, { invite: `/setup#${invite}` });
    }
    throw err(404, 'مسیر پیدا نشد');
  }

  // A fresh TOTP code for sensitive actions; consumed inside the users lock (no replay).
  async function requireTotp(user, code, password) {
    if (!TOTP) { if (!(await verifyPassword(String(password || ''), user.passwordHash))) throw err(401, 'رمز عبور درست نیست'); return; }
    let ok = false;
    await store.users.update(list => { const u = list.find(x => x.id === user.id); const s = u?.totpSecret ? checkTotp(unseal(u.totpSecret), String(code || ''), u.totpLastStep ?? -1) : -1; if (s >= 0) { u.totpLastStep = s; ok = true; } return list; });
    if (!ok) throw err(401, 'کد دومرحله‌ای درست نیست');
  }

  async function tokensRoute(req, res, user, p, m) {
    if (!can(user, 'tokens')) throw err(403, 'فقط مالک');
    const by = `user:${user.id}`;
    if (m === 'GET' && p === '/tokens') return send(req, res, 200, { tokens: (await store.tokens.read()).map(({ hash, ...t }) => t) });
    if (m === 'POST' && p === '/tokens') {
      const b = await body(req, 2048);
      const scope = ['ingest', 'autopilot', 'export'].includes(b.scope) ? b.scope : null; if (!scope) throw err(400, 'دامنهٔ توکن نامعتبر');
      await requireTotp(user, b.code, b.password);
      const days = Math.min(Math.max(Number(b.days) || 90, 1), 365);
      const token = newToken(scope === 'export' ? 'ci_exp' : scope === 'autopilot' ? 'ci_auto' : 'ci_ing');
      const t = { id: newId(6), name: String(b.name || scope).slice(0, 60), scope, created: nowIso(), expires: new Date(Date.now() + days * 86400e3).toISOString(), revoked: false, hash: tokenHash(token), lastUsed: null };
      await store.tokens.update(list => { list.push(t); return list; });
      await audit(req, by, 'token.create', { token: t.id, scope });
      return send(req, res, 201, { token, id: t.id });
    }
    const mm = p.match(/^\/tokens\/([A-Za-z0-9_-]{4,20})$/);
    if (mm && m === 'DELETE') {
      await store.tokens.update(list => { const t = list.find(x => x.id === mm[1]); if (t) t.revoked = true; return list; });
      await audit(req, by, 'token.revoke', { token: mm[1] });
      return send(req, res, 200, { ok: true });
    }
    throw err(404, 'مسیر پیدا نشد');
  }

  /* ---------- agent endpoints ---------- */
  async function agentToken(req, scope) {
    const h = String(req.headers.authorization || '');
    const tok = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
    if (!tok) throw err(401, 'token required');
    const hash = tokenHash(tok);
    const t = (await store.tokens.read()).find(x => x.hash === hash);
    if (!t || t.revoked || Date.now() > +new Date(t.expires) || ![].concat(scope).includes(t.scope)) throw err(401, 'invalid token');
    if (ingestLimit.blocked(t.id)) throw err(429, 'too many requests');
    ingestLimit.hit(t.id);
    store.tokens.update(list => { const x = list.find(y => y.id === t.id); if (x) x.lastUsed = nowIso(); return list; }).catch(() => {});
    return t;
  }
  async function agentRoute(req, res, p, url) {
    if (p === '/ingest' && req.method === 'POST') {
      const t = await agentToken(req, ['ingest', 'autopilot']);
      const b = await body(req, 8 * 1024 * 1024);
      const md = String(b.markdown || '');
      let parsed; try { parsed = parseText(md, 'post'); } catch (e) { throw err(400, e.message); }
      const assets = {};
      for (const [name, b64] of Object.entries(b.assets || {})) {
        if (!ASSETS[name]) throw err(400, `unknown asset ${name}`);
        const buf = Buffer.from(String(b64), 'base64');
        const problem = checkAsset(name, buf); if (problem) throw err(422, problem);
        assets[name] = buf;
      }
      const verifiedAt = b.verifiedAt && !Number.isNaN(+new Date(b.verifiedAt)) ? new Date(b.verifiedAt).toISOString() : null;
      if (verifiedAt && +new Date(verifiedAt) > Date.now() + 5 * 60e3) throw err(422, 'verifiedAt is in the future');
      return withLock('slugs', () => ingestOne(req, res, t, b, md, parsed, assets, verifiedAt));
    }
    if (p === '/export' && req.method === 'GET') return exportPosts(req, res, url);
    // the re-verification agent: posts going live in the next ?days (default 14) whose facts need a fresh check
    if (p === '/queue' && req.method === 'GET') {
      await agentToken(req, 'autopilot');
      const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 14, 1), 400);
      // ?text=0: the whole calendar without article text (the content engine's duplicate-topic check)
      const withText = url.searchParams.get('text') !== '0';
      const until = Date.now() + days * 86400e3;
      const list = (await store.listPosts()).filter(x => ['scheduled', 'approved'].includes(x.status) && x.kind !== 'refresh' && (!x.slot || +new Date(x.slot) <= until)).sort((a, b) => String(a.slot || '9').localeCompare(String(b.slot || '9')));
      const out = [];
      for (const x of list) out.push({ slug: x.slug, title: x.title, primary: x.primary || '', status: x.status, slot: x.slot || null, verifiedAt: x.verifiedAt || null, rev: x.rev, error: x.error || null, ...(withText ? { markdown: await store.readRev(x.id, x.rev) } : {}) });
      return send(req, res, 200, { now: nowIso(), days, posts: out });
    }
    throw err(404, 'not found');
  }
  async function ingestOne(req, res, t, b, md, parsed, assets, verifiedAt) {
    {
      const by = `agent:${t.name}`;
      const posts = await store.listPosts();
      let post = posts.find(x => x.slug === parsed.slug && x.status !== 'archived');
      if (!post && posts.some(x => x.slug === parsed.slug && x.status === 'archived')) throw err(409, 'this slug was archived in the panel; a person has to restore it');
      if (post && (post.status === 'published' || post.liveRev) && post.kind !== 'refresh') throw err(409, 'this slug is live; send a refresh instead');
      if (!post && getLive().some(x => x.slug === parsed.slug)) throw err(409, 'this slug is already live on the site');
      let created = false;
      if (!post) { post = await store.createPost({ slug: parsed.slug, title: parsed.title, primary: parsed.keywords[0] || '', status: 'draft', kind: 'new', author: by, bv: Number(b.bv) || null, evidence: String(b.evidence || '').slice(0, 8000) }); created = true; }
      // a re-verification that only changes the "last reviewed" date keeps the approval
      const before = post.rev ? await store.readRev(post.id, post.rev) : '';
      const nb = before ? withoutNoteDate(before) : null;
      const sameText = !!before && nb !== null && nb === withoutNoteDate(md);
      // a person's work in the panel is never overwritten by the engine
      const humanEdited = (post.history || []).some(hh => String(hh.by).startsWith('user:') && hh.action === 'edit');
      if (!created && humanEdited && !sameText && before !== md) throw err(409, 'a person edited this post in the panel; the engine cannot overwrite it');
      let imagesChanged = false;
      for (const [name, buf] of Object.entries(assets)) {
        let old = null; try { old = await readFile(store.assetPath(post.id, name)); } catch {}
        if (!old || !old.equals(buf)) { imagesChanged = true; await store.writeAsset(post.id, name, buf); }
      }
      if (!sameText) await saveRevision(post.id, md, by);
      // only the "last reviewed" date changed: the sign-off and checklist move to the new revision
      else if (before !== md) await store.updatePost(post.id, async x => {
        const n = x.rev + 1; await store.writeRev(post.id, n, md);
        const bump = v => (v && v.rev === x.rev ? { ...v, rev: n } : v);
        return { ...x, rev: n, approvals: (x.approvals || []).map(bump), checklist: Object.fromEntries(Object.entries(x.checklist || {}).map(([k, v]) => [k, bump(v)])),
          history: [...x.history, { at: nowIso(), by, action: 'reverified', rev: n }].slice(-200) };
      });
      if (imagesChanged && !created) await store.updatePost(post.id, x => ({ ...x, ...imageChangePatch(x, by) }));
      const full = Object.keys(ASSETS).every(n => store.hasAsset(post.id, n));
      // which older articles should link to this one once it is live (applied by the publisher)
      const backlinksFrom = Array.isArray(b.backlinksFrom) ? [...new Set(b.backlinksFrom.map(String).filter(s => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length <= 80 && s !== parsed.slug))].slice(0, 6) : null;
      post = await store.updatePost(post.id, x => ({ ...x, ...(backlinksFrom ? { backlinksFrom } : {}), verifiedAt: verifiedAt || x.verifiedAt, evidence: b.evidence ? String(b.evidence).slice(0, 8000) : x.evidence, bv: Number(b.bv) || x.bv, ...(Object.keys(assets).length && full ? { coverStale: false, coverTitle: `${x.title}|${parsed.cluster}` } : {}) }));
      const l = await lint(post, await currentMd(post));
      const lastHuman = [...(post.history || [])].reverse().find(hh => String(hh.by).startsWith('user:'));
      const rejectedAsIs = post.status === 'draft' && lastHuman?.action === 'reject' && sameText;
      if (['draft', 'failed'].includes(post.status) && !l.fails.length && !rejectedAsIs) post = await store.updatePost(post.id, x => ({ ...x, status: 'review', error: null, history: [...x.history, { at: nowIso(), by, action: 'submit', rev: x.rev }] }));
      let auto = null;
      if (t.scope === 'autopilot' && !l.fails.length) auto = await autopilot(req, post, b, by);
      if (auto?.post) post = auto.post;
      await audit(req, by, created ? 'ingest.create' : 'ingest.update', { post: post.id, slug: parsed.slug, rev: post.rev, kept: !!sameText, autopilot: auto ? (auto.note || 'scheduled') : undefined });
      return send(req, res, created ? 201 : 200, { id: post.id, status: post.status, rev: post.rev, slot: post.slot || null, autopilot: auto ? (auto.note || 'scheduled') : 'off', fails: l.fails, warns: l.warns });
    }
  }
  /* Autopilot: with the owner's switch on, a post sent with an autopilot token that passed every gate
     and carries an independent fact-check is signed off by the agent and put on the calendar.
     A person's edit still sends it back to review (saveRevision), and the owner can unschedule it. */
  async function autopilot(req, post, b, by) {
    const settings = await store.settings.read();
    if (!settings.autopilot) return { note: 'off (owner switch) — waiting for review' };
    // autopilot only signs the engine's own posts, and never one a person has acted on
    if (!String(post.author).startsWith('agent:')) return { note: 'not an engine post — waiting for review' };
    const PERSON_ACTS = ['edit', 'reject', 'unschedule', 'archive', 'restore', 'refresh', 'image', 'approve', 'schedule', 'publishNow'];
    if ((post.history || []).some(hh => String(hh.by).startsWith('user:') && PERSON_ACTS.includes(hh.action))) return { note: 'a person has acted on this post — the panel decides' };
    if (post.kind === 'refresh') return { note: 'refresh posts are reviewed by a person' };
    const fc = b.factCheck || {};
    const summary = String(fc.summary || '').trim();
    if (summary.length < 40 || !fc.by || !fc.at || Number.isNaN(+new Date(fc.at))) return { note: 'no independent fact-check record — waiting for review' };
    const vp = verifyProblem(post.verifiedAt); if (vp) return { note: vp };
    // already signed for this exact revision and on the calendar: keep it as it is
    if (post.status === 'scheduled' && post.approvals?.some(a => a.rev === post.rev)) return { post, note: 'kept' };
    const posts = await store.listPosts();
    const md = await currentMd(post);
    const tryList = [];
    if (b.slot && +new Date(b.slot) > Date.now() + 60 * 60e3) tryList.push(new Date(b.slot));
    if (post.slot) tryList.push(new Date(post.slot));
    for (const s of nextSlots('new', new Date(Date.now() + 60 * 60e3), 80)) tryList.push(s);
    let slot = null;
    for (const s of tryList) { if (!(await slotProblem(post, s, posts)) && !(await lint(post, md, s.toISOString())).fails.length) { slot = s; break; } }
    if (!slot) return { note: 'no free slot in the next 40 weeks' };
    const at = nowIso();
    const sign = { by, at, rev: post.rev, auto: true, factCheck: { by: String(fc.by).slice(0, 80), at: new Date(fc.at).toISOString(), summary: summary.slice(0, 4000) } };
    const out = await store.updatePost(post.id, x => {
      if (x.rev !== post.rev || x.status !== post.status || (x.approvals || []).length !== (post.approvals || []).length || (x.history || []).length !== (post.history || []).length) throw err(409, 'the post changed during autopilot');
      return { ...x, status: 'scheduled', slot: slot.toISOString(), forceNow: false, error: null,
        approvals: [...(x.approvals || []).filter(a => a.rev === x.rev), sign],
        checklist: Object.fromEntries(CHECKLIST.map(c => [c.id, { by, at, rev: x.rev, auto: true }])),
        history: [...x.history, { at, by, action: 'autopilot', note: `approved by autopilot (fact-check: ${sign.factCheck.by}) and scheduled`, rev: x.rev }].slice(-200) };
    });
    await audit(req, by, 'post.autopilot', { post: post.id, slug: post.slug, slot: out.slot });
    return { post: out };
  }

  async function exportPosts(req, res, url) {
    {
      await agentToken(req, 'export');
      const since = url.searchParams.get('since') || '1970-01-01';
      const posts = (await store.listPosts()).filter(x => x.liveRev && x.author !== 'git' && (x.publishedAt || '') >= since);
      const out = [];
      for (const x of posts) out.push({ slug: x.slug, rev: x.liveRev, publishedAt: x.publishedAt, markdown: await store.readRev(x.id, x.liveRev) });
      return send(req, res, 200, { posts: out });
    }
    throw err(404, 'not found');
  }

  function sameOriginLoose(req) {
    const origin = req.headers.origin; if (!origin) return false;
    try { return new URL(origin).host === adminHost; } catch { return false; }
  }
  async function rawBody(req, limit) {
    let size = 0; const chunks = [];
    for await (const c of req) { size += c.length; if (size > limit) throw err(413, 'فایل بیش از حد بزرگ است'); chunks.push(c); }
    return Buffer.concat(chunks);
  }

  function previewHtml(md, id) {
    let html = '', title = '', faqHtml = '';
    try {
      const p = parseText(md, 'post'); title = p.title;
      const { body, faq } = splitFaq(p.body);
      html = renderBody(body).html;
      faqHtml = faq.map(f => `<details open><summary>${escHtml(f.q)}</summary><div>${renderBody(f.a).html}</div></details>`).join('');
    } catch (e) { html = `<p class="err">${escHtml(e.message)}</p>`; }
    return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="robots" content="noindex"><link rel="stylesheet" href="/cms-static/preview.css"></head><body><main class="prose"><img class="cover" src="/api/cms/posts/${id}/assets/cover-800.webp" alt=""><h1>${escHtml(title)}</h1>${html}${faqHtml ? `<section class="faq"><h2>سؤالات متداول</h2>${faqHtml}</section>` : ''}</main></body></html>`;
  }

  return {
    store,
    async handle(req, res) {
      const url = new URL(req.url, 'http://x');
      try { return await route(req, res, url); }
      catch (e) {
        const code = [400, 401, 403, 404, 409, 413, 422, 429, 503].includes(e.code) ? e.code : 500;
        if (code === 500) console.error('[cms]', e);
        return send(req, res, code, { error: code === 500 ? 'خطای داخلی سرور' : e.message, ...(e.extra || {}) });
      }
    },
  };
}

const escHtml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// The preview runs in a sandboxed iframe with no scripts.
const PREVIEW_HEADERS = { 'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'", 'X-Frame-Options': 'SAMEORIGIN' };

// The master-prompt review checklist a second person signs before approval.
export const CHECKLIST = [
  { id: 'intent', fa: 'پاسخ مستقیم به نیت جست‌وجو در ۱۰۰ تا ۱۵۰ کلمهٔ اول و زیر هر H2' },
  { id: 'gain', fa: 'دست‌کم یک چیز که ۵ نتیجهٔ اول فارسی ندارند (مثال، جدول تشخیص، چک‌لیست، تصویر اصیل)' },
  { id: 'sources', fa: 'هر ادعای فنی و هر عدد منبع رسمی دارد؛ هیچ عدد ساختگی یا قیمت نیست' },
  { id: 'keyword', fa: 'کلمهٔ اصلی واقعی است، با مقاله یا صف دیگری تداخل ندارد و طبیعی آمده است' },
  { id: 'honesty', fa: 'هیچ محتوایی دربارهٔ دسترسی از ایران، VPN، خرید اکانت یا راه‌اندازی کلاود ایران نیست' },
  { id: 'links', fa: 'لنگرهای لینک داخلی توصیفی‌اند و لینک محصول حداکثر دوتاست' },
  { id: 'images', fa: 'کاور و تصویر اشتراک‌گذاری دیده شد؛ عنوان بیرون نزده و متن جایگزین توصیفی است' },
  { id: 'language', fa: 'فارسی روان، نیم‌فاصله و اعداد فارسی درست؛ لحن آرام و بدون اغراق' },
];
