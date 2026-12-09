// Prepublication gates for one ClaudeIran article (run after covers, before build).
//   node tools/blog/check.mjs <slug>          → exit 1 if any FAIL
//   node tools/blog/check.mjs --all           → report for every article (calibration)
// Complements the build's own checks (BLOG_STRICT=1 npm run build). Rules: docs/seo/article-format.md
// and .claude/skills/claudeiran-blog/references/seo-and-hooks.md.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(ROOT, 'content', 'blog');
import { parseSource, checkPost } from './checks-core.mjs';

function parse(file) { return parseSource(readFileSync(file, 'utf8')); }
const all = readdirSync(SRC).filter(f => f.endsWith('.md') && !f.startsWith('_')).map(f => ({ slug: f.replace(/\.md$/, ''), ...parse(path.join(SRC, f)) }));

function check(slug) {
  const a = all.find(x => x.slug === slug);
  if (!a) return [['FAIL', `content/blog/${slug}.md not found`]];
  return checkPost(a, all, { covers: readFileSync(path.join(ROOT, 'tools', 'covers.mjs'), 'utf8'), hasAsset: f => existsSync(path.join(ROOT, f)) });
}

const targets = process.argv[2] === '--all' ? all.map(a => a.slug) : process.argv.slice(2);
if (!targets.length) { console.error('usage: node tools/blog/check.mjs <slug> | --all'); process.exit(1); }
let failed = false;
for (const s of targets) {
  const r = check(s);
  console.log(`\n${s}`);
  for (const [lvl, msg] of r) { console.log(`  ${lvl.padEnd(4)} ${msg}`); if (lvl === 'FAIL') failed = true; }
}
process.exit(failed ? 1 : 0);
