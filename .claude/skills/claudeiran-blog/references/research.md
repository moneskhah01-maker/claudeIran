# Research and topic choice

Everything here is evidence for one decision: which single article to write today. Record what you
saw, with dates, in `docs/seo/blog-engine/research/<YYYY-MM-DD>.md`. Never invent a number; when a
source is unavailable, write "unavailable: <why>" and decide on the rest.

## 0. Audience psychology (read before choosing the primary keyword)

The table in `docs/seo/blog-engine/content-calendar-2026-12.md` §2 is binding. Iranian developers type
tool names in Latin script (Trends IR, 90 days to 2026-12-09: «claude code» 36 vs «کلود کد» 2), so
titles and slugs lead with the English term. The query modifier tells the reader's stage and decides
the article's shape: «چیست» = learning, «نصب / vscode / با پایتون» = acting, «vs / یا» = choosing, an
error string = stuck and in a hurry (answer and diagnosis table first). Free / buy / cheap modifiers
are excluded intents.

## 1. Google Search Console (strongest signal: our own queries)

Use Claude in Chrome (the owner's signed-in Chrome). The property belongs to `moneskhah01@gmail.com`,
which is the SECOND signed-in Google account in that Chrome (the default account has no access): use the
`https://search.google.com/u/1/search-console/...` form of the URL below. Open
`https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain:claudeiran.com&num_of_days=28`
(if that property does not exist, use `resource_id=https%3A%2F%2Fclaudeiran.com%2F`). Read the Queries
and Pages tables with get_page_text. Look for:
- **striking distance**: queries at position 8–30 with impressions that no post targets → new post or
  a section in a new post;
- queries whose page is the home page or `/services/` but whose intent is informational → a post;
- rising impressions week over week on a topic → write the deeper follow-up.
Read-only: never change settings, never add users, never submit anything except "Request indexing"
for the new URL in the publish step. If Chrome is not connected or the account is signed out, mark
GSC unavailable and continue.

## 2. Google Analytics

Not installed on claudeiran.com as of 2026-12-05 (no gtag/GA4 in `index.html`). If a GA4 tag appears
later, read Reports → Engagement → Landing page for /blog/ pages (engaged sessions, average engagement
time): topics whose posts hold readers longest get the next follow-up; posts with high entrances and
low engagement get a note in backlog.md for the owner (never rewrite them yourself).

## 3. Google Autocomplete (Iran, Persian)

`node tools/blog/suggest.mjs --expand "<seed>" …` (gl=ir, hl=fa; excluded intents are dropped
automatically). Seeds: the hub terms (`claude`, `کلود`, `کلاد`, `claude code`, `claude api`,
`هوش مصنوعی`, `ایجنت هوش مصنوعی`, `mcp`, `پرامپت`) plus the candidate's own head term. A suggestion
proves people search the phrase, not how often. Use real suggestions verbatim as secondary keywords.

## 4. Google Trends (Iran, relative interest only)

In Chrome open `https://trends.google.com/trends/explore?geo=IR&date=today%203-m&q=<a>,<b>,<c>` with
up to 5 candidate terms; note which rises, which is flat, and the related "Rising" queries. Trends gives
relative interest, never volume: say "higher than", never a number of searches.

## 5. Fresh Claude news (the trend hook)

Since the last run date in log.md: `https://www.anthropic.com/news`, the release notes at
`https://docs.claude.com/en/release-notes/overview` (and platform/API notes), and a WebSearch for
"Claude" news of the last 7 days. A new model, feature or product that Iranian developers will search
in Persian is a strong candidate if no Persian page explains it well yet. Write only what the official
announcement or docs say.

## 6. SERP check (top 3 candidates)

WebSearch (extended mode for Persian queries) for the primary keyword. Note who ranks, their date,
depth and what they miss (no code, outdated models, sales pages, machine translation). The gap you can
fill honestly is the article's angle. WebSearch is a US index: its results only approximate Google
Iran — say so in the research file.

## 7. Targeted traffic first: business value (owner rule, 2026-12-05)

Traffic only counts if the searcher could become a ClaudeIran user: a developer, product team or
business that builds with the Claude API (keys, cost, integration, models, team control). Volume from
people who just want to download or chat with Claude does not convert and does not justify a post.
Rate every candidate's **business value (BV, 1–5)** from the searcher's intent:

| BV | searcher | examples |
|---|---|---|
| 5 | building or budgeting with the API now | هزینهٔ API، توکن، کلید API، اتصال Claude API به پایتون/Node، خطای 429، مهاجرت از OpenAI، API برای تیم |
| 4 | developer evaluating or integrating Claude | tool use، MCP، استریم، خروجی JSON، RAG با Claude، ساخت چت‌بات با Claude API، انتخاب مدل برای پروژه |
| 3 | developer using Claude tools, one step from the API | Claude Code، Skills، Claude Desktop + MCP، ایجنت، پرامپت‌نویسی فنی |
| 2 | general / consumer curiosity | کلود چیست، مقایسهٔ چت‌بات‌ها برای کاربر عادی |
| 1 | navigational or download | claude download، کلود وب، ورود به Claude |

**Gate: BV ≥ 3.** **Weekly mix:** the Wednesday post must have BV ≥ 4; the Saturday post may be one BV 3
"reach" post (a trend topic that brings developers into the hub). Check log.md for this week's mix.
Within a BV-3 topic, aim the angle at the API/team use (e.g. "Claude Desktop + MCP for teams", not
"download Claude Desktop"), and choose the primary keyword with the strongest work intent among real
suggestions; navigational variants (download, وب, ورود) never become the primary keyword.

## 8. High-yield keyword choice

A high-yield primary keyword is a **real query** (seen in GSC, Autocomplete or Trends this run) that
combines (a) BV ≥ 3, (b) demonstrable demand, and (c) a SERP a new domain can win (Persian results thin,
outdated, sales pages or English-only). Prefer, in order:
1. GSC striking distance: queries at position 8–30 with impressions → a dedicated post can lift them fast;
2. head term + work modifier with Autocomplete proof: «… با پایتون»، «… مثال»، «آموزش …»، «هزینهٔ …»،
   «تفاوت … و …»، «… برای برنامه‌نویسی»، «خطای …»;
3. trending Claude news phrased as developers search it (+freshness).
Build a keyword cluster per post: 1 primary + 4–7 secondaries + 3–5 question forms (they become H2s
and FAQ). Record in the research file the intent class of each keyword and why the primary has the
best demand × BV × rankability trade-off.

## 9. Scoring (1–5 each, all estimates)

`priority = 2×BV + demand + (6 − difficulty) + freshness`
- BV: section 7 (counted twice: targeted traffic matters more than raw volume)
- demand: GSC impressions > Trends rising > several Autocomplete hits > one hit
- difficulty: strong Persian pages that already answer it well (5) … only English results (1)
- freshness: +2 when tied to Claude news from the last 14 days, else 0

Drop a candidate that: has BV < 3; matches an excluded keyword; duplicates an existing post's primary
keyword or its main question (check `content/blog/*.md` keywords); needs prices or unverifiable claims
to be useful; or would break the weekly mix.

## 10. Conversion path (every post)

The reader must have a next step toward the product where their problem meets it: at least one
contextual body link to `/#early-access`, `/services/` or the matching `/services/skills/<role>/` page
(check.mjs fails without one), written as help, not an ad («اگر تیمتان کلید جدا و سقف هزینه برای هر
پروژه می‌خواهد، …»). The template adds the closing CTA band; do not add more than two product links.

Keep the top 3 runners-up in `docs/seo/blog-engine/backlog.md` (topic, primary keyword, score, the
one-line evidence, date). Re-score the backlog each run; evidence older than 30 days must be re-checked.
