// Builds the blog from content/blog/*.md into static HTML sources that Vite then bundles:
//   blog/index.html, blog/<slug>/index.html, 404.html, blog/posts.json, blog/latest.html
// The generated files are build output (git-ignored); the Markdown files are the source.
// Format of an article: docs/seo/article-format.md
import { writeFileSync, mkdirSync, readdirSync, rmSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';
import { ROOT, SITE, BRAND, esc, strip, tt, faNum, jalali, jsonLd, RLM, LRI, PDI, fixText, fixHtml, ARROW, head, topbar, footer, ctaBand } from './lib/site.mjs';

const SRC = path.join(ROOT, 'content', 'blog');
const OUT = path.join(ROOT, 'blog');
const CLUSTER_ORDER = ['مبانی', 'هزینه و توکن', 'مدل‌ها', 'مقایسه', 'توسعه', 'امنیت'];

/* ---------- parsing ---------- */
function parseFile(file) {
  const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${path.basename(file)}: missing frontmatter`);
  const fm = {};
  for (const line of m[1].split('\n')) {
    const k = line.match(/^([A-Za-z]+):\s*(.*?)\s*$/);
    if (k) fm[k[1]] = k[2].replace(/\s+\(.*\)$/, '');
  }
  for (const key of ['slug', 'title', 'description', 'cluster', 'date']) if (!fm[key]) throw new Error(`${path.basename(file)}: frontmatter "${key}" is required`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fm.slug)) throw new Error(`${fm.slug}: slug must be latin kebab-case`);
  for (const k of ['title', 'seoTitle', 'description', 'excerpt']) if (fm[k]) fm[k] = fixText(fm[k]);
  return { ...fm, featured: fm.featured === 'true', keywords: (fm.keywords || '').split(/[,،]/).map(s => s.trim()).filter(Boolean), updated: fm.updated || fm.date, body: m[2].trim() };
}

const marked = new Marked({ gfm: true, breaks: false });
function slugifyHeading(text, used) {
  let id = strip(text).split(RLM).join('').split(LRI).join('').split(PDI).join('').replace(/[«»"'`:؟?!.,،؛;()[\]{}\/\\|<>*+=#%^&~]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-').toLowerCase().slice(0, 64) || 'section';
  let n = id, i = 2; while (used.has(n)) n = `${id}-${i++}`; used.add(n); return n;
}
function renderBody(md) {
  let html = fixHtml(marked.parse(md));
  const used = new Set(), toc = [];
  html = html.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (_, lvl, inner) => {
    const id = slugifyHeading(inner, used);
    if (lvl === '2') toc.push({ id, text: strip(inner) });
    return `<h${lvl} id="${id}"><a class="h-anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${inner}</h${lvl}>`;
  });
  // code blocks: language label + copy button, always LTR
  html = html.replace(/<pre><code(?: class="language-([\w+-]+)")?>([\s\S]*?)<\/code><\/pre>/g, (_, lang = '', code) => {
    const label = { js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript', py: 'Python', python: 'Python', bash: 'Terminal', sh: 'Terminal', shell: 'Terminal', curl: 'Terminal', json: 'JSON', xml: 'XML', text: 'Text', txt: 'Text', prompt: 'Prompt', yaml: 'YAML', env: '.env', http: 'HTTP' }[lang.toLowerCase()] || (lang ? lang.toUpperCase() : 'CODE');
    return `<figure class="code" dir="ltr"><figcaption><span>${label}</span><button type="button" class="code-copy" data-copy aria-label="کپی کد"><svg class="ico" aria-hidden="true"><use href="#i-copy"/></svg><span>Copy</span></button></figcaption><pre><code${lang ? ` class="language-${lang}"` : ''}>${code}</code></pre></figure>`;
  });
  html = html.replace(/<table>/g, '<div class="table-wrap" tabindex="0" role="region" aria-label="جدول"><table>').replace(/<\/table>/g, '</table></div>');
  html = html.replace(/<blockquote>\s*([\s\S]*?)<\/blockquote>/g, (_, inner) => {
    const k = inner.match(/^<p><strong>(نکته|هشدار|خلاصه|مثال)[:：]?<\/strong>/);
    const kind = k ? { 'نکته': 'tip', 'هشدار': 'warn', 'خلاصه': 'sum', 'مثال': 'ex' }[k[1]] : 'quote';
    return kind === 'quote' ? `<blockquote>${inner}</blockquote>` : `<aside class="callout callout-${kind}">${inner}</aside>`;
  });
  html = html.replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');
  return { html, toc };
}
function splitFaq(md) {
  const m = md.match(/\n##\s*(?:سؤالات|سوالات|پرسش‌های)\s*(?:متداول|رایج)\s*\n([\s\S]*)$/);
  if (!m) return { body: md, faq: [] };
  const faq = m[1].split(/^###\s+/m).map(s => s.trim()).filter(Boolean).map(block => {
    const [q, ...rest] = block.split('\n');
    return { q: fixText(q.trim()), a: rest.join('\n').trim() };
  }).filter(x => x.q && x.a);
  return { body: md.slice(0, m.index), faq };
}
const readMinutes = html => Math.max(3, Math.round(strip(html).split(/\s+/).length / 200));

// covers come from tools/covers.mjs (public/img/blog/<slug>.webp + -800.webp, public/og/<slug>.jpg)
const hasCover = slug => existsSync(path.join(ROOT, 'public', 'img', 'blog', `${slug}.webp`));
const coverImg = (p, { sizes, eager = false, alt = '' } = {}) => hasCover(p.slug)
  ? `<img src="/img/blog/${p.slug}-800.webp" srcset="/img/blog/${p.slug}-800.webp 800w, /img/blog/${p.slug}.webp 1600w" sizes="${sizes}" width="1600" height="900" alt="${esc(alt)}" decoding="async"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`
  : '';
function card(p, { big = false, headingLevel = 3, dup = false } = {}) {
  const h = `h${headingLevel}`;
  return `<article class="post-card${big ? ' is-big' : ''}" data-cluster="${esc(p.cluster)}"${dup ? ' data-dup hidden' : ''}>
  <a class="post-card-link" href="/blog/${p.slug}/">
   ${hasCover(p.slug) ? `<span class="post-card-cover">${coverImg(p, { sizes: '(max-width:760px) 92vw, (max-width:1020px) 46vw, 380px' })}</span>` : ''}
   <span class="post-card-top"><span class="chip"><span class="dot" aria-hidden="true"></span>${esc(p.cluster)}</span><span class="post-card-go" aria-hidden="true"><svg class="ico flip"><use href="#i-arrow-ur"/></svg></span></span>
   <${h}>${tt(p.title)}</${h}>
   <p>${esc(p.excerpt || p.description)}</p>
   <span class="post-card-meta"><span><svg class="ico" aria-hidden="true"><use href="#i-clock"/></svg>${faNum(p.minutes)} دقیقه مطالعه</span><time datetime="${p.updated}">${jalali(p.updated)}</time></span>
  </a>
 </article>`;
}

/* ---------- related posts ---------- */
// Two posts from the same cluster and one from another, always the least-linked first, so no article is
// left without internal links as the blog grows (deterministic: ties follow the post order).
let relatedCache;
function relatedOf(posts) {
  if (relatedCache) return relatedCache;
  const links = new Map(posts.map(p => [p.slug, posts.filter(x => x.slug !== p.slug && x.html.includes(`href="/blog/${p.slug}/`)).length]));
  relatedCache = new Map();
  for (const p of posts) {
    const byNeed = list => list.slice().sort((a, b) => links.get(a.slug) - links.get(b.slug));
    const others = posts.filter(x => x.slug !== p.slug);
    const pick = byNeed(others.filter(x => x.cluster === p.cluster)).slice(0, 2);
    pick.push(...byNeed(others.filter(x => !pick.includes(x) && x.cluster !== p.cluster)).slice(0, 3 - pick.length));
    for (const x of pick) links.set(x.slug, links.get(x.slug) + 1);
    relatedCache.set(p.slug, pick);
  }
  return relatedCache;
}

/* ---------- pages ---------- */
function articlePage(p, posts) {
  const url = `${SITE}/blog/${p.slug}/`;
  const related = relatedOf(posts).get(p.slug);
  const faqHtml = p.faq.length ? `<section class="post-faq" aria-labelledby="faq-h"><h2 id="faq-h"><a class="h-anchor" href="#faq-h" aria-hidden="true" tabindex="-1">#</a>سؤالات متداول</h2><div class="qa">${p.faq.map(f => `<details name="post-faq"><summary>${esc(f.q)}<span class="plus" aria-hidden="true"><svg class="ico"><use href="#i-plus"/></svg></span></summary><div class="qa-a">${fixHtml(marked.parseInline(f.a))}</div></details>`).join('')}</div></section>` : '';
  const toc = [...p.toc, ...(p.faq.length ? [{ id: 'faq-h', text: 'سؤالات متداول' }] : [])];
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BlogPosting', '@id': `${url}#article`, headline: p.title, description: p.description, inLanguage: 'fa-IR', datePublished: p.date, dateModified: p.updated, mainEntityOfPage: url, url, image: existsSync(path.join(ROOT, 'public', 'og', `${p.slug}.jpg`)) ? `${SITE}/og/${p.slug}.jpg` : `${SITE}/og-image.png`, keywords: p.keywords.join(', '), articleSection: p.cluster, wordCount: p.words, timeRequired: `PT${p.minutes}M`,
      author: { '@type': 'Organization', name: `تیم تحریریهٔ ${BRAND}`, url: `${SITE}/` }, publisher: { '@id': `${SITE}/#org` }, isPartOf: { '@id': `${SITE}/blog/#blog` } },
    { '@type': 'Organization', '@id': `${SITE}/#org`, name: BRAND, url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/icon-512.png` } },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: BRAND, item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'بلاگ', item: `${SITE}/blog/` },
      { '@type': 'ListItem', position: 3, name: p.title, item: url }] },
    ...(p.faq.length ? [{ '@type': 'FAQPage', '@id': `${url}#faq`, inLanguage: 'fa-IR', mainEntity: p.faq.map(f => ({ '@type': 'Question', name: strip(f.q), acceptedAnswer: { '@type': 'Answer', text: strip(marked.parseInline(f.a)) } })) }] : []),
  ] };
  return head({
    title: `${p.seoTitle || p.title} | ${BRAND}`, description: p.description, canonical: url, type: 'article',
    ...(existsSync(path.join(ROOT, 'public', 'og', `${p.slug}.jpg`)) ? { image: `/og/${p.slug}.jpg`, imageAlt: p.title } : {}),
    extra: `<meta property="article:published_time" content="${p.date}">\n<meta property="article:modified_time" content="${p.updated}">\n<meta property="article:section" content="${esc(p.cluster)}">\n${jsonLd(ld)}\n`,
  }) + `\n<body class="is-post">\n<div class="read-progress" aria-hidden="true"><i></i></div>\n${topbar()}
  <div class="post-head">
   <nav class="crumbs" aria-label="مسیر صفحه"><a href="/">کلاود ایران</a><span aria-hidden="true">/</span><a href="/blog/">بلاگ</a><span aria-hidden="true">/</span><span>${esc(p.cluster)}</span></nav>
   <span class="eyebrow"><span class="dot" aria-hidden="true"></span>${esc(p.cluster)}</span>
   <h1>${tt(p.title)}</h1>
   <p class="post-dek">${esc(p.description)}</p>
   <div class="post-meta"><span><svg class="ico" aria-hidden="true"><use href="#i-book"/></svg>تیم تحریریهٔ کلاود ایران</span><span><svg class="ico" aria-hidden="true"><use href="#i-clock"/></svg>${faNum(p.minutes)} دقیقه مطالعه</span><span>به‌روزرسانی <time datetime="${p.updated}">${jalali(p.updated)}</time></span></div>
  </div>
 </div>
</header>
<main id="main">
 <div class="wrap post-grid">
  <aside class="post-aside" aria-label="فهرست مطالب و دسترسی زودهنگام">
   <details class="toc" open><summary id="toc-h">در این مقاله<svg class="ico" aria-hidden="true"><use href="#i-plus"/></svg></summary><nav aria-labelledby="toc-h"><ol>${toc.map(t => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol></nav></details>
   <div class="aside-cta"><span class="eyebrow"><span class="dot" aria-hidden="true"></span>پیش‌عرضه</span><b>کلید جدا، بودجهٔ روشن، تسویه تا سطح توکن.</b><a class="btn btn-dark" href="/#early-access" data-ea>درخواست دسترسی ${ARROW}</a></div>
  </aside>
  <article class="prose" id="article">
${hasCover(p.slug) ? `   <figure class="post-cover">${coverImg(p, { sizes: '(max-width:1020px) 94vw, 740px', eager: true, alt: `کاور مقالهٔ ${p.title}` })}</figure>` : ''}
${p.html}
${faqHtml}
   <p class="post-disclaimer">کلاود ایران سرویسی مستقل و در مرحلهٔ پیش‌عرضه است و وابسته به Anthropic نیست. Claude و Anthropic علائم تجاری Anthropic هستند. برای مشخصات به‌روز مدل‌ها و قیمت‌ها همیشه مستندات رسمی را ببینید.</p>
  </article>
 </div>
 <div class="wrap">${ctaBand()}</div>
 <section class="wrap related" aria-labelledby="rel-h">
  <div class="related-head"><h2 id="rel-h">ادامهٔ مطالعه</h2><a class="link-arrow" href="/blog/">همهٔ مقاله‌ها ${ARROW}</a></div>
  <div class="post-cards">${related.map(r => card(r)).join('')}</div>
 </section>
</main>
</div>
${footer()}`;
}

function indexPage(posts) {
  const url = `${SITE}/blog/`;
  const featured = posts[0]; // newest article (posts are sorted newest first)
  const rest = posts.filter(p => p !== featured);
  const clusters = CLUSTER_ORDER.filter(c => posts.some(p => p.cluster === c)).concat([...new Set(posts.map(p => p.cluster))].filter(c => !CLUSTER_ORDER.includes(c)));
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Blog', '@id': `${url}#blog`, url, name: `بلاگ ${BRAND}`, description: 'راهنماهای فارسی Claude API برای توسعه‌دهندگان و تیم‌ها', inLanguage: 'fa-IR', publisher: { '@id': `${SITE}/#org` },
      blogPost: posts.map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${SITE}/blog/${p.slug}/`, datePublished: p.date, dateModified: p.updated })) },
    { '@type': 'Organization', '@id': `${SITE}/#org`, name: BRAND, url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/icon-512.png` } },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: BRAND, item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: 'بلاگ', item: url }] },
  ] };
  return head({ title: `بلاگ Claude API؛ راهنمای فارسی برای تیم‌ها | ${BRAND}`, description: 'راهنماهای فارسی و دقیق Claude API: توکن و هزینه، انتخاب مدل، مهاجرت از OpenAI، پرامپت‌نویسی و امنیت کلید؛ برای توسعه‌دهندگان، مدیران محصول و تیم‌های مالی.', canonical: url, extra: `${jsonLd(ld)}\n` })
  + `\n<body class="is-blog">\n${topbar()}
  <div class="blog-head">
   <div>
    <nav class="crumbs" aria-label="مسیر صفحه"><a href="/">کلاود ایران</a><span aria-hidden="true">/</span><span>بلاگ</span></nav>
    <span class="eyebrow"><span class="dot" aria-hidden="true"></span>بلاگ کلاود ایران <span class="en">FIELD NOTES</span></span>
    <h1>راهنمای <span class="en">Claude API</span>،<br><b>برای تیم‌هایی که محصول می‌سازند.</b></h1>
   </div>
   <div class="blog-head-side">
    <p class="lead">توکن و هزینه، انتخاب مدل، مهاجرت از OpenAI، پرامپت‌نویسی و امنیت کلید؛ به فارسی، دقیق و بر پایهٔ مستندات رسمی.</p>
    <dl class="blog-facts"><div><dt>مقاله</dt><dd class="num">${faNum(posts.length)}</dd></div><div><dt>موضوع</dt><dd class="num">${faNum(clusters.length)}</dd></div><div><dt>به‌روزرسانی</dt><dd>${jalali(posts.map(p => p.updated).sort().pop())}</dd></div></dl>
   </div>
  </div>
 </div>
</header>
<main id="main">
 <section class="wrap blog-featured" aria-label="مقالهٔ ستون">
  <a class="feature" href="/blog/${featured.slug}/">
   <span class="feature-art${hasCover(featured.slug) ? ' has-cover' : ''}" aria-hidden="true">${hasCover(featured.slug) ? coverImg(featured, { sizes: '(max-width:1020px) 92vw, 560px', eager: true }) : '<img src="/img/capital-persepolis-800.webp" width="1300" height="1602" alt="">'}</span>
   <span class="feature-copy">
    <span class="chip chip-dark"><span class="dot" aria-hidden="true"></span>تازه‌ترین مقاله · ${esc(featured.cluster)}</span>
    <h2>${tt(featured.title)}</h2>
    <p>${esc(featured.excerpt || featured.description)}</p>
    <span class="post-card-meta"><span><svg class="ico" aria-hidden="true"><use href="#i-clock"/></svg>${faNum(featured.minutes)} دقیقه مطالعه</span><time datetime="${featured.updated}">${jalali(featured.updated)}</time></span>
    <span class="btn btn-primary feature-btn">خواندن راهنما ${ARROW}</span>
   </span>
  </a>
 </section>
 <section class="wrap blog-list" aria-labelledby="list-h">
  <div class="blog-list-head">
   <h2 id="list-h">همهٔ مقاله‌ها</h2>
   <div class="filters" role="group" aria-label="فیلتر موضوع"><button type="button" class="filter" data-filter="" aria-pressed="true">همه <span class="num">${faNum(posts.length)}</span></button>${clusters.map(c => `<button type="button" class="filter" data-filter="${esc(c)}" aria-pressed="false">${esc(c)} <span class="num">${faNum(posts.filter(p => p.cluster === c).length)}</span></button>`).join('')}</div>
  </div>
  <div class="post-cards" id="postCards">${[featured, ...rest].map(p => card(p, { dup: p === featured })).join('')}</div>
  <p class="filter-empty" id="filterEmpty" hidden>در این موضوع هنوز مقاله‌ای منتشر نشده است.</p>
 </section>
 <div class="wrap">${ctaBand('راهنماها را خواندید؟<br><b>برای پایلوت در فهرست باشید.</b>')}</div>
</main>
</div>
${footer()}`;
}

function notFoundPage(posts) {
  return head({ title: `صفحه پیدا نشد | ${BRAND}`, description: 'این نشانی در کلاود ایران وجود ندارد.', canonical: '', robots: 'noindex, follow' })
  + `\n<body class="is-404">\n${topbar('')}
  <div class="blog-head nf-head">
   <div>
    <span class="eyebrow"><span class="dot" aria-hidden="true"></span>خطای ۴۰۴ <span class="en">NOT FOUND</span></span>
    <h1>این صفحه<br><b>پیدا نشد.</b></h1>
    <p class="lead">نشانی را بررسی کنید، یا از یکی از راه‌های زیر ادامه دهید.</p>
    <div class="hero-cta"><a class="btn btn-dark" href="/">صفحهٔ اصلی ${ARROW}</a><a class="btn btn-line" href="/blog/">بلاگ</a></div>
   </div>
  </div>
 </div>
</header>
<main id="main">
 <section class="wrap related" aria-labelledby="rel-h">
  <div class="related-head"><h2 id="rel-h">مقاله‌های پیشنهادی</h2><a class="link-arrow" href="/blog/">همهٔ مقاله‌ها ${ARROW}</a></div>
  <div class="post-cards">${posts.slice(0, 3).map(r => card(r)).join('')}</div>
 </section>
</main>
</div>
${footer()}`;
}

function latestSection(posts) {
  const pick = posts.slice(0, 3); // newest three
  return `<section class="sec blog-latest" id="blog" aria-labelledby="blog-h">
  <div class="wrap">
   <div class="related-head">
    <div><span class="eyebrow rv"><span class="dot" aria-hidden="true"></span>از بلاگ <span class="en">FIELD NOTES</span></span>
    <h2 class="h-display rv" id="blog-h" style="--d:.1s">پیش از پایلوت، <b>Claude API را بشناسید.</b></h2></div>
    <a class="link-arrow rv" href="/blog/">همهٔ مقاله‌ها ${ARROW}</a>
   </div>
   <div class="post-cards rv" style="--d:.15s">${pick.map(p => card(p)).join('')}</div>
  </div>
 </section>`;
}

function rss(posts) {
  const items = posts.map(p => `  <item>\n   <title>${esc(p.title)}</title>\n   <link>${SITE}/blog/${p.slug}/</link>\n   <guid isPermaLink="true">${SITE}/blog/${p.slug}/</guid>\n   <pubDate>${new Date(p.date + 'T08:00:00Z').toUTCString()}</pubDate>\n   <category>${esc(p.cluster)}</category>\n   <description>${esc(p.description)}</description>\n  </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n <channel>\n  <title>بلاگ ${esc(BRAND)}</title>\n  <link>${SITE}/blog/</link>\n  <atom:link href="${SITE}/blog/feed.xml" rel="self" type="application/rss+xml"/>\n  <description>راهنماهای فارسی Claude API برای توسعه‌دهندگان و تیم‌ها</description>\n  <language>fa-IR</language>\n${items}\n </channel>\n</rss>\n`;
}

/* ---------- build ---------- */
const files = existsSync(SRC) ? readdirSync(SRC).filter(f => f.endsWith('.md') && !f.startsWith('_')) : [];
const posts = files.map(f => {
  const p = parseFile(path.join(SRC, f));
  const { body, faq } = splitFaq(p.body);
  const { html, toc } = renderBody(body);
  const words = strip(html).split(/\s+/).length;
  return { ...p, html, toc, faq, words, minutes: readMinutes(html) };
}).sort((a, b) => b.date.localeCompare(a.date) || b.updated.localeCompare(a.updated) || (b.featured - a.featured) || CLUSTER_ORDER.indexOf(a.cluster) - CLUSTER_ORDER.indexOf(b.cluster));

const slugs = new Set(posts.map(p => p.slug));
if (slugs.size !== posts.length) throw new Error('duplicate slug');
const problems = [];
for (const p of posts) {
  for (const m of p.html.matchAll(/href="\/blog\/([^"/#]+)\/?[^"]*"/g)) if (!slugs.has(m[1])) problems.push(`${p.slug}: link to missing article /blog/${m[1]}/`);
  if ((p.seoTitle || p.title).length > 60) problems.push(`${p.slug}: seoTitle is ${(p.seoTitle || p.title).length} chars (max 60)`);
  if (p.description.length > 160) problems.push(`${p.slug}: description is ${p.description.length} chars (max 160)`);
  if (!p.faq.length) problems.push(`${p.slug}: no FAQ section`);
  if (/<h1/.test(p.html)) problems.push(`${p.slug}: body contains an H1`);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
if (posts.length) {
  writeFileSync(path.join(OUT, 'index.html'), indexPage(posts));
  for (const p of posts) { mkdirSync(path.join(OUT, p.slug), { recursive: true }); writeFileSync(path.join(OUT, p.slug, 'index.html'), articlePage(p, posts)); }
  writeFileSync(path.join(OUT, 'latest.html'), latestSection(posts));
  writeFileSync(path.join(OUT, 'feed.xml'), rss(posts));
}
writeFileSync(path.join(ROOT, '404.html'), notFoundPage(posts));
writeFileSync(path.join(OUT, 'posts.json'), JSON.stringify(posts.map(({ slug, title, date, updated, cluster }) => ({ slug, title, date, updated, cluster })), null, 1));
console.log(`blog: ${posts.length} article(s) → blog/`);
for (const p of posts) console.log(`  /blog/${p.slug}/  ${p.words} words, ${p.minutes} min, ${p.toc.length} h2, ${p.faq.length} faq`);
if (problems.length) { console.warn('blog warnings:\n  ' + problems.join('\n  ')); if (process.env.BLOG_STRICT) process.exit(1); }
