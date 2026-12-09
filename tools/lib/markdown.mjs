// Safe Markdown for every page built from content written in the CMS or by an agent.
// Posts are published on the same site as the early-access form, so nothing in a post may run code:
// raw HTML is shown as text, links only go to http(s), mailto, site paths or #anchors,
// images only come from this site, and the rendered HTML is checked again before it is written.
import { Marked } from 'marked';

const escHtml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SAFE_LINK = /^(?:https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+|\/(?!\/)[^\s"'<>]*|#[^\s"'<>]*)$/i;
const SAFE_IMG = /^\/(?!\/)[^\s"'<>]*$/;

export function isSafeLink(href) { return SAFE_LINK.test(String(href ?? '').trim()); }

export function createMarked() {
  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    renderer: {
      // raw HTML blocks and inline tags become visible text
      html({ text }) { return escHtml(text); },
      link({ href, tokens }) {
        const text = this.parser.parseInline(tokens);
        return isSafeLink(href) ? false : text; // false = marked's default rendering
      },
      image({ href, text }) {
        return SAFE_IMG.test(String(href ?? '').trim()) ? false : escHtml(text);
      },
    },
  });
  return marked;
}

// Last line of defence: anything that could execute in a browser fails the build.
const UNSAFE = [
  [/<\s*(script|iframe|object|embed|form|input|button|textarea|select|style|link|meta|base|svg|math|frame|frameset)\b/i, 'element'],
  // attribute checks only look inside real tags; escaped text such as "&lt;img onerror=…&gt;" is harmless
  [/<[a-z][^>]*\son[a-z]+\s*=/i, 'event handler'],
  [/<[a-z][^>]*\s(?:href|src|action|formaction)\s*=\s*["']?\s*(?:javascript|vbscript|data):/i, 'script URL'],
  [/<[a-z][^>]*\s(?:style|srcdoc)\s*=/i, 'inline style or srcdoc'],
];
export function assertSafeHtml(html, where) {
  // the build adds its own <button> for code copy and SVG icons: check the Markdown output before decoration
  // GFM task lists render exactly this harmless, disabled checkbox
  const checked = String(html).replace(/<input (?:checked="" )?disabled="" type="checkbox">/g, '');
  for (const [re, what] of UNSAFE) {
    const m = checked.match(re);
    if (m) throw new Error(`${where}: unsafe ${what} in rendered post (${m[0].slice(0, 40)})`);
  }
  return html;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function isValidDate(s) {
  if (!DATE.test(String(s ?? ''))) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
