// Quality gates for a CMS post: the same checks as tools/blog/check.mjs, plus what only the queue knows
// (keyword collisions with queued posts, links to posts that will not be live yet, covers, stale model IDs).
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { parseSource, checkPost, norm, words } from '../tools/blog/checks-core.mjs';
import { parseText, splitFaq, renderBody, marked } from '../tools/lib/blog-core.mjs';
import { assertSafeHtml } from '../tools/lib/markdown.mjs';

// Published posts of the running release (git content + posts the CMS published before).
export function livePosts(root) {
  const dir = path.join(root, 'content', 'blog');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(f => f.endsWith('.md') && !f.startsWith('_')).map(f => {
    const src = parseSource(readFileSync(path.join(dir, f), 'utf8'));
    return { slug: f.replace(/\.md$/, ''), ...src };
  });
}

// Retired model IDs: the release's cms/models.json plus the fresher copy the cloud re-verification task
// delivers through the mailbox (<CMS_DATA>/models.json). Retirement only ever grows, so both lists are merged.
const MODEL_ID = /^claude-[a-z0-9.-]{2,60}$/;
export function validModels(j) {
  if (!j || typeof j !== 'object') return null;
  const retired = Array.isArray(j.retired) ? j.retired.filter(x => typeof x === 'string' && MODEL_ID.test(x)) : [];
  const retiring = Array.isArray(j.retiring) ? j.retiring.filter(x => x && MODEL_ID.test(String(x.id)) && /^\d{4}-\d{2}-\d{2}$/.test(String(x.on)) && Number.isFinite(+new Date(x.on))).map(x => ({ id: String(x.id), on: String(x.on) })) : [];
  return { retired: retired.slice(0, 300), retiring: retiring.slice(0, 300) };
}
export function modelRules(root, dataDir = process.env.CMS_DATA) {
  const read = f => { try { return validModels(JSON.parse(readFileSync(f, 'utf8'))); } catch { return null; } };
  const lists = [read(path.join(root, 'cms', 'models.json')), dataDir ? read(path.join(dataDir, 'models.json')) : null].filter(Boolean);
  const retired = [...new Set(lists.flatMap(l => l.retired))];
  const seen = new Map();
  for (const r of lists.flatMap(l => l.retiring)) if (!seen.has(r.id) || r.on < seen.get(r.id).on) seen.set(r.id, r);
  return { retired, retiring: [...seen.values()] };
}

const len = s => [...String(s ?? '')].length;

/* Returns { fails: [], warns: [], seo: {...}, parsed } for one Markdown source.
   ctx: { root, slug (expected), queue: [{ id, slug, primary, slot }], live: livePosts(), selfId, slot, hasAsset(name), coverStale } */
// The shared checker speaks English (CLI); the panel shows the same messages in Persian.
const faDigits = v => String(v).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const FA = [
  [/^frontmatter "(\w+)" missing$/, m => `فیلد «${m[1]}» در مشخصات مقاله خالی است`],
  [/^slug "(.+)" ≠ file name$/, m => `نامک «${m[1]}» با نام فایل یکی نیست`],
  [/^seoTitle (\d+) chars \(max 58\)$/, m => `عنوان سئو ${faDigits(m[1])} نویسه است (حداکثر ۵۸)`],
  [/^description (\d+) chars \(120–155\)$/, m => `توضیحات متا ${faDigits(m[1])} نویسه است (۱۲۰ تا ۱۵۵)`],
  [/^excerpt (\d+) chars \(max 160\)$/, m => `خلاصهٔ کارت ${faDigits(m[1])} نویسه است (حداکثر ۱۶۰)`],
  [/^cluster "(.*)" not one of/, m => `خوشهٔ «${m[1]}» معتبر نیست`],
  [/^only (\d+) keywords/, m => `فقط ${faDigits(m[1])} کلمهٔ کلیدی؛ کلمهٔ اصلی و دست‌کم دو کلمهٔ فرعی لازم است`],
  [/^primary keyword "(.*)" not in title\/seoTitle$/, m => `کلمهٔ اصلی «${m[1]}» در عنوان یا عنوان سئو نیست`],
  [/^primary keyword not in description$/, () => 'کلمهٔ اصلی در توضیحات متا نیست'],
  [/^primary keyword not in the first 100 words$/, () => 'کلمهٔ اصلی در ۱۰۰ کلمهٔ اول متن نیست'],
  [/^primary keyword not in any H2$/, () => 'کلمهٔ اصلی در هیچ تیتر H2 نیست'],
  [/^primary keyword already targeted by (\S+) \(cannibalization\)$/, m => `این کلمهٔ اصلی را مقالهٔ ${m[1]} هدف گرفته است (هم‌پوشانی کلمه)`],
  [/^article must open with a prose hook paragraph$/, () => 'مقاله باید با یک پاراگراف آغازین (قلاب) شروع شود، نه تیتر یا فهرست'],
  [/^hook paragraph is (\d+) words/, m => `پاراگراف آغازین ${faDigits(m[1])} کلمه است (هدف: ۴۰ تا ۸۰)`],
  [/^hook opens with a banned generic opener$/, () => 'پاراگراف آغازین با یک جملهٔ کلیشه‌ای ممنوع شروع می‌شود'],
  [/^hook has no question or concrete scenario$/, () => 'پاراگراف آغازین پرسش یا موقعیت ملموس ندارد'],
  [/^(\d+) content H2s \(5–9\)$/, m => `${faDigits(m[1])} تیتر H2 محتوایی دارد (۵ تا ۹)`],
  [/^body contains an H1$/, () => 'متن تیتر H1 دارد؛ عنوان خودش H1 است'],
  [/^no FAQ section$/, () => 'بخش «سؤالات متداول» ندارد'],
  [/^(\d+) FAQ questions \(3–5\)$/, m => `${faDigits(m[1])} پرسش متداول دارد (۳ تا ۵)`],
  [/^(\d+) words \(min 1200\)$/, m => `${faDigits(m[1])} کلمه (حداقل ۱۲۰۰)`],
  [/^(\d+) words \(existing posts/, m => `${faDigits(m[1])} کلمه؛ مقاله‌های فعلی ۱۸۰۰ تا ۳۵۰۰ کلمه‌اند`],
  [/^(\d+) distinct internal links \(min 3\)$/, m => `${faDigits(m[1])} لینک داخلی متمایز (حداقل ۳)`],
  [/^no link to another article$/, () => 'به هیچ مقالهٔ دیگری لینک نداده است'],
  [/^no conversion link in the body/, () => 'لینک محصول در متن نیست (/#early-access یا /services/)'],
  [/^(\d+) product links \(max 2/, m => `${faDigits(m[1])} لینک محصول (حداکثر ۲)`],
  [/^link to missing article (\S+)$/, m => `لینک به مقاله‌ای که وجود ندارد: ${m[1]}`],
  [/^no link to an official source/, () => 'به هیچ منبع رسمی (مستندات Anthropic) لینک نداده است'],
  [/^non-official external link: (.*)$/, m => `لینک بیرونی غیررسمی: ${m[1]}`],
  [/^no other article links here yet/, () => 'هنوز مقالهٔ دیگری به این مقاله لینک نمی‌دهد (هنگام انتشار ۱ تا ۲ لینک اضافه شود)'],
  [/^excluded intent\/term: "(.*)"$/, m => `موضوع یا عبارت ممنوع طبق استراتژی: «${m[1]}»`],
  [/^price-like figure "(.*)"/, m => `عدد شبیه قیمت: «${m[1]}» (در مقاله‌ها قیمت نمی‌آید)`],
  [/^no "آخرین بازبینی" date note$/, () => 'یادداشت «آخرین بازبینی» با تاریخ ندارد'],
  [/^no independence note/, () => 'یادداشت استقلال (عدم وابستگی به Anthropic) ندارد'],
  [/^forbidden claim/, () => 'ادعای ممنوع دربارهٔ کلاود ایران (مثلاً نمایندگی رسمی یا فعال بودن سرویس)'],
  [/^brand named (\d+)×/, m => `نام کلاود ایران ${faDigits(m[1])} بار آمده (حداکثر ۲ بار بیرون از یادداشت)`],
  [/^no motif for/, () => 'طرح اختصاصی کاور تعریف نشده است'],
  [/^missing public\//, () => 'فایل تصویر کاور ساخته نشده است'],
];
function fa(msg) { for (const [re, f] of FA) { const m = String(msg).match(re); if (m) return f(m); } return msg; }
export function lintPost(md, ctx) {
  const fails = [], warns = [];
  let parsed;
  try { parsed = parseText(md, 'post'); } catch (e) { return { fails: [String(e.message)], warns, seo: {}, parsed: null }; }
  const src = parseSource(md);
  const slug = parsed.slug;
  if (ctx.slug && slug !== ctx.slug) fails.push(`نامک (slug) نباید عوض شود: «${ctx.slug}»`);

  // build-safety: the same renderer the site uses must accept it
  try {
    const { body, faq } = splitFaq(parsed.body); renderBody(body);
    // the site builds the FAQ block and schema only from a heading it recognises
    if (!faq.length) fails.push('سایت بخش سؤالات متداول را تشخیص نمی‌دهد؛ تیتر باید دقیقاً «## سؤالات متداول» باشد و پرسش‌ها با ###');
    for (const f of faq) assertSafeHtml(marked.parseInline(f.a), 'FAQ'); // the build checks FAQ answers the same way
  }
  catch (e) { fails.push(String(e.message)); }

  const others = [...ctx.live.filter(p => p.slug !== slug), ...ctx.queue.filter(q => q.id !== ctx.selfId && q.slug !== slug).map(q => ({ slug: q.slug, fm: { keywords: q.primary || '' }, body: '' }))];
  if (!ctx.queue.every(q => q.id === ctx.selfId || q.slug !== slug)) fails.push(`مقالهٔ دیگری در صف همین نامک «${slug}» را دارد`);
  if (!ctx.allowExistingSlug && ctx.live.some(p => p.slug === slug)) fails.push(`مقاله‌ای با نامک «${slug}» همین حالا روی سایت است`);
  for (const [lvl, msg] of checkPost({ slug, fm: src.fm, body: src.body }, others, { covers: null, hasAsset: null })) {
    if (lvl === 'FAIL') fails.push(fa(msg)); else if (lvl === 'WARN') warns.push(fa(msg));
  }

  // internal links: only to posts that will already be live when this one is published
  const liveSlugs = new Set(ctx.live.map(p => p.slug));
  const slot = ctx.slot ? +new Date(ctx.slot) : Infinity;
  for (const m of src.body.matchAll(/\]\(\/blog\/([a-z0-9-]+)\/?[^)]*\)/g)) {
    const t = m[1];
    if (liveSlugs.has(t) || t === slug) continue;
    const q = ctx.queue.find(x => x.slug === t);
    if (!q) fails.push(`لینک به مقاله‌ای که وجود ندارد: /blog/${t}/`);
    else if (!q.slot || +new Date(q.slot) >= slot) fails.push(`لینک به /blog/${t}/ که پیش از این مقاله منتشر نمی‌شود`);
  }

  // retired model IDs (cms/models.json, kept up to date by the content engine)
  const rules = modelRules(ctx.root);
  for (const id of rules.retired || []) if (src.body.includes(id)) fails.push(`شناسهٔ مدل بازنشسته در متن: ${id}`);
  const goesLive = ctx.slot ? +new Date(ctx.slot) : Date.now();
  for (const r of rules.retiring || []) if (src.body.includes(r.id) && goesLive >= +new Date(`${r.on}T00:00:00Z`)) fails.push(`شناسهٔ مدلی که تا روز انتشار بازنشسته می‌شود (${r.on}): ${r.id}`);

  // images
  if (ctx.hasAsset) for (const n of ['cover.webp', 'cover-800.webp', 'og.jpg']) if (!ctx.hasAsset(n)) fails.push(`تصویر ${n} بارگذاری نشده است`);
  if (ctx.coverStale) fails.push('عنوان یا دسته عوض شده و کاور و تصویر اشتراک‌گذاری کهنه‌اند؛ تصویر تازه بارگذاری کنید');

  const primary = parsed.keywords[0] || '';
  const P = norm(primary);
  const h2 = [...src.body.replace(/```[\s\S]*?```/g, '').matchAll(/^##\s+(.+)$/gm)].map(m => m[1]);
  const seo = {
    slug, title: parsed.title, primary,
    seoTitle: parsed.seoTitle || parsed.title, seoTitleLen: len(parsed.seoTitle || parsed.title), descLen: len(parsed.description), excerptLen: len(parsed.excerpt),
    words: words(src.body).length, h2: h2.length,
    internalLinks: new Set([...src.body.matchAll(/\]\((\/[^)\s]*)\)/g)].map(m => m[1])).size,
    externalLinks: [...src.body.matchAll(/\]\((https?:[^)\s]+)\)/g)].length,
    primaryIn: {
      title: !!P && norm(parsed.title + ' ' + (parsed.seoTitle || '')).includes(P),
      description: !!P && norm(parsed.description).includes(P),
      first100: !!P && norm(words(src.body).slice(0, 100).join(' ')).includes(P),
      h2: !!P && h2.some(h => norm(h).includes(P)),
    },
    cluster: parsed.cluster, date: parsed.date,
  };
  return { fails, warns, seo, parsed };
}
