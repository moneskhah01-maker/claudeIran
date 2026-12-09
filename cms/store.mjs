// File storage of the CMS. Everything lives under CMS_DATA (production: /var/lib/claudeiran/cms):
//   users.json, sessions.json, tokens.json, settings.json, audit.jsonl
//   posts/<id>/meta.json, posts/<id>/rev/<n>.md, posts/<id>/assets/{cover.webp,cover-800.webp,og.jpg}
// Writes are atomic (temp file + rename) and serialised per file.
import { readdir, readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { readJsonFile, writeJsonFile, writeFileAtomic, appendLine, withLock, withFileLock, nowIso, newId, exists } from './util.mjs';

export function createStore(dir) {
  const f = name => path.join(dir, name);
  const postDir = id => { if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) throw Object.assign(new Error('bad id'), { code: 404 }); return path.join(dir, 'posts', id); };
  const json = (name, fallback) => ({
    read: () => readJsonFile(f(name), fallback),
    update: fn => withLock(name, () => withFileLock(f(name), async () => { const v = await readJsonFile(f(name), fallback); const out = await fn(v); await writeJsonFile(f(name), out ?? v); return out ?? v; })),
  });

  const store = {
    dir,
    users: json('users.json', []),
    sessions: json('sessions.json', {}),
    tokens: json('tokens.json', []),
    settings: json('settings.json', { paused: false }),
    audit: (entry) => appendLine(f('audit.jsonl'), { at: nowIso(), ...entry }),
    async readAudit(limit = 300) {
      try { const lines = (await readFile(f('audit.jsonl'), 'utf8')).trim().split('\n'); return lines.slice(-limit).reverse().map(l => JSON.parse(l)); }
      catch (e) { if (e.code === 'ENOENT') return []; throw e; }
    },

    async listPosts() {
      let ids = [];
      try { ids = await readdir(path.join(dir, 'posts')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
      const out = [];
      for (const id of ids) { try { out.push(await readJsonFile(path.join(postDir(id), 'meta.json'), null)); } catch { /* skip a broken folder */ } }
      return out.filter(Boolean);
    },
    getPost: id => readJsonFile(path.join(postDir(id), 'meta.json'), null),
    // fn(meta) returns the new meta; runs under the post's lock so two edits never interleave
    updatePost: (id, fn) => withLock(`post:${id}`, () => withFileLock(path.join(postDir(id), 'meta.json'), async () => {
      const file = path.join(postDir(id), 'meta.json');
      const meta = await readJsonFile(file, null);
      if (!meta) throw Object.assign(new Error('not found'), { code: 404 });
      const out = await fn(meta);
      out.updatedAt = nowIso();
      await writeJsonFile(file, out);
      return out;
    })),
    async createPost(meta) {
      const id = newId(9);
      await mkdir(path.join(postDir(id), 'rev'), { recursive: true });
      const full = { id, createdAt: nowIso(), updatedAt: nowIso(), rev: 0, liveRev: 0, approvals: [], history: [], comments: [], checklist: {}, ...meta };
      await writeJsonFile(path.join(postDir(id), 'meta.json'), full);
      return full;
    },
    readRev: (id, n) => readFile(path.join(postDir(id), 'rev', `${Number(n)}.md`), 'utf8'),
    writeRev: (id, n, md) => writeFileAtomic(path.join(postDir(id), 'rev', `${Number(n)}.md`), md),
    assetPath(id, name) {
      if (!ASSETS[name]) throw Object.assign(new Error('bad asset'), { code: 404 });
      return path.join(postDir(id), 'assets', name);
    },
    writeAsset: (id, name, buf) => writeFileAtomic(store.assetPath(id, name), buf),
    // the images that are live on the site (copied by the publisher when a post goes live)
    liveAssetPath(id, name) { if (!ASSETS[name]) throw Object.assign(new Error('bad asset'), { code: 404 }); return path.join(postDir(id), 'live-assets', name); },
    hasAsset: (id, name) => exists(store.assetPath(id, name)),
  };
  return store;
}

// The three images every post needs, with the exact format and size the site uses.
export const ASSETS = {
  'cover.webp': { type: 'webp', w: 1600, h: 900, max: 1.5e6, public: slug => `public/img/blog/${slug}.webp` },
  'cover-800.webp': { type: 'webp', w: 800, h: 450, max: 600e3, public: slug => `public/img/blog/${slug}-800.webp` },
  'og.jpg': { type: 'jpeg', w: 1200, h: 630, max: 1.5e6, public: slug => `public/og/${slug}.jpg` },
};

// Reads the real format and pixel size from the file header (no image library on the web server).
export function imageInfo(buf) {
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { type: 'webp', w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (kind === 'VP8 ') return { type: 'webp', w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return { type: 'webp', w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
    return null;
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { type: 'jpeg', h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}
export function checkAsset(name, buf) {
  const spec = ASSETS[name];
  if (!spec) return 'نام فایل نامعتبر است';
  if (!buf?.length || buf.length > spec.max) return `حجم ${name} مجاز نیست`;
  const info = imageInfo(buf);
  if (!info || info.type !== spec.type) return `${name} باید ${spec.type.toUpperCase()} باشد`;
  if (info.w !== spec.w || info.h !== spec.h) return `${name} باید ${spec.w}×${spec.h} باشد (این فایل ${info.w}×${info.h} است)`;
  return '';
}
