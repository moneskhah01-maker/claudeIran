// Content panel of claudeiran.com. No framework and no innerHTML with data: every text goes through textContent.
const app = document.getElementById('app');
let ME = null;           // { user, csrf, can, settings, checklist }
let VIEW = 'dashboard';
let CURRENT_POST = null;

/* ---------- DOM helpers ---------- */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
const clear = el => { while (el.firstChild) el.firstChild.remove(); return el; };
const fa = n => Number(n).toLocaleString('fa-IR');
const when = iso => iso ? new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—';
const day = iso => iso ? new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(iso)) : '—';
const STATE_FA = { draft: 'پیش‌نویس', review: 'در انتظار بازبینی', approved: 'تأییدشده', scheduled: 'زمان‌بندی‌شده', published: 'منتشرشده', failed: 'ناموفق', archived: 'بایگانی' };
const ROLE_FA = { owner: 'مالک', editor: 'سردبیر', reviewer: 'بازبین', writer: 'نویسنده' };
const ACTION_FA = { submit: 'ارسال برای بازبینی', approve: 'تأیید', reject: 'برگرداندن به نویسنده', schedule: 'زمان‌بندی', unschedule: 'برداشتن از تقویم', publishNow: 'انتشار همین حالا', archive: 'بایگانی', restore: 'بازگرداندن', refresh: 'شروع به‌روزرسانی', autopilot: 'تأیید و زمان‌بندی خودکار', held: 'نگه داشته شد', reverified: 'بازبینی دوبارهٔ منابع', image: 'تغییر تصویر', published: 'منتشر شد', failed: 'ناموفق', edit: 'ویرایش' };
const pill = s => h('span', { class: `pill ${s}` }, STATE_FA[s] || s);
function toast(text) { const t = h('div', { class: 'toast', role: 'status' }, text); document.body.append(t); setTimeout(() => t.remove(), 3800); }

/* ---------- API ---------- */
async function api(path, { method = 'GET', body, raw } = {}) {
  const headers = {};
  if (method !== 'GET') headers['X-CSRF'] = ME?.csrf || '';
  if (body !== undefined && !raw) headers['Content-Type'] = 'application/json';
  if (raw) headers['Content-Type'] = 'application/octet-stream';
  const r = await fetch(`/api/cms${path}`, { method, headers, credentials: 'same-origin', body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined });
  let data = {}; try { data = await r.json(); } catch {}
  if (r.status === 401 && ME && !path.startsWith('/login')) { ME = null; renderLogin('نشست شما تمام شد؛ دوباره وارد شوید.'); throw Object.assign(new Error('401'), { silent: true }); }
  if (!r.ok) throw Object.assign(new Error(data.error || `خطا ${r.status}`), { data, status: r.status });
  return data;
}
function errBox(e) {
  const box = h('div', { class: 'msg err', role: 'alert' }, e.message);
  if (e.data?.fails?.length) box.append(h('ul', { class: 'list' }, e.data.fails.map(f => h('li', {}, f))));
  return box;
}

/* ---------- auth ---------- */
function renderLogin(note = '') {
  let ticket = null;
  const msg = h('div');
  const email = h('input', { type: 'email', autocomplete: 'username', required: true, dir: 'ltr' });
  const pass = h('input', { type: 'password', autocomplete: 'current-password', required: true, dir: 'ltr' });
  const code = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', dir: 'ltr', maxlength: 20, placeholder: '۶ رقم یا کد بازیابی' });
  const step2 = h('label', { hidden: true }, 'کد دومرحله‌ای', code);
  const btn = h('button', { class: 'btn primary', type: 'submit' }, 'ورود');
  const form = h('form', { onsubmit: async ev => {
    ev.preventDefault(); clear(msg); btn.disabled = true;
    try {
      if (!ticket) {
        const r = await api('/login', { method: 'POST', body: { email: email.value, password: pass.value } });
        if (r.ok) { await boot(); return; } // two-step login is off on this server
        ticket = r.ticket; step2.hidden = false; email.disabled = pass.disabled = true; btn.textContent = 'تأیید کد'; code.focus();
      } else {
        await api('/login/totp', { method: 'POST', body: { ticket, code: code.value } });
        await boot();
      }
    } catch (e) { if (!e.silent) msg.append(errBox(e)); if (e.status === 401 && ticket && /زمان/.test(e.message)) { ticket = null; step2.hidden = true; email.disabled = pass.disabled = false; btn.textContent = 'ورود'; } }
    btn.disabled = false;
  } },
    h('h1', {}, 'پنل محتوای کلاود ایران'),
    h('p', {}, 'ورود با ایمیل و رمز.'),
    note ? h('div', { class: 'msg info' }, note) : null, msg,
    h('label', {}, 'ایمیل', email), h('label', {}, 'رمز', pass), step2, btn);
  clear(app).append(h('div', { class: 'auth' }, form));
  email.focus();
}

function renderSetup(invite) {
  const msg = h('div');
  const p1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 12, required: true, dir: 'ltr' });
  const p2 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 12, required: true, dir: 'ltr' });
  const box = h('div', { class: 'auth' });
  const form = h('form', { onsubmit: async ev => {
    ev.preventDefault(); clear(msg);
    if (p1.value !== p2.value) return msg.append(h('div', { class: 'msg err' }, 'دو رمز یکی نیستند.'));
    try {
      const r = await api('/setup', { method: 'POST', body: { invite, password: p1.value } });
      if (r.ok) { history.replaceState(null, '', '/'); await boot(); return; } // two-step login is off
      step2(r);
    } catch (e) { msg.append(errBox(e)); }
  } },
    h('h1', {}, 'ساخت حساب'), h('p', {}, 'رمزی دست‌کم ۱۲ نویسه بگذارید. بعد از ثبت، مستقیم وارد پنل می‌شوید.'),
    msg, h('label', {}, 'رمز تازه', p1), h('label', {}, 'تکرار رمز', p2), h('button', { class: 'btn primary', type: 'submit' }, 'ادامه'));
  function step2({ ticket, secret, uri }) {
    const code = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', dir: 'ltr', maxlength: 6, required: true });
    const m2 = h('div');
    const f2 = h('form', { onsubmit: async ev => {
      ev.preventDefault(); clear(m2);
      try { const r = await api('/setup/totp', { method: 'POST', body: { ticket, code: code.value } }); history.replaceState(null, '', '/'); step3(r); }
      catch (e) { m2.append(errBox(e)); }
    } },
      h('h1', {}, 'ورود دومرحله‌ای'),
      h('p', {}, 'در برنامهٔ احراز هویت گوشی، «افزودن حساب» و بعد «وارد کردن کلید» را بزنید و این کلید را وارد کنید (نوع: بر پایهٔ زمان):'),
      h('div', { class: 'secret' }, secret.replace(/(.{4})/g, '$1 ').trim()),
      h('p', {}, 'روی گوشی‌ای که این صفحه را باز کرده‌اید، می‌توانید مستقیم هم اضافه کنید: ', h('a', { href: uri }, 'افزودن به برنامهٔ احراز هویت')),
      m2, h('label', {}, 'کد ۶ رقمی که برنامه نشان می‌دهد', code), h('button', { class: 'btn primary', type: 'submit' }, 'تأیید و ورود'));
    clear(box).append(f2); code.focus();
  }
  function step3({ recoveryCodes }) {
    const text = recoveryCodes.join('\n');
    const dl = h('a', { class: 'btn', download: 'claudeiran-panel-recovery-codes.txt', href: URL.createObjectURL(new Blob([text + '\n'], { type: 'text/plain' })) }, 'دانلود کدها');
    clear(box).append(h('div', { class: 'box' },
      h('h1', {}, 'کدهای بازیابی'),
      h('p', {}, 'اگر گوشی را گم کردید، با هر کدام از این کدها یک بار می‌توانید وارد شوید. جایی امن نگهشان دارید؛ دوباره نشان داده نمی‌شوند.'),
      h('div', { class: 'codes' }, recoveryCodes.map(c => h('span', {}, c))),
      h('div', { class: 'row' }, dl, h('button', { class: 'btn primary', onclick: () => boot() }, 'ورود به پنل'))));
  }
  box.append(form); clear(app).append(box); p1.focus();
}

/* ---------- shell ---------- */
const NAV = [
  ['dashboard', 'نمای کلی', () => true], ['posts', 'مقاله‌ها', () => true], ['calendar', 'تقویم انتشار', () => true],
  ['users', 'کاربران', c => c.users], ['tokens', 'توکن‌های ایجنت', c => c.tokens], ['waitlist', 'فهرست انتظار', c => c.waitlist], ['audit', 'گزارش فعالیت', c => c.audit], ['account', 'حساب من', () => true],
];
async function boot() {
  try { ME = await api('/me'); } catch (e) { if (!e.silent) renderLogin(); return; }
  go(VIEW);
}
function shell(content, counts = {}) {
  const menuBtn = h('button', { class: 'menu', 'aria-expanded': 'false', 'aria-controls': 'nav-items', onclick: () => { const open = side.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', String(open)); } }, 'منو', counts.posts ? h('span', { class: 'count' }, fa(counts.posts)) : null);
  const current = (NAV.find(([k]) => k === VIEW) || [, 'مقاله'])[1];
  const side = h('nav', { class: 'side', 'aria-label': 'بخش‌های پنل' }, h('div', { class: 'top' }, h('div', { class: 'brand' }, 'کلاود ایران · محتوا', h('small', {}, current)), menuBtn),
    h('div', { class: 'items', id: 'nav-items' }, NAV.filter(([, , ok]) => ok(ME.can)).map(([k, label]) => h('button', { 'aria-current': VIEW === k ? 'page' : null, onclick: () => go(k) }, label, counts[k] ? h('span', { class: 'count' }, fa(counts[k])) : null))),
    h('div', { class: 'who' }, h('b', {}, ME.user.name || ME.user.email), ROLE_FA[ME.user.role], ' · ', h('a', { href: '#', onclick: async ev => { ev.preventDefault(); await api('/logout', { method: 'POST' }).catch(() => {}); ME = null; renderLogin('خارج شدید.'); } }, 'خروج')));
  clear(app).append(h('div', { class: 'shell' }, side, h('main', { id: 'main' }, content)));
}
async function go(view, arg) {
  VIEW = view;
  const main = h('div', {}, h('p', { class: 'muted' }, 'در حال بارگذاری…'));
  let counts = {};
  try { const r = await api('/posts'); counts.posts = r.posts.filter(p => p.status === 'review' || p.status === 'failed').length; } catch {}
  shell(main, counts);
  try {
    const views = { dashboard, posts, calendar, users, tokens, waitlist, audit, account, post: () => postView(arg) };
    clear(main).append(await (views[view] || dashboard)());
  } catch (e) { if (!e.silent) clear(main).append(errBox(e)); }
}

/* ---------- dashboard ---------- */
async function dashboard() {
  const [cal, list, st] = await Promise.all([api('/calendar'), api('/posts'), api('/status')]);
  const by = s => list.posts.filter(p => p.status === s).length;
  const ps = st.publisher;
  const next = cal.scheduled.sort((a, b) => a.slot.localeCompare(b.slot))[0];
  return h('div', {},
    h('h1', { class: 'page' }, 'نمای کلی', cal.settings.paused ? h('span', { class: 'pill failed' }, 'صف متوقف است') : null),
    (st.problems || []).length ? h('div', { class: 'msg err', role: 'alert' }, h('b', {}, 'هشدارهای باز'), h('ul', {}, st.problems.map(x => h('li', {}, x.text)))) : null,
    h('div', { class: 'grid g3' },
      h('div', { class: 'card stat' }, h('b', {}, fa(cal.buffer)), h('span', {}, 'مقالهٔ آماده (تأییدشده یا زمان‌بندی‌شده)')),
      h('div', { class: 'card stat' }, h('b', {}, fa(by('review'))), h('span', {}, 'در انتظار بازبینی')),
      h('div', { class: 'card stat' }, h('b', {}, fa(by('failed'))), h('span', {}, 'ناموفق')),
      h('div', { class: 'card stat' }, h('b', {}, fa(list.live.length)), h('span', {}, 'مقالهٔ روی سایت'))),
    h('div', { class: `card auto ${cal.settings.autopilot ? 'on' : ''}` }, h('h2', {}, 'انتشار خودکار: ', cal.settings.autopilot ? 'روشن' : 'خاموش'),
      h('p', { class: 'muted' }, cal.settings.autopilot
        ? 'مقاله‌هایی که موتور محتوا با راستی‌آزمایی مستقل می‌فرستد و همهٔ گیت‌های کیفیت را رد می‌کنند، خودکار تأیید و در اولین نوبت خالی زمان‌بندی می‌شوند. هر ویرایش انسانی مقاله را به بازبینی برمی‌گرداند.'
        : 'همهٔ مقاله‌های موتور محتوا منتظر بازبینی و تأیید در پنل می‌مانند.'),
      ME.can.settings ? h('button', { class: `btn ${cal.settings.autopilot ? 'danger' : 'accent'}`, onclick: () => toggleAutopilot(cal.settings.autopilot, 'dashboard') }, cal.settings.autopilot ? 'خاموش کردن انتشار خودکار' : 'روشن کردن انتشار خودکار') : null),
    h('div', { class: 'card' }, h('h2', {}, 'انتشار بعدی'), next ? h('p', {}, when(next.slot), ' · ', h('a', { href: '#', onclick: e => { e.preventDefault(); go('post', next.id); } }, next.title)) : h('p', { class: 'muted' }, 'هیچ مقاله‌ای زمان‌بندی نشده است.')),
    h('div', { class: 'card' }, h('h2', {}, 'آخرین اجرای انتشارگر'), ps ? h('p', {}, `${when(ps.at)} · ${({ idle: 'کاری نبود', published: `منتشر شد: ${ps.slug}`, failed: `ناموفق: ${ps.slug} — ${ps.reason}`, paused: 'صف متوقف بود', rebuilt: 'نسخهٔ تازه ساخته شد', held: `نگه داشته شد (نیاز به بازبینی دوباره): ${ps.slug}`, skipped: `رد شد چون مقاله وسط کار عوض شد: ${ps.slug}`, error: `خطا: ${ps.reason}` })[ps.state] || ps.state}`) : h('p', { class: 'muted' }, 'هنوز اجرا نشده است.')));
}

async function toggleAutopilot(on, back) {
  if (!confirm(on ? 'انتشار خودکار خاموش شود؟ مقاله‌های تازهٔ موتور محتوا منتظر تأیید شما می‌مانند (مقاله‌های زمان‌بندی‌شده سر جایشان می‌مانند).' : 'انتشار خودکار روشن شود؟ مقاله‌هایی که با راستی‌آزمایی مستقل می‌رسند و همهٔ گیت‌ها را رد می‌کنند، بدون تأیید دستی زمان‌بندی و منتشر می‌شوند.')) return;
  try { await api('/settings', { method: 'POST', body: { autopilot: !on } }); toast(on ? 'انتشار خودکار خاموش شد' : 'انتشار خودکار روشن شد'); go(back); } catch (e) { if (!e.silent) toast(e.message); }
}

/* ---------- posts ---------- */
let POST_FILTER = 'all';
async function posts() {
  const r = await api('/posts');
  const wrap = h('div');
  const filters = [['all', 'همه'], ['review', 'بازبینی'], ['draft', 'پیش‌نویس'], ['approved', 'تأییدشده'], ['scheduled', 'زمان‌بندی‌شده'], ['published', 'منتشرشده'], ['failed', 'ناموفق']];
  const render = () => {
    const rows = r.posts.filter(p => POST_FILTER === 'all' || p.status === POST_FILTER);
    clear(wrap).append(
      h('div', { class: 'tabs', role: 'group', 'aria-label': 'فیلتر وضعیت' }, filters.map(([k, l]) => h('button', { 'aria-pressed': POST_FILTER === k ? 'true' : 'false', onclick: () => { POST_FILTER = k; render(); } }, l, ' ', fa(k === 'all' ? r.posts.length : r.posts.filter(p => p.status === k).length)))),
      h('div', { class: 'card tw' }, rows.length ? h('table', {}, h('thead', {}, h('tr', {}, ['عنوان', 'وضعیت', 'نوبت', 'کلمهٔ اصلی', 'نویسنده', 'آخرین تغییر'].map((t, i) => h('th', { class: i > 2 ? 'hide-sm' : null }, t)))),
        h('tbody', {}, rows.map(p => h('tr', { class: 'click', tabindex: 0, onclick: () => go('post', p.id), onkeydown: e => { if (e.key === 'Enter') go('post', p.id); } },
          h('td', {}, h('b', {}, p.title || p.slug), h('div', { class: 'muted en' }, p.slug), p.kind === 'refresh' ? h('div', { class: 'muted' }, 'به‌روزرسانی') : null),
          h('td', {}, pill(p.status), p.error ? h('div', { class: 'muted' }, p.error.slice(0, 120)) : null),
          h('td', {}, p.slot ? when(p.slot) : '—'), h('td', { class: 'hide-sm' }, p.primary || '—'), h('td', { class: 'muted hide-sm' }, p.author.replace(/^user:.*/, 'تیم').replace(/^agent:/, 'ایجنت: ').replace(/^git$/, 'مخزن')), h('td', { class: 'muted hide-sm' }, day(p.updatedAt)))))) : h('p', { class: 'muted' }, 'مقاله‌ای در این وضعیت نیست.')));
  };
  render();
  const head = h('h1', { class: 'page' }, 'مقاله‌ها', h('span', { class: 'spacer' }),
    ME.can.create ? h('button', { class: 'btn primary', onclick: newPostDialog }, 'مقالهٔ تازه') : null,
    ME.can.editAny ? h('button', { class: 'btn', onclick: () => adoptDialog(r.live) }, 'به‌روزرسانی مقالهٔ منتشرشده') : null);
  return h('div', {}, head, wrap);
}

const TEMPLATE = `---
slug:
title:
seoTitle:
description:
excerpt:
cluster: توسعه
keywords:
date: ${new Date().toISOString().slice(0, 10)}
updated: ${new Date().toISOString().slice(0, 10)}
---

پاراگراف آغازین (۴۰ تا ۸۰ کلمه) با کلمهٔ اصلی در جملهٔ اول.

> **نکته:** کلاود ایران سرویسی مستقل و در مرحلهٔ پیش‌عرضه است و هیچ وابستگی‌ای به Anthropic ندارد. جزئیات فنی این مقاله طبق مستندات رسمی در آخرین بازبینی (تاریخ) است.

## بخش اول

## سؤالات متداول

### پرسش اول؟
پاسخ.
`;
function dialog(title, body, onOk, okLabel = 'تأیید') {
  const msg = h('div');
  const d = h('dialog', {}, h('h2', {}, title), msg, body, h('div', { class: 'row', style: null }, h('button', { class: 'btn primary', onclick: async () => { clear(msg); try { await onOk(msg); d.close(); d.remove(); } catch (e) { if (!e.silent) msg.append(errBox(e)); } } }, okLabel), h('button', { class: 'btn', onclick: () => { d.close(); d.remove(); } }, 'انصراف')));
  document.body.append(d); d.showModal();
  return d;
}
/* ---------- article fields (frontmatter) as a form ----------
   The Markdown stays the single source of truth: every field reads and rewrites its own frontmatter line. */
const CLUSTERS = ['مبانی', 'هزینه و توکن', 'مدل‌ها', 'مقایسه', 'توسعه', 'امنیت'];
function fmGet(md, key) { const head = md.replace(/\r\n/g, '\n').split('\n---')[0]; const m = head.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm')); return m ? m[1].trim() : ''; }
function fmSet(md, key, value) {
  const v = String(value).replace(/[\r\n]+/g, ' ').trim();
  const text = md.replace(/\r\n/g, '\n');
  const end = text.indexOf('\n---', 4);
  if (!text.startsWith('---') || end < 0) return text;
  let head = text.slice(0, end); const rest = text.slice(end);
  const re = new RegExp(`^${key}:.*$`, 'm');
  head = re.test(head) ? head.replace(re, () => `${key}: ${v}`) : `${head}\n${key}: ${v}`;
  return head + rest;
}
function metaForm(ta, { readonly = false } = {}) {
  const fields = [
    ['title', 'عنوان مقاله (H1)', { max: 90, ph: 'مثلاً: Claude Code چیست؟ نصب، دستورها و کاربرد در تیم' }],
    ['seoTitle', 'عنوان سئو (در نتایج گوگل)', { max: 58, ph: 'کوتاه، با کلمهٔ اصلی در ابتدا' }],
    ['description', 'توضیحات متا', { min: 120, max: 155, area: true, ph: 'یک یا دو جمله با کلمهٔ اصلی که بگوید خواننده چه به دست می‌آورد' }],
    ['excerpt', 'خلاصهٔ کارت مقاله', { max: 160, area: true, ph: 'یک جمله برای کارت مقاله در صفحهٔ بلاگ' }],
    ['slug', 'نامک (آدرس؛ انگلیسی با خط تیره)', { ltr: true, max: 80, ph: 'claude-code-guide' }],
    ['keywords', 'کلمه‌های کلیدی (اولی = کلمهٔ اصلی؛ با ویرگول جدا کنید)', { area: true, ph: 'کلمهٔ اصلی, کلمهٔ فرعی ۱, کلمهٔ فرعی ۲' }],
  ];
  const len = v => [...v].length;
  const serp = h('div', { class: 'serp', 'aria-label': 'پیش‌نمایش در گوگل' });
  const paintSerp = () => clear(serp).append(h('span', { class: 'serp-url en' }, `claudeiran.com › blog › ${fmGet(ta.value, 'slug') || '…'}`), h('b', {}, fmGet(ta.value, 'seoTitle') || fmGet(ta.value, 'title') || 'عنوان سئو'), h('p', {}, fmGet(ta.value, 'description') || 'توضیحات متا'));
  const rows = fields.map(([key, label, o]) => {
    const input = h(o.area ? 'textarea' : 'input', { rows: o.area ? 2 : null, dir: o.ltr ? 'ltr' : 'auto', placeholder: o.ph || null, readonly: readonly ? true : null });
    input.value = fmGet(ta.value, key);
    const count = h('small', { class: 'count-ok' });
    const paint = () => {
      if (!o.max) { const n = input.value.split(/[,،]/).map(x => x.trim()).filter(Boolean); count.textContent = n.length ? `کلمهٔ اصلی: ${n[0]} · ${fa(n.length)} کلمه` : ''; return; }
      const n = len(input.value.trim());
      const bad = n > o.max || (o.min && n < o.min) || !n;
      count.className = bad ? 'count-bad' : 'count-ok';
      count.textContent = `${fa(n)} نویسه${o.min ? ` (${fa(o.min)} تا ${fa(o.max)})` : ` (حداکثر ${fa(o.max)})`}`;
    };
    input.addEventListener('input', () => { ta.value = fmSet(ta.value, key, input.value); ta.dispatchEvent(new Event('input')); paint(); paintSerp(); });
    paint();
    return h('label', {}, h('span', { class: 'row' }, label, h('span', { class: 'spacer' }), count), input);
  });
  const cluster = h('select', { disabled: readonly ? true : null }, CLUSTERS.map(c => h('option', { value: c, selected: fmGet(ta.value, 'cluster') === c ? true : null }, c)));
  cluster.addEventListener('change', () => { ta.value = fmSet(ta.value, 'cluster', cluster.value); ta.dispatchEvent(new Event('input')); });
  paintSerp();
  return h('div', { class: 'meta-form' }, h('h2', {}, 'پیش‌نمایش در گوگل'), serp, h('div', { class: 'grid' }, ...rows.slice(0, 4), h('div', { class: 'grid g2' }, rows[4], h('label', {}, 'خوشهٔ موضوعی', cluster)), rows[5]));
}

function newPostDialog() {
  const ta = h('textarea', { hidden: true }); ta.value = TEMPLATE;
  dialog('مقالهٔ تازه', h('div', {}, h('p', { class: 'muted' }, 'مشخصات را پر کنید؛ متن مقاله را در صفحهٔ بعد، در ویرایشگر می‌نویسید.'), metaForm(ta), ta), async () => { const r = await api('/posts', { method: 'POST', body: { markdown: ta.value } }); go('post', r.id); }, 'ساخت پیش‌نویس');
}
function adoptDialog(live) {
  const sel = h('select', {}, live.sort((a, b) => String(b.date).localeCompare(String(a.date))).map(p => h('option', { value: p.slug }, `${p.title} (${p.slug})`)));
  dialog('به‌روزرسانی مقالهٔ منتشرشده', h('label', {}, 'کدام مقاله؟', sel), async () => { const r = await api('/posts/adopt', { method: 'POST', body: { slug: sel.value } }); go('post', r.id); }, 'باز کردن');
}

/* ---------- one post ---------- */
async function postView(id) {
  const d = await api(`/posts/${id}`);
  CURRENT_POST = d;
  const p = d.post;
  const root = h('div');
  const ta = h('textarea', { dir: 'auto', spellcheck: 'false', 'aria-label': 'متن مقاله', readonly: d.canEdit ? null : true }); ta.value = d.markdown;
  let baseRev = p.rev, dirty = false, lintTimer = null;
  const saveBtn = h('button', { class: 'btn primary', disabled: true, onclick: save }, 'ذخیره');
  const lintBox = h('div'), seoBox = h('div');
  const frame = h('iframe', { class: 'preview', title: 'پیش‌نمایش مقاله', sandbox: 'allow-same-origin' });
  ta.addEventListener('input', () => { dirty = true; saveBtn.disabled = false; clearTimeout(lintTimer); lintTimer = setTimeout(refresh, 900); });
  window.onbeforeunload = () => (dirty ? true : undefined);
  async function save() {
    saveBtn.disabled = true;
    try { const r = await api(`/posts/${id}`, { method: 'PUT', body: { markdown: ta.value, rev: baseRev } }); baseRev = r.rev; dirty = false; toast(r.status === 'review' && p.status !== 'review' ? 'ذخیره شد؛ مقاله برای تأیید دوباره برگشت.' : 'ذخیره شد.'); go('post', id); }
    catch (e) { saveBtn.disabled = false; if (!e.silent) alertBox(e); }
  }
  async function refresh() {
    try {
      const [l, pv] = await Promise.all([api(`/posts/${id}/lint`, { method: 'POST', body: { markdown: ta.value } }), api(`/posts/${id}/preview`, { method: 'POST', body: { markdown: ta.value } })]);
      paintLint(l); frame.src = pv.url;
    } catch (e) { if (!e.silent) clear(lintBox).append(errBox(e)); }
  }
  function paintLint(l) {
    clear(lintBox).append(l.fails.length ? h('div', {}, h('b', {}, `${fa(l.fails.length)} مورد مانع انتشار`), h('ul', { class: 'list fails' }, l.fails.map(f => h('li', {}, f)))) : h('div', { class: 'msg ok' }, 'همهٔ گیت‌های خودکار رد شدند.'),
      l.warns.length ? h('div', {}, h('b', {}, 'هشدارها'), h('ul', { class: 'list warns' }, l.warns.map(f => h('li', {}, f)))) : null);
    const s = l.seo || {};
    const m = (label, val, ok, warn) => h('div', { class: 'metric' }, h('span', {}, label), h('span', { class: ok ? 'ok' : warn ? 'warn' : 'bad' }, val));
    clear(seoBox).append(
      m('طول عنوان سئو (حداکثر ۵۸)', fa(s.seoTitleLen || 0), s.seoTitleLen > 0 && s.seoTitleLen <= 58),
      m('طول توضیحات (۱۲۰ تا ۱۵۵)', fa(s.descLen || 0), s.descLen >= 120 && s.descLen <= 155),
      m('طول خلاصهٔ کارت (حداکثر ۱۶۰)', fa(s.excerptLen || 0), s.excerptLen > 0 && s.excerptLen <= 160),
      m('تعداد کلمه', fa(s.words || 0), s.words >= 1600, s.words >= 1200),
      m('تعداد H2', fa(s.h2 || 0), s.h2 >= 6 && s.h2 <= 10),
      m('لینک داخلی متمایز', fa(s.internalLinks || 0), s.internalLinks >= 3),
      m('کلمهٔ اصلی', s.primary || '—', !!s.primary),
      ...Object.entries({ title: 'در عنوان', description: 'در توضیحات', first100: 'در ۱۰۰ کلمهٔ اول', h2: 'در یک H2' }).map(([k, label]) => m(`کلمهٔ اصلی ${label}`, s.primaryIn?.[k] ? 'دارد' : 'ندارد', s.primaryIn?.[k], k === 'description' || k === 'h2')));
  }
  paintLint(d.lint);

  // actions
  const actions = h('div', { class: 'row' });
  for (const a of d.actions) {
    if (a === 'schedule') {
      const sel = h('select', { 'aria-label': 'نوبت انتشار' }, d.slots.map(s => h('option', { value: s }, when(s))));
      actions.append(sel, h('button', { class: 'btn accent', onclick: () => act('schedule', { slot: sel.value }) }, ACTION_FA[a]));
    } else if (a === 'reject') {
      actions.append(h('button', { class: 'btn danger', onclick: () => { const t = h('textarea', { rows: 4 }); dialog('دلیل برگرداندن', h('label', {}, 'به نویسنده بگویید چه چیزی باید درست شود', t), async () => { await act('reject', { note: t.value }, true); }); } }, ACTION_FA[a]));
    } else actions.append(h('button', { class: `btn ${a === 'approve' || a === 'publishNow' ? 'accent' : a === 'archive' ? 'danger' : ''}`, onclick: () => { if (a === 'publishNow' && !confirm('این مقاله همین حالا منتشر شود؟')) return; a === 'approve' ? approve() : act(a); } }, ACTION_FA[a]));
  }
  async function act(action, extra = {}, rethrow = false) {
    if (dirty) { alertBox(new Error('اول تغییرها را ذخیره کنید.')); return; }
    try { await api(`/posts/${id}/action`, { method: 'POST', body: { action, ...extra } }); toast(`${ACTION_FA[action]}: انجام شد`); go('post', id); }
    catch (e) { if (rethrow) throw e; if (!e.silent) alertBox(e); }
  }
  // a one-person team: the owner may sign a text they wrote, after saying so explicitly
  async function approve() {
    try { await act('approve', { rev: p.rev }, true); }
    catch (e) {
      if (e.status === 409 && e.data?.self) {
        if (!confirm('این متن را خودتان نوشته یا ویرایش کرده‌اید و بازبین دیگری در تیم نیست. با ادامه، بازبینی را خودتان انجام‌شده اعلام می‌کنید و این تأیید با برچسب «خودتأیید» ثبت می‌شود.')) return;
        return act('approve', { rev: p.rev, self: true });
      }
      if (!e.silent) alertBox(e);
    }
  }
  function alertBox(e) { const box = root.querySelector('.alerts'); clear(box).append(errBox(e)); box.scrollIntoView({ block: 'nearest' }); }

  // checklist + verification
  const checklist = h('div', {}, ME.checklist.map(c => {
    const done = p.checklist?.[c.id];
    const cb = h('input', { type: 'checkbox', checked: done ? true : null, disabled: ME.can.approve ? null : true, onchange: async () => { try { await api(`/posts/${id}/checklist`, { method: 'POST', body: { item: c.id, value: cb.checked } }); } catch (e) { cb.checked = !cb.checked; if (!e.silent) alertBox(e); } } });
    return h('label', { class: 'check' }, cb, h('span', {}, c.fa));
  }));
  const verified = h('div', { class: 'row' }, h('span', {}, 'آخرین بازبینی منابع: ', h('b', {}, p.verifiedAt ? day(p.verifiedAt) : 'ثبت نشده')),
    ME.can.approve ? h('button', { class: 'btn', onclick: async () => { if (!confirm('منابع رسمی همین امروز دوباره خوانده و ادعاها تطبیق داده شد؟')) return; try { await api(`/posts/${id}/verified`, { method: 'POST' }); go('post', id); } catch (e) { if (!e.silent) alertBox(e); } } }, 'امروز بازبینی کردم') : null);

  // assets
  const assets = h('div', { class: 'assets' }, Object.entries({ 'cover.webp': 'کاور ۱۶۰۰×۹۰۰ (WebP)', 'cover-800.webp': 'کاور کارت ۸۰۰×۴۵۰ (WebP)', 'og.jpg': 'تصویر اشتراک‌گذاری ۱۲۰۰×۶۳۰ (JPG)' }).map(([name, label]) => {
    const input = h('input', { type: 'file', accept: name.endsWith('.jpg') ? 'image/jpeg' : 'image/webp', disabled: d.canEdit ? null : true, onchange: async () => {
      const f = input.files[0]; if (!f) return;
      try { await api(`/posts/${id}/assets/${name}`, { method: 'PUT', body: await f.arrayBuffer(), raw: true }); toast('تصویر بارگذاری شد.'); go('post', id); } catch (e) { if (!e.silent) alertBox(e); }
    } });
    return h('figure', {}, d.assets[name] ? h('img', { src: `/api/cms/posts/${id}/assets/${name}?r=${p.rev}`, alt: label }) : h('div', { class: 'muted' }, 'بارگذاری نشده'), h('figcaption', {}, label), input);
  }));

  // comments
  const cText = h('textarea', { rows: 3, placeholder: 'نظر یا درخواست اصلاح…' });
  const comments = h('div', {}, p.comments.slice().reverse().map(c => h('div', { class: 'comment' }, h('b', {}, c.name || c.by), ' · ', h('span', { class: 'muted' }, `${day(c.at)} · نسخهٔ ${fa(c.rev)}`), h('div', {}, c.text))),
    h('label', {}, 'نظر تازه', cText), h('button', { class: 'btn', onclick: async () => { try { await api(`/posts/${id}/comments`, { method: 'POST', body: { text: cText.value } }); go('post', id); } catch (e) { if (!e.silent) alertBox(e); } } }, 'ثبت نظر'));

  // history + diff
  const diffBox = h('div');
  const revSel = h('select', {}, Array.from({ length: p.rev }, (_, i) => p.rev - i).map(n => h('option', { value: n }, `نسخهٔ ${fa(n)}${n === p.liveRev ? ' (روی سایت)' : ''}`)));
  const history = h('div', {},
    h('div', { class: 'row' }, h('span', {}, 'مقایسهٔ متن فعلی با'), revSel, h('button', { class: 'btn', onclick: async () => { const r = await api(`/posts/${id}/rev/${revSel.value}`); clear(diffBox).append(diffView(r.markdown, ta.value)); } }, 'نمایش تفاوت')),
    diffBox,
    h('ul', { class: 'list' }, p.history.slice().reverse().slice(0, 30).map(x => h('li', { class: 'muted' }, `${day(x.at)} · ${ACTION_FA[x.action] || ({ edit: 'ویرایش', published: 'منتشر شد', failed: 'ناموفق', comment: 'نظر' })[x.action] || x.action} · ${String(x.by).replace(/^user:.*/, 'تیم').replace(/^agent:/, 'ایجنت ')}${x.note ? ` · ${x.note}` : ''}`))));

  const tabs = { meta: ['مشخصات و سئو', metaForm(ta, { readonly: !d.canEdit })], preview: ['پیش‌نمایش', h('div', {}, frame)], seo: ['سئو و گیت‌ها', h('div', {}, lintBox, h('h2', {}, 'شاخص‌ها'), seoBox)], review: ['بازبینی', h('div', {}, verified,
    p.approvals?.length ? h('div', {}, h('h2', {}, 'تأییدها'), h('ul', { class: 'list' }, p.approvals.map(a => h('li', {}, `${day(a.at)} · ${a.auto ? 'خودکار (موتور محتوا)' : 'تیم'} · نسخهٔ ${fa(a.rev)}${a.rev !== p.rev ? ' (نسخهٔ قدیمی‌تر)' : ''}`, a.factCheck ? h('div', { class: 'muted' }, `راستی‌آزمایی مستقل: ${a.factCheck.by} · ${day(a.factCheck.at)} — ${a.factCheck.summary.slice(0, 400)}`) : null)))) : null, h('h2', {}, 'چک‌لیست استاندارد محتوا'), checklist, p.evidence ? h('div', {}, h('h2', {}, 'شواهد انتخاب موضوع'), h('p', { class: 'muted', style: null }, p.evidence)) : null)], images: ['تصاویر', assets], comments: [`نظرها (${fa(p.comments.length)})`, comments], history: ['تاریخچه', history] };
  const paneBody = h('div', { class: 'card' });
  const tabBar = h('div', { class: 'tabs', role: 'tablist' });
  const show = k => { [...tabBar.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k ? 'true' : 'false')); if (k === 'meta') tabs.meta[1] = metaForm(ta, { readonly: !d.canEdit }); /* re-read the text each time */ clear(paneBody).append(tabs[k][1]); };
  for (const [k, [label]] of Object.entries(tabs)) { const b = h('button', { 'data-k': k, onclick: () => show(k) }, label); tabBar.append(b); }

  root.append(...[
    h('h1', { class: 'page' }, h('button', { class: 'btn', onclick: () => { if (!dirty || confirm('تغییرهای ذخیره‌نشده از دست می‌رود. ادامه؟')) { window.onbeforeunload = null; go('posts'); } } }, 'بازگشت'), p.title || p.slug, pill(p.status), p.kind === 'refresh' ? h('span', { class: 'pill' }, 'به‌روزرسانی') : null),
    h('div', { class: 'alerts' }),
    p.error ? h('div', { class: 'msg err' }, 'دلیل ناموفق بودن: ', p.error) : null,
    p.slot ? h('div', { class: 'msg info' }, 'نوبت انتشار: ', when(p.slot)) : null,
    h('div', { class: 'card row' }, actions, h('span', { class: 'spacer' }), d.canEdit ? saveBtn : h('span', { class: 'muted' }, 'فقط خواندنی')),
    h('div', { class: 'editor' }, h('div', { class: 'card' }, ta), h('div', { class: 'panes' }, tabBar, paneBody))].filter(Boolean));
  show(d.lint.fails.length ? 'seo' : 'preview');
  refresh();
  return root;
}

// Line diff (LCS) between two Markdown texts, shown as added/removed lines.
function diffView(a, b) {
  const A = a.replace(/\r\n/g, '\n').split('\n').slice(0, 1500), B = b.replace(/\r\n/g, '\n').split('\n').slice(0, 1500);
  const n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = h('pre', { class: 'diff' }); let i = 0, j = 0, same = 0;
  const line = (cls, t) => out.append(h('span', { class: cls }, (cls === 'add' ? '+ ' : cls === 'del' ? '- ' : '  ') + t + '\n'));
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { same++; if (same <= 2) line('', A[i]); i++; j++; continue; }
    same = 0;
    if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) line('add', B[j++]); else line('del', A[i++]);
  }
  if (!out.querySelector('.add,.del')) return h('p', { class: 'muted' }, 'تفاوتی نیست.');
  return out;
}

/* ---------- calendar ---------- */
async function calendar() {
  const c = await api('/calendar');
  const at = s => c.scheduled.filter(p => +new Date(p.slot) === +new Date(s));
  const slotTable = (slots, label) => h('div', { class: 'card tw' }, h('h2', {}, label), h('table', { class: 'cal' }, h('tbody', {}, slots.map(s => h('tr', {}, h('td', {}, when(s)), h('td', {}, at(s).length ? at(s).map(p => h('div', {}, h('a', { href: '#', onclick: e => { e.preventDefault(); go('post', p.id); } }, p.title), ' ', pill(p.status))) : h('span', { class: 'muted' }, 'خالی')))))));
  const forced = c.scheduled.filter(p => !c.slots.new.concat(c.slots.refresh).some(s => +new Date(s) === +new Date(p.slot)));
  return h('div', {},
    h('h1', { class: 'page' }, 'تقویم انتشار', h('span', { class: `pill ${c.settings.autopilot ? 'published' : 'draft'}` }, c.settings.autopilot ? 'انتشار خودکار روشن' : 'انتشار خودکار خاموش'), h('span', { class: 'spacer' }),
      ME.can.settings ? h('button', { class: 'btn', onclick: () => toggleAutopilot(c.settings.autopilot, 'calendar') }, c.settings.autopilot ? 'خاموش کردن خودکار' : 'روشن کردن خودکار') : null,
      ME.can.pause ? h('button', { class: `btn ${c.settings.paused ? 'accent' : 'danger'}`, onclick: async () => { if (!confirm(c.settings.paused ? 'صف دوباره راه بیفتد؟' : 'صف متوقف شود؟ تا وقتی متوقف است هیچ مقاله‌ای منتشر نمی‌شود.')) return; await api('/settings', { method: 'POST', body: { paused: !c.settings.paused } }); go('calendar'); } }, c.settings.paused ? 'ادامهٔ صف' : 'توقف صف') : null),
    h('p', { class: 'muted' }, 'مقالهٔ تازه: شنبه و چهارشنبه ساعت ۱۱:۳۰ به وقت تهران. به‌روزرسانی: دوشنبه ساعت ۱۱:۳۰. حداکثر یک مقالهٔ تازه در ۲۴ ساعت و دو مقاله در هفت روز.'),
    c.settings.paused ? h('div', { class: 'msg err' }, 'صف متوقف است؛ انتشارگر هیچ مقاله‌ای را منتشر نمی‌کند.') : null,
    forced.length ? slotTable(forced.map(p => p.slot), 'انتشار فوری') : null,
    slotTable(c.slots.new, 'نوبت‌های مقالهٔ تازه'), slotTable(c.slots.refresh, 'نوبت‌های به‌روزرسانی'));
}

/* ---------- owner pages ---------- */
async function users() {
  const r = await api('/users');
  const email = h('input', { type: 'email', dir: 'ltr', required: true }), name = h('input', {}), role = h('select', {}, ['writer', 'reviewer', 'editor'].map(x => h('option', { value: x }, ROLE_FA[x])));
  const out = h('div');
  const showInvite = (link) => clear(out).append(h('div', { class: 'msg ok' }, 'این لینک را فقط برای خود آن فرد بفرستید (۷۲ ساعت اعتبار دارد و یک بار کار می‌کند):', h('div', { class: 'secret' }, location.origin + link)));
  return h('div', {}, h('h1', { class: 'page' }, 'کاربران'),
    h('div', { class: 'card tw' }, h('table', {}, h('thead', {}, h('tr', {}, ['نام', 'ایمیل', 'نقش', 'وضعیت', 'آخرین ورود', ''].map(t => h('th', {}, t)))), h('tbody', {}, r.users.map(u => h('tr', {},
      h('td', {}, u.name || '—'), h('td', { class: 'en' }, u.email), h('td', {}, u.role === 'owner' ? ROLE_FA.owner : h('select', { onchange: async e => { await api(`/users/${u.id}`, { method: 'PATCH', body: { role: e.target.value } }); toast('نقش عوض شد.'); } }, ['writer', 'reviewer', 'editor'].map(x => h('option', { value: x, selected: x === u.role ? true : null }, ROLE_FA[x])))),
      h('td', {}, u.disabled ? 'غیرفعال' : u.invitePending ? 'منتظر پذیرش دعوت' : 'فعال'), h('td', { class: 'muted' }, day(u.lastLoginAt)),
      h('td', { class: 'row' }, u.role !== 'owner' ? h('button', { class: 'btn', onclick: async () => { await api(`/users/${u.id}`, { method: 'PATCH', body: { disabled: !u.disabled } }); go('users'); } }, u.disabled ? 'فعال کردن' : 'غیرفعال کردن') : null,
        u.role === 'owner' ? null : h('button', { class: 'btn', onclick: async () => { if (!confirm('رمز و ورود دومرحله‌ای این حساب پاک می‌شود و یک لینک دعوت تازه ساخته می‌شود. ادامه؟')) return; const x = await api(`/users/${u.id}/reset`, { method: 'POST' }); showInvite(x.invite); } }, 'بازنشانی'))))))),
    h('div', { class: 'card' }, h('h2', {}, 'دعوت عضو تازه'), out,
      h('div', { class: 'grid g3' }, h('label', {}, 'ایمیل', email), h('label', {}, 'نام', name), h('label', {}, 'نقش', role)),
      h('p', { class: 'muted' }, 'نویسنده: نوشتن و ویرایش پیش‌نویس خودش. بازبین: نظر و تأیید (نه مقالهٔ خودش). سردبیر: همهٔ این‌ها به‌علاوهٔ زمان‌بندی و توقف صف. فقط مالک فهرست انتظار، کاربران و توکن‌ها را می‌بیند.'),
      h('button', { class: 'btn primary', onclick: async () => { try { const x = await api('/users', { method: 'POST', body: { email: email.value, name: name.value, role: role.value } }); showInvite(x.invite); } catch (e) { if (!e.silent) clear(out).append(errBox(e)); } } }, 'ساخت لینک دعوت')));
}
async function tokens() {
  const r = await api('/tokens');
  const code = h('input', { dir: 'ltr', inputmode: 'numeric', maxlength: 6, autocomplete: 'one-time-code' });
  const pw = h('input', { type: 'password', dir: 'ltr', autocomplete: 'current-password' });
  const name = h('input', { value: 'content-engine' }), scope = h('select', {}, h('option', { value: 'ingest' }, 'ارسال پیش‌نویس (ingest)'), h('option', { value: 'autopilot' }, 'انتشار خودکار (autopilot: ارسال، تأیید خودکار، صف بازبینی)'), h('option', { value: 'export' }, 'خواندن مقاله‌های منتشرشده (export)')), days = h('input', { type: 'number', min: 1, max: 365, value: 120 });
  const out = h('div');
  return h('div', {}, h('h1', { class: 'page' }, 'توکن‌های ایجنت'),
    h('p', { class: 'muted' }, 'ایجنت تولید محتوا با توکن ingest فقط می‌تواند پیش‌نویس بفرستد؛ تأیید و انتشار همیشه کار تیم است.'),
    h('div', { class: 'card tw' }, h('table', {}, h('thead', {}, h('tr', {}, ['نام', 'دامنه', 'ساخته‌شده', 'انقضا', 'آخرین استفاده', ''].map(t => h('th', {}, t)))), h('tbody', {}, r.tokens.map(t => h('tr', {}, h('td', {}, t.name), h('td', {}, t.scope), h('td', {}, day(t.created)), h('td', {}, day(t.expires)), h('td', {}, day(t.lastUsed)), h('td', {}, t.revoked ? 'باطل‌شده' : h('button', { class: 'btn danger', onclick: async () => { if (!confirm('این توکن باطل شود؟')) return; await api(`/tokens/${t.id}`, { method: 'DELETE' }); go('tokens'); } }, 'ابطال'))))))),
    h('div', { class: 'card' }, h('h2', {}, 'توکن تازه'), out, h('div', { class: 'grid g3' }, h('label', {}, 'نام', name), h('label', {}, 'دامنه', scope), h('label', {}, 'اعتبار (روز)', days), ME.totp ? h('label', {}, 'کد دومرحله‌ای', code) : h('label', {}, 'رمز عبور شما (برای تأیید)', pw)),
      h('button', { class: 'btn primary', onclick: async () => { try { const x = await api('/tokens', { method: 'POST', body: { name: name.value, scope: scope.value, days: Number(days.value), code: code.value, password: pw.value } }); clear(out).append(h('div', { class: 'msg ok' }, 'توکن فقط همین یک بار نشان داده می‌شود:', h('div', { class: 'secret' }, x.token))); } catch (e) { if (!e.silent) clear(out).append(errBox(e)); } } }, 'ساخت توکن')));
}
async function waitlist() {
  const r = await api('/waitlist');
  return h('div', {}, h('h1', { class: 'page' }, 'فهرست انتظار', h('span', { class: 'muted' }, `${fa(r.entries.length)} نفر`)),
    h('div', { class: 'card tw' }, h('table', {}, h('thead', {}, h('tr', {}, ['نام', 'ایمیل', 'موبایل', 'نقش', 'کاربرد', 'تاریخ', 'منبع'].map(t => h('th', {}, t)))), h('tbody', {}, r.entries.slice().reverse().map(x => h('tr', {}, h('td', {}, x.name), h('td', { class: 'en' }, x.email), h('td', { class: 'en' }, x.mobile || '—'), h('td', {}, x.role || '—'), h('td', {}, x.usecase || '—'), h('td', {}, day(x.createdAt)), h('td', {}, x.source || '—')))))));
}
async function audit() {
  const r = await api('/audit');
  return h('div', {}, h('h1', { class: 'page' }, 'گزارش فعالیت'),
    h('div', { class: 'card tw' }, h('table', {}, h('thead', {}, h('tr', {}, ['زمان', 'چه کسی', 'کار', 'جزئیات'].map(t => h('th', {}, t)))), h('tbody', {}, r.entries.map(e => { const { at, actor, action, ...rest } = e; return h('tr', {}, h('td', {}, when(at)), h('td', { class: 'en' }, actor), h('td', { class: 'en' }, action), h('td', { class: 'en muted' }, JSON.stringify(rest).slice(0, 200))); })))));
}
async function account() {
  const cur = h('input', { type: 'password', dir: 'ltr', autocomplete: 'current-password' }), p1 = h('input', { type: 'password', dir: 'ltr', autocomplete: 'new-password' }), code = h('input', { dir: 'ltr', inputmode: 'numeric', maxlength: 6 });
  const out = h('div');
  return h('div', {}, h('h1', { class: 'page' }, 'حساب من'),
    h('div', { class: 'card' }, h('p', {}, ME.user.email, ' · ', ROLE_FA[ME.user.role]), h('h2', {}, 'تغییر رمز'), out,
      h('div', { class: 'grid g3' }, h('label', {}, 'رمز فعلی', cur), h('label', {}, 'رمز تازه (دست‌کم ۱۲ نویسه)', p1), ME.totp ? h('label', {}, 'کد دومرحله‌ای', code) : null),
      h('button', { class: 'btn primary', onclick: async () => { try { await api('/password', { method: 'POST', body: { current: cur.value, password: p1.value, code: code.value } }); clear(out).append(h('div', { class: 'msg ok' }, 'رمز عوض شد و نشست‌های دیگر بسته شدند.')); } catch (e) { if (!e.silent) clear(out).append(errBox(e)); } } }, 'تغییر رمز')));
}

/* ---------- start ---------- */
if (location.pathname === '/setup' && location.hash.length > 10) renderSetup(location.hash.slice(1));
else boot();
