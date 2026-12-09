// Back-links: when a new article is live, the older articles chosen for it (its `backlinksFrom`)
// get one "read more" line pointing to it, placed before their FAQ. Pure function, used by the
// publisher on the build copy of the content only (the source files are never changed).
//
//   mdBySlug: Map(slug -> markdown) of every article in the build
//   targets:  [{ slug, title, from: [slug, ...] }] for the articles that are live in this build
//   returns:  Map(slug -> new markdown) for the articles that changed
export const READ_MORE = '**بیشتر بخوانید:**';
const FAQ_HEADING = /^## سؤالات متداول/m;
const clean = t => String(t).replace(/[[\]\r\n]/g, ' ').replace(/\s+/g, ' ').trim();

export function applyBacklinks(mdBySlug, targets) {
  const want = new Map();
  for (const t of targets) {
    for (const from of t.from || []) {
      if (from === t.slug || !mdBySlug.has(from)) continue;
      if (!want.has(from)) want.set(from, []);
      want.get(from).push(t);
    }
  }
  const out = new Map();
  for (const [from, list] of want) {
    let md = mdBySlug.get(from).replace(/\r\n/g, '\n');
    // an article that already links to the target (anywhere) gets no second link
    const links = list.filter(t => !md.includes(`/blog/${t.slug}/`)).sort((a, b) => a.slug.localeCompare(b.slug));
    if (!links.length) continue;
    const line = `> ${READ_MORE} ${links.map(t => `[${clean(t.title)}](/blog/${t.slug}/)`).join('، ')}\n`;
    const i = md.search(FAQ_HEADING);
    md = i >= 0 ? `${md.slice(0, i)}${line}\n${md.slice(i)}` : `${md.replace(/\s*$/, '')}\n\n${line}`;
    out.set(from, md);
  }
  return out;
}
