// Google Autocomplete for the Iranian Persian-language market (gl=ir, hl=fa).
//   node tools/blog/suggest.mjs "claude code" "ایجنت هوش مصنوعی"        → suggestions per seed
//   node tools/blog/suggest.mjs --expand "کلود کد"                      → also seed + "چیست/چطور/…" and a–z
//   node tools/blog/suggest.mjs --json …                                → JSON instead of text
// Autocomplete only proves that a phrase is searched, never how much. Excluded intents
// (docs/seo/keyword-strategy.md, "کلیدواژه‌های حذف‌شده") are dropped and counted, never printed.
const args = process.argv.slice(2);
const expand = args.includes('--expand');
const asJson = args.includes('--json');
const seeds = args.filter(a => !a.startsWith('--'));
if (!seeds.length) { console.error('usage: node tools/blog/suggest.mjs [--expand] [--json] <seed> [seed…]'); process.exit(1); }

const EXCLUDE = /خرید|اکانت|اشتراک|رایگان|نامحدود|کرک|ارزان|فیلترشکن|vpn|پروکسی|proxy|تحریم|دور زدن|شماره مجازی|در ایران|از ایران|free|crack|account|buy|purchase/i;
const FA_MODS = ['چیست', 'چطور', 'آموزش', 'تفاوت', 'یا', 'برای', 'با', 'نصب', 'مثال', 'کاربرد'];
const LATIN = 'abcdefghijklmnopqrstuvwxyz'.split('');

async function suggest(q) {
  const u = `https://suggestqueries.google.com/complete/search?client=firefox&hl=fa&gl=ir&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error(`${r.status} for "${q}"`);
  const [, list] = JSON.parse(new TextDecoder('utf-8').decode(await r.arrayBuffer()));
  return list;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const out = {};
let excluded = 0;
for (const seed of seeds) {
  const queries = [seed, ...(expand ? [...FA_MODS.map(m => `${seed} ${m}`), ...LATIN.map(c => `${seed} ${c}`)] : [])];
  const found = new Set();
  for (const q of queries) {
    try { for (const s of await suggest(q)) { if (EXCLUDE.test(s)) excluded++; else found.add(s); } }
    catch (e) { console.error(`skip: ${e.message}`); }
    await sleep(250);
  }
  out[seed] = [...found];
}
if (asJson) console.log(JSON.stringify({ date: new Date().toISOString().slice(0, 10), gl: 'ir', hl: 'fa', excluded, suggestions: out }, null, 1));
else {
  for (const [seed, list] of Object.entries(out)) console.log(`\n# ${seed} (${list.length})\n${list.map(s => `- ${s}`).join('\n')}`);
  console.log(`\n(${excluded} suggestion(s) dropped as excluded intent)`);
}
