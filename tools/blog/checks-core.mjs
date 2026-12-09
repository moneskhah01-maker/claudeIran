// Publication gates for one ClaudeIran article, shared by tools/blog/check.mjs (CLI) and the CMS.
// Rules: docs/seo/article-format.md and .claude/skills/claudeiran-blog/references/seo-and-hooks.md.
export const CLUSTERS = ['مبانی', 'هزینه و توکن', 'مدل‌ها', 'مقایسه', 'توسعه', 'امنیت'];
export const OFFICIAL = /^https:\/\/((docs|platform|code|support|privacy|trust|status|www)\.)?(claude\.com|anthropic\.com)(\/|$)|^https:\/\/([\w-]+\.)*modelcontextprotocol\.io(\/|$)|^https:\/\/github\.com\/(anthropics|modelcontextprotocol)\//;
export const EXCLUDED = /خرید اکانت|خرید اشتراک|اکانت (اشتراکی|شریکی|مشترک|آماده)|فیلترشکن|\bVPN\b|پروکسی|تغییر IP|شمارهٔ? مجازی|رفع تحریم|دور زدن|(Claude|کلود|کلاد)(\s+API)? (در|از) ایران|رایگان و نامحدود|نامحدود|کرک/i;
export const BANNED_OPENERS = /^(در این مقاله|امروزه|در دنیای|همان‌?طور که (می‌?دانید|می دانید)|هوش مصنوعی یکی از|با پیشرفت|در عصر)/;
export const PRICE = /(\$\s?\d)|(\d[\d,.]*\s?(دلار|تومان|ریال|USD))|([۰-۹][۰-۹٬,.]*\s?(دلار|تومان|ریال))/;


export function parseSource(text) {
  const raw = String(text).replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const fm = {};
  for (const line of (m?.[1] || '').split('\n')) { const k = line.match(/^([A-Za-z]+):\s*(.*?)\s*$/); if (k) fm[k[1]] = k[2]; }
  return { fm, body: (m?.[2] || '').trim() };
}
export const plain = s => s.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#>*_|-]/g, ' ');
export const words = s => plain(s).split(/\s+/).filter(Boolean);
export const norm = s => s.replace(/‌/g, ' ').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim().toLowerCase();

export function checkPost(a, all, { covers = null, hasAsset = null } = {}) {
  const slug = a.slug;
  const res = [];
  const add = (level, msg) => res.push([level, msg]);
  const { fm, body } = a;
  const prose = body.replace(/```[\s\S]*?```/g, ''); // headings inside code blocks are not headings
  const kws = (fm.keywords || '').split(/[,،]/).map(s => s.trim()).filter(Boolean);
  const primary = kws[0] || '';
  const seoTitle = fm.seoTitle || fm.title || '';

  // frontmatter
  for (const k of ['slug', 'title', 'seoTitle', 'description', 'excerpt', 'cluster', 'keywords', 'date', 'updated']) if (!fm[k]) add('FAIL', `frontmatter "${k}" missing`);
  if (fm.slug && fm.slug !== slug) add('FAIL', `slug "${fm.slug}" ≠ file name`);
  if (seoTitle.length > 58) add('FAIL', `seoTitle ${seoTitle.length} chars (max 58)`);
  if (fm.description && (fm.description.length < 120 || fm.description.length > 155)) add('FAIL', `description ${fm.description.length} chars (120–155)`);
  if (fm.excerpt && fm.excerpt.length > 160) add('FAIL', `excerpt ${fm.excerpt.length} chars (max 160)`);
  if (fm.cluster && !CLUSTERS.includes(fm.cluster)) add('FAIL', `cluster "${fm.cluster}" not one of ${CLUSTERS.join(' | ')}`);
  if (kws.length < 3) add('FAIL', `only ${kws.length} keywords (primary + at least 2 secondary)`);

  // primary keyword placement
  if (primary) {
    const P = norm(primary);
    const inTitle = t => norm(t).includes(P) || P.split(' ').filter(w => w.length > 2 && !['تفاوت', 'چیست'].includes(w)).every(w => norm(t).includes(w));
    if (!inTitle(fm.title || '') && !inTitle(seoTitle)) add('FAIL', `primary keyword "${primary}" not in title/seoTitle`);
    if (!norm(fm.description || '').includes(P)) add('WARN', `primary keyword not in description`);
    if (!norm(words(body).slice(0, 100).join(' ')).includes(P)) add('FAIL', `primary keyword not in the first 100 words`);
    const h2s = [...prose.matchAll(/^##\s+(.+)$/gm)].map(m => m[1]);
    if (!h2s.some(h => norm(h).includes(P) || P.split(' ').filter(w => w.length > 2).every(w => norm(h).includes(w)))) add('WARN', `primary keyword not in any H2`);
    const dup = all.find(x => x.slug !== slug && norm((x.fm.keywords || '').split(/[,،]/)[0] || '') === P);
    if (dup) add('FAIL', `primary keyword already targeted by /blog/${dup.slug}/ (cannibalization)`);
  }

  // hook
  const firstPara = body.split(/\n\s*\n/)[0] || '';
  if (/^(#|>|```|-|\d+\.)/.test(firstPara)) add('FAIL', 'article must open with a prose hook paragraph');
  const hookWords = words(firstPara).length;
  if (hookWords > 90) add('WARN', `hook paragraph is ${hookWords} words (aim for 40–80)`);
  if (BANNED_OPENERS.test(firstPara.trim())) add('FAIL', 'hook opens with a banned generic opener');
  if (!/[؟?]/.test(firstPara) && !/(اگر|وقتی|فرض کنید|تصور کنید)/.test(firstPara)) add('WARN', 'hook has no question or concrete scenario');

  // structure
  const h2 = (prose.match(/^##\s+/gm) || []).length;
  const faqIdx = prose.search(/^##\s*(سؤالات|سوالات|پرسش‌های)\s*(متداول|رایج)/m);
  const contentH2 = h2 - (faqIdx >= 0 ? 1 : 0);
  if (contentH2 < 5 || contentH2 > 9) add('FAIL', `${contentH2} content H2s (5–9)`);
  if (/^#\s/m.test(prose)) add('FAIL', 'body contains an H1');
  if (faqIdx < 0) add('FAIL', 'no FAQ section');
  else { const q = (prose.slice(faqIdx).match(/^###\s+/gm) || []).length; if (q < 3 || q > 5) add('FAIL', `${q} FAQ questions (3–5)`); }
  const wc = words(body).length;
  if (wc < 1200) add('FAIL', `${wc} words (min 1200)`); else if (wc < 1600) add('WARN', `${wc} words (existing posts are 1800–3500)`);

  // links
  const links = [...body.matchAll(/\]\(([^)\s]+)\)/g)].map(m => m[1]);
  const internal = new Set(links.filter(l => l.startsWith('/')));
  const blogLinks = [...internal].filter(l => l.startsWith('/blog/'));
  if (internal.size < 3) add('FAIL', `${internal.size} distinct internal links (min 3)`);
  if (!blogLinks.length) add('FAIL', 'no link to another article');
  const product = [...internal].filter(l => /^\/(#early-access|services\/|console\.html)/.test(l));
  if (!product.length) add('FAIL', 'no conversion link in the body (/#early-access, /services/…, /console.html)');
  if (product.length > 2) add('WARN', `${product.length} product links (max 2; the template adds the CTA band)`);
  for (const l of blogLinks) { const s = l.split('/')[2]; if (!all.some(x => x.slug === s)) add('FAIL', `link to missing article ${l}`); }
  const external = links.filter(l => /^https?:/.test(l));
  if (!external.some(l => OFFICIAL.test(l))) add('FAIL', 'no link to an official source (claude.com / anthropic.com docs)');
  for (const l of external) if (!OFFICIAL.test(l)) add('WARN', `non-official external link: ${l}`);
  const inbound = all.filter(x => x.slug !== slug && x.body.includes(`/blog/${slug}/`));
  if (!inbound.length) add('WARN', 'no other article links here yet (add 1–2 back-links)');

  // honesty / policy
  const text = `${fm.title}\n${seoTitle}\n${fm.description}\n${fm.keywords}\n${plain(body)}`;
  const ex = text.match(EXCLUDED); if (ex) add('FAIL', `excluded intent/term: "${ex[0]}"`);
  const pr = plain(body).match(PRICE); if (pr) add('FAIL', `price-like figure "${pr[0]}" (no prices in articles)`);
  if (!/آخرین بازبینی/.test(body)) add('FAIL', 'no "آخرین بازبینی" date note');
  if (!/(مستقل|وابسته به Anthropic نیست|وابستگی‌ای به Anthropic)/.test(body)) add('FAIL', 'no independence note (not affiliated with Anthropic)');
  if (/(نمایندهٔ رسمی|نمایندگی رسمی|شریک رسمی|سرویس کلاود ایران فعال|همین حالا ثبت‌نام کنید)/.test(body)) add('FAIL', 'forbidden claim about ClaudeIran status');
  const brand = (body.match(/کلاود ایران/g) || []).length; if (brand > 3) add('WARN', `brand named ${brand}× (max 2 outside the note)`);

  // cover (skipped when the caller has no covers file, e.g. CMS drafts that bring their own images)
  if (covers !== null && !covers.includes(`'${slug}': {`)) add('FAIL', `no motif for '${slug}' in tools/covers.mjs (cover would reuse a cluster motif)`);
  if (hasAsset) for (const f of [`public/img/blog/${slug}.webp`, `public/img/blog/${slug}-800.webp`, `public/og/${slug}.jpg`]) if (!hasAsset(f)) add('FAIL', `missing ${f} (run node tools/covers.mjs ${slug})`);

  if (!res.length) add('PASS', 'all gates');
  return res;
}

