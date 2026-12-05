# Research and topic choice

Everything here is evidence for one decision: which single article to write today. Record what you
saw, with dates, in `docs/seo/blog-engine/research/<YYYY-MM-DD>.md`. Never invent a number; when a
source is unavailable, write "unavailable: <why>" and decide on the rest.

## 1. Google Search Console (strongest signal: our own queries)

Use Claude in Chrome (the owner's signed-in Chrome). Open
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

## 7. Scoring (1–5 each, all estimates)

`priority = demand + fit + (6 − difficulty) + freshness`
- demand: GSC impressions > Trends rising > several Autocomplete hits > one hit
- fit: how directly it serves "Claude API for developers and teams" and links to the product pages
- difficulty: strong Persian pages that already answer it well (5) … only English results (1)
- freshness: +2 when tied to Claude news from the last 14 days, else 0

Drop a candidate that: matches an excluded keyword; duplicates an existing post's primary keyword or
its main question (check `content/blog/*.md` keywords); needs prices or unverifiable claims to be
useful; or is consumer chat advice with no developer/team angle.

Keep the top 3 runners-up in `docs/seo/blog-engine/backlog.md` (topic, primary keyword, score, the
one-line evidence, date). Re-score the backlog each run; evidence older than 30 days must be re-checked.
