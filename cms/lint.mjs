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

export function modelRules(root) {
  try { return JSON.parse(readFileSync(path.join(root, 'cms', 'models.json'), 'utf8')); } catch { return { retired: [] }; }
}

const len = s => [...String(s ?? '')].length;

/* Returns { fails: [], warns: [], seo: {...}, parsed } for one Markdown source.
   ctx: { root, slug (expected), queue: [{ id, slug, primary, slot }], live: livePosts(), selfId, slot, hasAsset(name), coverStale } */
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
    if (!faq.length) fails.push('بخش سؤالات متداول ندارد');
    for (const f of faq) assertSafeHtml(marked.parseInline(f.a), 'FAQ'); // the build checks FAQ answers the same way
  }
  catch (e) { fails.push(String(e.message)); }

  const others = [...ctx.live.filter(p => p.slug !== slug), ...ctx.queue.filter(q => q.id !== ctx.selfId && q.slug !== slug).map(q => ({ slug: q.slug, fm: { keywords: q.primary || '' }, body: '' }))];
  if (!ctx.queue.every(q => q.id === ctx.selfId || q.slug !== slug)) fails.push(`مقالهٔ دیگری در صف همین نامک «${slug}» را دارد`);
  if (!ctx.allowExistingSlug && ctx.live.some(p => p.slug === slug)) fails.push(`مقاله‌ای با نامک «${slug}» همین حالا روی سایت است`);
  for (const [lvl, msg] of checkPost({ slug, fm: src.fm, body: src.body }, others, { covers: null, hasAsset: null })) {
    if (lvl === 'FAIL') fails.push(msg); else if (lvl === 'WARN') warns.push(msg);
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
