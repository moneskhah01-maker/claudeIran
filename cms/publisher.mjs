// Scheduled publisher of claudeiran.com. Runs on the server as a systemd oneshot (every 5 minutes, and
// when the panel asks for "publish now"); it never runs inside the web process.
//
//   node cms/publisher.mjs run                 publish at most one due post (or nothing)
//   node cms/publisher.mjs rebuild --src DIR   build a new release from the source tree in DIR plus every
//                                              post the CMS has published (used by tools/deploy-vps.sh)
//   node cms/publisher.mjs check               dry run: what would be published now, and why not
//
// A release is a full source tree + dist/. Each publish copies the live release's source, writes the
// CMS posts into content/blog, builds, verifies the output, then swaps the `current` symlink atomically
// and checks the live page; on any failure the previous release stays (or is restored) and the post is
// marked "failed" with the reason.
import { mkdir, rm, rename, symlink, readlink, readdir, writeFile, readFile, cp, stat, copyFile, mkdtemp } from 'node:fs/promises';
import { existsSync, statfsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, ASSETS } from './store.mjs';
import { lintPost, livePosts } from './lint.mjs';
import { verifyProblem } from './rules.mjs';
import { applyBacklinks } from './backlinks.mjs';
import { nowIso, tehranDate, jalali, writeJsonFile } from './util.mjs';

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.CI_BASE || '/opt/claudeiran';
const CURRENT = path.join(BASE, 'current');
const DATA = process.env.CMS_DATA || '/var/lib/claudeiran/cms';
const SITE_DATA = process.env.SITE_DATA_DIR || process.env.SITE_DATA || '/var/lib/claudeiran';
const DEPS = process.env.CI_DEPS || path.join(BASE, 'deps', 'node_modules');
const HEALTH = process.env.CI_HEALTH || 'http://127.0.0.1:3600';
const HOST = process.env.CI_HOST || 'claudeiran.com';
const KEEP = 4;
const NOTE_DATE = /(آخرین بازبینی\s*\()([۰-۹0-9]{1,2} [\u0600-\u06FF\u200c]{2,10} [۰-۹0-9]{4})(\))/;
const SKIP_COPY = new Set(['dist', 'data', 'node_modules', '.git', 'blog', 'services', '404.html']);

const store = createStore(DATA);
const log = (...a) => console.log(new Date().toISOString(), ...a);
const run = (cmd, args, opts) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 32 * 1024 * 1024, timeout: 10 * 60e3, ...opts }, (e, out, errOut) => (e ? rej(Object.assign(e, { out, errOut })) : res(out))));

async function status(obj) { await writeJsonFile(path.join(DATA, 'publisher-status.json'), { at: nowIso(), ...obj }); }

/* ---------- lock (one publisher at a time; stale after 16 minutes, systemd kills a run at 15) ---------- */
const LOCK = path.join(DATA, 'publish.lock');
async function lock() {
  await mkdir(DATA, { recursive: true });
  try { await mkdir(LOCK); return true; }
  catch {
    try { const s = await stat(LOCK); if (Date.now() - s.mtimeMs > 16 * 60e3) { await rm(LOCK, { recursive: true, force: true }); await mkdir(LOCK); return true; } } catch {}
    return false;
  }
}
const unlock = () => rm(LOCK, { recursive: true, force: true });

/* ---------- the CMS posts that belong in the next build ---------- */
// liveRev for every published post; `extra` = { post, rev } that is being published now.
async function postsForBuild(extra) {
  const all = await store.listPosts();
  const out = [];
  for (const p of all) {
    // a live post adopted from git and not changed yet is already in the source tree
    if (p.author === 'git' && p.liveRev === 1 && !(extra && extra.post.id === p.id)) continue;
    let rev = p.liveRev;
    if (extra && extra.post.id === p.id) rev = extra.rev;
    if (!rev) continue;
    const publishing = !!(extra && extra.post.id === p.id);
    // images: the post being published uses its current images; every other post keeps the copy that went live
    const img = n => (!publishing && existsSync(store.liveAssetPath(p.id, n))) ? store.liveAssetPath(p.id, n) : store.assetPath(p.id, n);
    out.push({ post: p, rev, md: await store.readRev(p.id, rev), publishing, img });
  }
  return out;
}

// Dates always come from the publishing record, never from the draft's frontmatter:
// date = first publication, updated = last publication (refresh) of the live revision.
function stampMarkdown(md, { publishing, post }) {
  let s = md.replace(/\r\n/g, '\n');
  const today = tehranDate();
  const first = post.publishedAt ? tehranDate(new Date(post.publishedAt)) : today;
  const lastAt = post.refreshedAt || post.publishedAt;
  const last = publishing ? today : lastAt ? tehranDate(new Date(lastAt)) : first;
  s = s.replace(/^date:.*$/m, `date: ${first}`).replace(/^updated:.*$/m, `updated: ${last}`);
  const verified = publishing ? post.verifiedAt : (post.liveVerifiedAt || post.verifiedAt);
  if (verified) s = s.replace(NOTE_DATE, `$1${jalali(verified)}$3`);
  return s;
}

/* ---------- build a release directory ---------- */
// Release ids are Tehran local time (YYYYMMDD-HHMMSS) like the releases made before the panel,
// so sorting by name is sorting by age. A failed build never stays on disk.
async function buildRelease(srcRoot, posts, expect) {
  const free = statfsSync(BASE); if (free.bavail * free.bsize < 2e9) throw new Error('less than 2 GB free on disk');
  const id = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Tehran' }).replace(/[-:]/g, '').replace(' ', '-');
  const dir = path.join(BASE, 'builds', id);
  try { return await buildInto(dir, id, srcRoot, posts, expect); }
  catch (e) { await rm(dir, { recursive: true, force: true }).catch(() => {}); throw e; }
}
async function buildInto(dir, id, srcRoot, posts, expect) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  for (const name of await readdir(srcRoot)) {
    if (SKIP_COPY.has(name) || name.endsWith('.tmp')) continue;
    await cp(path.join(srcRoot, name), path.join(dir, name), { recursive: true, dereference: false, verbatimSymlinks: true });
  }
  await symlink(DEPS, path.join(dir, 'node_modules'), 'dir');
  for (const x of posts) {
    await writeFile(path.join(dir, 'content', 'blog', `${x.post.slug}.md`), stampMarkdown(x.md, { publishing: x.publishing, post: x.post }));
    for (const [name, spec] of Object.entries(ASSETS)) {
      const from = x.img(name);
      if (!existsSync(from)) continue;
      const to = path.join(dir, spec.public(x.post.slug));
      await mkdir(path.dirname(to), { recursive: true });
      await copyFile(from, to);
    }
  }
  // builds never see secrets: only a plain environment is passed to build scripts, vite and its plugins
  // back-links to every CMS article that is live in this build (only in the build copy)
  const blogDir = path.join(dir, 'content', 'blog');
  const mdBySlug = new Map();
  for (const f of (await readdir(blogDir)).filter(f => f.endsWith('.md') && !f.startsWith('_'))) mdBySlug.set(f.slice(0, -3), await readFile(path.join(blogDir, f), 'utf8'));
  const changed = applyBacklinks(mdBySlug, posts.filter(x => (x.post.backlinksFrom || []).length).map(x => ({ slug: x.post.slug, title: x.post.title, from: x.post.backlinksFrom })));
  for (const [slug, md] of changed) await writeFile(path.join(blogDir, `${slug}.md`), md);
  if (changed.size) log('back-links added in', [...changed.keys()].join(', '));
  const env = { PATH: process.env.PATH, HOME: process.env.HOME || BASE, LANG: process.env.LANG || 'C.UTF-8', TZ: process.env.TZ || 'Asia/Tehran', BLOG_STRICT: '1', NODE_ENV: 'production' };
  try {
    await run(process.execPath, ['tools/build-blog.mjs'], { cwd: dir, env });
    await run(process.execPath, ['tools/build-services.mjs'], { cwd: dir, env });
    await run(process.execPath, [path.join(dir, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--logLevel', 'warn'], { cwd: dir, env });
  } catch (e) { throw new Error(`build failed: ${String(e.errOut || e.out || e.message).slice(-1500)}`); }
  await verifyBuild(dir, expect);
  await precompress(path.join(dir, 'dist'));
  await symlink(SITE_DATA, path.join(dir, 'data'), 'dir');
  return { id, dir };
}

async function verifyBuild(dir, expect) {
  const dist = path.join(dir, 'dist');
  const need = (cond, msg) => { if (!cond) throw new Error(`verify: ${msg}`); };
  need(existsSync(path.join(dist, 'index.html')), 'dist/index.html missing');
  const posts = JSON.parse(await readFile(path.join(dir, 'blog', 'posts.json'), 'utf8'));
  need(posts.length >= expect.minPosts, `only ${posts.length} posts, expected at least ${expect.minPosts}`);
  const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
  const feed = await readFile(path.join(dist, 'blog', 'feed.xml'), 'utf8');
  for (const p of posts) need(existsSync(path.join(dist, 'blog', p.slug, 'index.html')), `page of ${p.slug} missing`);
  if (expect.slug) {
    const page = await readFile(path.join(dist, 'blog', expect.slug, 'index.html'), 'utf8');
    need(sitemap.includes(`/blog/${expect.slug}/`), 'new post not in sitemap');
    need(feed.includes(`/blog/${expect.slug}/`), 'new post not in feed');
    need(page.includes('<h1'), 'post page has no H1');
    if (expect.kind !== 'refresh') need((await readFile(path.join(dist, 'index.html'), 'utf8')).includes(`/blog/${expect.slug}/`), 'new post not on the home page');
  }
}

async function precompress(dir) {
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!e.isFile() || !/\.(js|css|svg|xml|json|webmanifest|txt|html)$/.test(e.name)) continue;
    const f = path.join(e.parentPath || e.path, e.name);
    const buf = await readFile(f);
    if (buf.length > 1024) await writeFile(`${f}.gz`, gzipSync(buf, { level: 9 }));
  }
}

/* ---------- swap, health check, rollback ---------- */
async function swapTo(dir) {
  const tmp = path.join(BASE, `.current-${process.pid}`);
  await rm(tmp, { force: true });
  await symlink(dir, tmp, 'dir');
  await rename(tmp, CURRENT); // atomic replace of the symlink
}
async function health(slug, title) {
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(`${HEALTH}${slug ? `/blog/${slug}/` : '/'}`, { headers: { Host: HOST, 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(8000) });
      const t = await r.text();
      if (r.status === 200 && (!title || t.includes(title.slice(0, 20)))) return true;
    } catch {}
    await new Promise(r => setTimeout(r, 1500));
  }
  return false;
}
async function prune() {
  const keep = new Set([await readlink(CURRENT).catch(() => '')].map(x => path.resolve(BASE, x)));
  for (const parent of ['releases', 'builds']) {
    const d = path.join(BASE, parent);
    const items = (await readdir(d).catch(() => [])).map(n => path.join(d, n)).sort().reverse();
    let kept = 0;
    for (const it of items) { if (keep.has(it)) continue; if (kept++ < KEEP - 1) continue; await rm(it, { recursive: true, force: true }); }
  }
}
async function promote(build) {
  const rel = path.join(BASE, 'releases', build.id);
  await rename(build.dir, rel);
  const prev = await readlink(CURRENT).catch(() => '');
  await swapTo(rel);
  return { rel, prev };
}

/* ---------- commands ---------- */
async function cmdRun({ dry = false } = {}) {
  const settings = await store.settings.read();
  const posts = await store.listPosts();
  const due = posts.filter(p => p.status === 'scheduled' && +new Date(p.slot) <= Date.now()).sort((a, b) => a.slot.localeCompare(b.slot));
  if (settings.paused) { log('queue paused'); if (!dry) await status({ state: 'paused', due: due.length }); return; }
  if (!due.length) { if (!dry) await status({ state: 'idle', next: posts.filter(p => p.status === 'scheduled').map(p => p.slot).sort()[0] || null }); return; }
  const post = due[0];
  const md = await store.readRev(post.id, post.rev);
  const root = CURRENT;
  // publish-day re-check against today's site and queue
  const l = lintPost(md, { root, slug: post.slug, selfId: post.id, slot: new Date().toISOString(), live: livePosts(root), allowExistingSlug: !!post.liveRev,
    queue: posts.filter(p => ['approved', 'scheduled'].includes(p.status)).map(p => ({ id: p.id, slug: p.slug, primary: p.primary, slot: p.status === 'scheduled' ? p.slot : null })),
    hasAsset: n => store.hasAsset(post.id, n), coverStale: !!post.coverStale });
  const problems = [...l.fails];
  if (!post.approvals?.some(a => a.rev === post.rev)) problems.push('تأیید ندارد');
  const vp = verifyProblem(post.verifiedAt);
  if (dry) { log(post.slug, problems.length || vp ? [...problems, vp].filter(Boolean) : 'ready'); return; }
  // facts too old on publish day: take it off the calendar but keep the sign-off; a fresh
  // re-verification (re-ingest) or a person puts it back
  if (vp && !problems.length) {
    await store.updatePost(post.id, x => (x.status !== 'scheduled' || x.rev !== post.rev) ? x : { ...x, status: 'approved', slot: null, forceNow: false, error: `نگه داشته شد: ${vp}`, history: [...x.history, { at: nowIso(), by: 'publisher', action: 'held', note: vp, rev: x.rev }].slice(-200) });
    await store.audit({ actor: 'publisher', action: 'post.held', post: post.id, slug: post.slug, reason: vp });
    await status({ state: 'held', slug: post.slug, reason: vp });
    log('HELD', post.slug, vp);
    return;
  }
  if (problems.length) return fail(post, problems.join(' | '));

  const extra = { post, rev: post.rev };
  const list = await postsForBuild(extra);
  const before = JSON.parse(await readFile(path.join(CURRENT, 'blog', 'posts.json'), 'utf8').catch(() => '[]'));
  let build;
  try { build = await buildRelease(await realRoot(), list, { slug: post.slug, kind: post.kind, minPosts: before.length }); }
  catch (e) { return fail(post, e.message); }
  // the build took a while: publish only if the post is still scheduled at the same revision
  const still = await store.getPost(post.id);
  if (!still || still.status !== 'scheduled' || still.rev !== post.rev || still.slot !== post.slot) {
    await rm(build.dir, { recursive: true, force: true });
    log('post changed during the build; not published', post.slug);
    await status({ state: 'skipped', slug: post.slug, reason: 'changed during build' });
    return;
  }
  const { rel, prev } = await promote(build);
  if (!(await health(post.slug, ''))) {
    if (prev) await swapTo(path.resolve(BASE, prev));
    return fail(post, 'صفحهٔ زنده پس از انتشار پاسخ نداد؛ نسخهٔ قبلی برگردانده شد');
  }
  const at = nowIso();
  let recorded = true;
  await store.updatePost(post.id, x => {
    if (x.status !== 'scheduled' || x.rev !== post.rev) { recorded = false; return x; }
    return { ...x, status: 'published', liveRev: post.rev, liveVerifiedAt: x.verifiedAt, publishedAt: x.publishedAt || at, refreshedAt: x.publishedAt ? at : x.refreshedAt, slot: null, forceNow: false, error: null, history: [...x.history, { at, by: 'publisher', action: 'published', rev: post.rev, release: path.basename(rel) }].slice(-200) };
  });
  if (!recorded) {
    if (prev) await swapTo(path.resolve(BASE, prev));
    log('post changed while going live; previous release restored', post.slug);
    await status({ state: 'skipped', slug: post.slug, reason: 'changed while going live' });
    return;
  }
  // the images that are now live stay fixed until the next publish of this post
  for (const name of Object.keys(ASSETS)) {
    if (!existsSync(store.assetPath(post.id, name))) continue;
    await mkdir(path.dirname(store.liveAssetPath(post.id, name)), { recursive: true });
    await copyFile(store.assetPath(post.id, name), store.liveAssetPath(post.id, name));
  }
  await store.audit({ actor: 'publisher', action: 'post.published', post: post.id, slug: post.slug, release: path.basename(rel) });
  await status({ state: 'published', slug: post.slug, release: path.basename(rel) });
  await prune();
  log('published', post.slug, rel);
}

async function fail(post, reason) {
  log('FAILED', post.slug, reason);
  await store.updatePost(post.id, x => ({ ...x, status: 'failed', slot: null, forceNow: false, error: String(reason).slice(0, 2000), history: [...x.history, { at: nowIso(), by: 'publisher', action: 'failed', note: String(reason).slice(0, 500), rev: x.rev }].slice(-200) }));
  await store.audit({ actor: 'publisher', action: 'post.failed', post: post.id, slug: post.slug, reason: String(reason).slice(0, 500) });
  await status({ state: 'failed', slug: post.slug, reason: String(reason).slice(0, 500) });
}

// The live release's own source tree (the symlink target), used as the base of every build.
async function realRoot() { return path.resolve(BASE, await readlink(CURRENT)); }

async function cmdRebuild(src) {
  if (!src || !existsSync(path.join(src, 'package.json'))) throw new Error('--src must be an unpacked source tree');
  const list = await postsForBuild(null);
  // the live post count must never go down; old releases have no blog/posts.json, so count the built pages
  let liveCount = JSON.parse(await readFile(path.join(CURRENT, 'blog', 'posts.json'), 'utf8').catch(() => '[]')).length;
  if (!liveCount) liveCount = (await readdir(path.join(CURRENT, 'dist', 'blog'), { withFileTypes: true }).catch(() => [])).filter(d => d.isDirectory() && d.name !== 'page' && existsSync(path.join(CURRENT, 'dist', 'blog', d.name, 'index.html'))).length;
  log('live posts before rebuild', liveCount);
  const build = await buildRelease(src, list, { minPosts: liveCount });
  const { rel, prev } = await promote(build);
  if (!(await health('', ''))) { if (prev) await swapTo(path.resolve(BASE, prev)); throw new Error('new release does not answer; previous release restored'); }
  await status({ state: 'rebuilt', release: path.basename(rel) });
  await prune();
  log('rebuilt', rel);
  console.log(`RELEASE ${rel}`);
}

const [cmd, ...args] = process.argv.slice(2);
let locked = await lock();
for (let i = 0; !locked && cmd === 'rebuild' && i < 120; i++) { await new Promise(r => setTimeout(r, 5000)); locked = await lock(); }
if (!locked) { log('another publisher is running'); process.exit(cmd === 'rebuild' ? 1 : 0); }
try {
  if (cmd === 'run') await cmdRun();
  else if (cmd === 'check') await cmdRun({ dry: true });
  else if (cmd === 'rebuild') await cmdRebuild(args[args.indexOf('--src') + 1]);
  else { console.error('usage: publisher.mjs run | check | rebuild --src DIR'); process.exitCode = 1; }
} catch (e) { log('ERROR', e.message); await status({ state: 'error', reason: String(e.message).slice(0, 500) }).catch(() => {}); process.exitCode = 1; }
finally { await unlock(); }
