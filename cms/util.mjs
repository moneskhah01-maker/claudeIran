// Small shared helpers for the CMS: atomic JSON files, a per-key async lock, ids and Tehran time.
import { readFile, writeFile, rename, mkdir, appendFile, rmdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import path from 'node:path';

export const sha256 = s => createHash('sha256').update(s).digest('hex');
export const newId = (bytes = 9) => randomBytes(bytes).toString('base64url');
export const nowIso = () => new Date().toISOString();

const chains = new Map();
// Runs fn after every earlier call with the same key finished (one writer per file).
export function withLock(key, fn) {
  const prev = chains.get(key) || Promise.resolve();
  const next = prev.then(fn, fn);
  chains.set(key, next.catch(() => {}));
  return next;
}

// A lock that also works between processes (mkdir is atomic). Stale after 30 s.
export async function withFileLock(file, fn) {
  const dir = `${file}.lock`;
  await mkdir(path.dirname(file), { recursive: true });
  for (let i = 0; ; i++) {
    try { await mkdir(dir); break; }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      try { const s = await stat(dir); if (Date.now() - s.mtimeMs > 30e3) { await rmdir(dir).catch(() => {}); continue; } } catch {}
      if (i > 400) throw new Error(`lock timeout: ${path.basename(file)}`);
      await new Promise(r => setTimeout(r, 25));
    }
  }
  try { return await fn(); } finally { await rmdir(dir).catch(() => {}); }
}

export async function readJsonFile(file, fallback) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return structuredClone(fallback); throw e; }
}

// Write to a temp file in the same folder, then rename: readers never see half a file.
export async function writeJsonFile(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${newId(4)}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 1), { mode: 0o640 });
  await rename(tmp, file);
}

export async function writeFileAtomic(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${newId(4)}.tmp`;
  await writeFile(tmp, data, { mode: 0o640 });
  await rename(tmp, file);
}

export const appendLine = async (file, obj) => { await mkdir(path.dirname(file), { recursive: true }); await appendFile(file, JSON.stringify(obj) + '\n', { mode: 0o640 }); };
export const exists = existsSync;

/* ---------- Tehran time ---------- */
export const TZ = 'Asia/Tehran';
const parts = (d, opts) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', ...opts }).formatToParts(d).map(p => [p.type, p.value]));

// Wall-clock parts of an instant in Tehran.
export function tehranParts(d = new Date()) {
  const p = parts(d, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' });
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, weekday: p.weekday };
}
export const tehranDate = (d = new Date()) => { const p = tehranParts(d); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };

// The UTC instant of a Tehran wall-clock time (uses the tz database, so any future offset change is honoured).
export function tehranToUtc(y, m, d, h, min) {
  let guess = Date.UTC(y, m - 1, d, h, min) - 3.5 * 3600e3;
  for (let i = 0; i < 3; i++) {
    const p = tehranParts(new Date(guess));
    const diff = Date.UTC(y, m - 1, d, h, min) - Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    if (!diff) break;
    guess += diff;
  }
  return new Date(guess);
}

export const jalali = iso => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: 'long', day: 'numeric', timeZone: TZ }).format(new Date(iso));
