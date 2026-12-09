// Pure parsing and rendering for blog posts, shared by tools/build-blog.mjs and the CMS (preview, checks, publisher).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createMarked, assertSafeHtml, isValidDate } from './markdown.mjs';
import { strip, fixText, fixHtml, RLM, LRI, PDI } from './site.mjs';

/* ---------- parsing ---------- */
export function parseFile(file) { return parseText(readFileSync(file, 'utf8'), path.basename(file)); }
export function parseText(text, name = 'post') {
  const raw = String(text).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${name}: missing frontmatter`);
  const fm = {};
  for (const line of m[1].split('\n')) {
    const k = line.match(/^([A-Za-z]+):\s*(.*?)\s*$/);
    if (k) fm[k[1]] = k[2].replace(/\s+\(.*\)$/, '');
  }
  for (const key of ['slug', 'title', 'description', 'cluster', 'date']) if (!fm[key]) throw new Error(`${name}: frontmatter "${key}" is required`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fm.slug) || fm.slug.length > 80) throw new Error(`${fm.slug}: slug must be latin kebab-case (max 80)`);
  for (const k of ['date', 'updated']) if (fm[k] && !isValidDate(fm[k])) throw new Error(`${fm.slug}: ${k} must be YYYY-MM-DD`);
  for (const [k, max] of [['title', 140], ['seoTitle', 70], ['description', 200], ['excerpt', 200], ['cluster', 40], ['keywords', 600]]) if (fm[k] && fm[k].length > max) throw new Error(`${fm.slug}: ${k} longer than ${max}`);
  for (const k of ['title', 'seoTitle', 'description', 'excerpt']) if (fm[k]) fm[k] = fixText(fm[k]);
  return { ...fm, featured: fm.featured === 'true', keywords: (fm.keywords || '').split(/[,،]/).map(s => s.trim()).filter(Boolean), updated: fm.updated || fm.date, body: m[2].trim() };
}

export const marked = createMarked(); // raw HTML escaped, unsafe links and images dropped (tools/lib/markdown.mjs)
function slugifyHeading(text, used) {
  let id = strip(text).split(RLM).join('').split(LRI).join('').split(PDI).join('').replace(/[«»"'`:؟?!.,،؛;()[\]{}\/\\|<>*+=#%^&~]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-').toLowerCase().slice(0, 64) || 'section';
  let n = id, i = 2; while (used.has(n)) n = `${id}-${i++}`; used.add(n); return n;
}
export function renderBody(md) {
  let html = fixHtml(assertSafeHtml(marked.parse(md), 'post body'));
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
export function splitFaq(md) {
  const m = md.match(/\n##\s*(?:سؤالات|سوالات|پرسش‌های)\s*(?:متداول|رایج)\s*\n([\s\S]*)$/);
  if (!m) return { body: md, faq: [] };
  const faq = m[1].split(/^###\s+/m).map(s => s.trim()).filter(Boolean).map(block => {
    const [q, ...rest] = block.split('\n');
    return { q: fixText(q.trim()), a: rest.join('\n').trim() };
  }).filter(x => x.q && x.a);
  return { body: md.slice(0, m.index), faq };
}
export const readMinutes = html => Math.max(3, Math.round(strip(html).split(/\s+/).length / 200));
