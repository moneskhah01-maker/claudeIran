// Passwords (scrypt), TOTP two-factor codes (RFC 6238), encrypted secrets, sessions and rate limits.
// Only node:crypto; no third-party code handles a secret.
import { scrypt, randomBytes, timingSafeEqual, createHmac, createCipheriv, createDecipheriv } from 'node:crypto';
import { sha256 } from './util.mjs';

/* ---------- passwords ---------- */
const SCRYPT = { N: 2 ** 16, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };
let running = 0; const waiting = [];
async function slot() {
  if (running < 2) { running++; return; }
  if (waiting.length >= 20) throw Object.assign(new Error('سرور شلوغ است؛ چند لحظهٔ دیگر دوباره امتحان کنید'), { code: 503 });
  await new Promise(r => waiting.push(r)); running++;
}
function release() { running--; const next = waiting.shift(); if (next) next(); }
const scryptAsync = (pw, salt, len, o) => new Promise((res, rej) => scrypt(pw, salt, len, o, (e, k) => (e ? rej(e) : res(k))));

export const PASSWORD_MIN = 12;
export async function hashPassword(password) {
  if (String(password).length < PASSWORD_MIN) throw Object.assign(new Error('password too short'), { code: 400 });
  await slot();
  try {
    const salt = randomBytes(16);
    const key = await scryptAsync(String(password).normalize('NFC'), salt, 64, SCRYPT);
    return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
  } finally { release(); }
}
// Always runs one scrypt, also for unknown users, so timing does not reveal which accounts exist.
const DUMMY = `scrypt$${SCRYPT.N}$8$1$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(64).toString('base64')}`;
export async function verifyPassword(password, stored) {
  const [alg, N, r, p, salt, key] = String(stored || DUMMY).split('$');
  if (alg !== 'scrypt') return false;
  await slot();
  try {
    const want = Buffer.from(key, 'base64');
    const got = await scryptAsync(String(password).normalize('NFC'), Buffer.from(salt, 'base64'), want.length, { N: +N, r: +r, p: +p, maxmem: SCRYPT.maxmem });
    return stored ? timingSafeEqual(want, got) : false;
  } finally { release(); }
}

/* ---------- TOTP ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf) {
  let bits = 0, value = 0, out = '';
  for (const b of buf) { value = (value << 8) | b; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function unbase32(s) {
  let bits = 0, value = 0; const out = [];
  for (const c of String(s).toUpperCase().replace(/[\s=]/g, '')) { const i = B32.indexOf(c); if (i < 0) throw new Error('bad base32'); value = (value << 5) | i; bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
export const newTotpSecret = () => base32(randomBytes(20));
export function totp(secretB32, step) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', unbase32(secretB32)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
export const totpStep = (t = Date.now()) => Math.floor(t / 30000);
// Returns the matching step (±1 window) or -1. Steps at or before lastStep are refused (no replay).
export function checkTotp(secretB32, code, lastStep = -1, t = Date.now()) {
  const c = String(code ?? '').replace(/\D/g, '');
  if (c.length !== 6) return -1;
  const now = totpStep(t);
  for (const s of [now - 1, now, now + 1]) {
    if (s <= lastStep) continue;
    if (timingSafeEqual(Buffer.from(totp(secretB32, s)), Buffer.from(c))) return s;
  }
  return -1;
}
export const otpauthUri = (label, secret) => `otpauth://totp/${encodeURIComponent('کلاود ایران')}:${encodeURIComponent(label)}?secret=${secret}&issuer=${encodeURIComponent('ClaudeIran')}&algorithm=SHA1&digits=6&period=30`;

/* ---------- secrets at rest ---------- */
function masterKey() {
  const k = Buffer.from(process.env.CMS_SECRET_KEY || '', 'base64');
  if (k.length !== 32) throw new Error('CMS_SECRET_KEY must be 32 bytes in base64');
  return k;
}
export function seal(text) {
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', masterKey(), iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return `v1.${iv.toString('base64')}.${c.getAuthTag().toString('base64')}.${enc.toString('base64')}`;
}
export function unseal(sealed) {
  const [v, iv, tag, enc] = String(sealed).split('.');
  if (v !== 'v1') throw new Error('bad sealed value');
  const d = createDecipheriv('aes-256-gcm', masterKey(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
}

/* ---------- recovery codes and tokens ---------- */
export const newRecoveryCodes = () => Array.from({ length: 10 }, () => randomBytes(5).toString('hex').replace(/(.{5})/, '$1-'));
export const hashCode = c => sha256(String(c).toLowerCase().replace(/[^a-f0-9]/g, ''));
export const newToken = (prefix) => `${prefix}_${randomBytes(32).toString('base64url')}`;
export const tokenHash = t => sha256(String(t));
export function safeEqualHex(a, b) {
  const x = Buffer.from(String(a), 'hex'), y = Buffer.from(String(b), 'hex');
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

/* ---------- rate limits (bounded) ---------- */
export function limiter({ max, windowMs, cap = 5000 }) {
  const hits = new Map();
  return {
    blocked(key, t = Date.now()) { const a = (hits.get(key) || []).filter(x => t - x < windowMs); hits.set(key, a); return a.length >= max; },
    hit(key, t = Date.now()) {
      const a = (hits.get(key) || []).filter(x => t - x < windowMs); a.push(t); hits.set(key, a);
      if (hits.size > cap) hits.delete(hits.keys().next().value);
    },
    reset(key) { hits.delete(key); },
  };
}
