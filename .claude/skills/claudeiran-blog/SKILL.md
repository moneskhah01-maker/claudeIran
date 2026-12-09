---
name: claudeiran-blog
description: Research, write, illustrate, check and publish ONE new Persian article on the claudeiran.com blog twice a week (Saturday and Wednesday), and on Monday refreshes up to two existing pages that Search Console shows in striking distance. Picks the topic from real demand (Search Console, Google Trends Iran, Google Autocomplete gl=ir/hl=fa, fresh Claude news), writes it in the house style with a strong hook and full on-page SEO, renders its cover with tools/covers.mjs, passes tools/blog/check.mjs and the strict build, then commits, deploys and requests indexing. Use when a scheduled run or the owner asks for a ClaudeIran blog post, the ClaudeIran content calendar, or the blog's keyword research. Not for mouneskhah.com or arc360.agency (the seo-engine skill), and never for editing what an existing post says.
---

# ClaudeIran blog engine

One run = one new article on https://claudeiran.com/blog/, from research to a verified live page.
The site is the repo `moneskhah01-maker/claudeIran` (Vite static site, Persian, RTL). Working copy for
runs: `E:\VeeJay\claudeIran-blog` on the owner's main PC (a git worktree of `E:\VeeJay\claudeIran`; never
touch the main clone's uncommitted work). On another machine the worktree is `D:\webpages\claudeIran-blog`.
The main PC runs this engine unattended (scheduled task `claudeiran-blog`, 11:30 Tehran) and is the only
place that can deploy; a run elsewhere ends at READY_NOT_DEPLOYED and the next main-PC run deploys it.

Read before writing anything:
- `docs/seo/article-format.md` — frontmatter, body format, honesty rules (binding)
- `docs/seo/keyword-strategy.md` — topic hub, clusters, **excluded keywords** (binding)
- `references/research.md` — where the data comes from and how to score topics
- `references/seo-and-hooks.md` — the hook, on-page SEO, internal links, cover motif
- `references/publish.md` — build, commit, deploy, verify, index, log
- `docs/seo/blog-engine/content-calendar-2026-12.md` — today's planned topic, the audience-psychology
  table and the refresh routine (binding plan; re-check its evidence before writing)
- `docs/seo/gozaresh-seo-2026-12-08.html` §4 and §7 — keyword map (one primary keyword per page) and
  the title/meta standard
- `docs/seo/blog-engine/backlog.md` and the last 10 lines of `docs/seo/blog-engine/log.md`

## Cadence (revised 2026-12-09, owner request + SEO audit)

**Saturday and Wednesday (11:30 Tehran on the main PC): one new article each. Monday: refresh day, no new article.**
Max 2 scheduled new posts per rolling 7 days, max 1 per 24 h. Saturday is the "reach" slot (BV 3 allowed:
the Claude Code ecosystem, which has the largest demand in Iran); Wednesday is the "value" slot (BV >= 4:
building, integrating and budgeting with the Claude API). Why fewer new posts than before: 16 posts in the
first 16 days, flat site impressions, no backlinks yet and the pre-announced December core update, so depth
per page now matters more than count (content-calendar-2026-12.md §1, which also holds the stop rule).
Saturday opens the Iranian work week and Wednesday is the last full working day; no runs Thursday/Friday.
Extra posts the owner asks for directly are outside these limits.

**One run per slot:** before anything else, `git fetch` and read the last lines of `log.md` on `origin/main`.
If a new post was already PUBLISHED or READY_NOT_DEPLOYED in the last 24 h, or a REFRESHED or SKIPPED line
for today exists, stop with `SKIPPED slot already filled` (other runs of this engine may exist; log that
line only if none exists for today). If an earlier post is READY_NOT_DEPLOYED and this machine can deploy,
deploy it first, verify it live and request its indexing.

A run that starts late (PC was off) still runs that day if it is before 20:00 Tehran; otherwise it logs
`SKIPPED late` and the next slot takes over. Never publish two posts to catch up.

**Monday refresh mode** (content-calendar-2026-12.md §4): pick up to two URLs at position 4–30, or with
impressions and no clicks (GSC, 28 days); compare each with its live SERP; add what the reader is missing
(a direct answer, a missing section, a table, a code sample, an FAQ, internal links); keep the slug and the
primary keyword; change `updated` only for a real content change; run the same gates; publish; request
indexing; log `REFRESHED <slug> — <what was added and why>`.

## The run

0. **Preflight.** `cd E:\VeeJay\claudeIran-blog` (or `D:\webpages\claudeIran-blog` elsewhere); `git status` must be clean (otherwise stop:
   `BLOCKED dirty worktree`). `git fetch` and `git switch -C blog/<date> origin/main`. `npm ci` if
   `node_modules` is missing. Check the 7-day/24-h limits against `log.md`.
1. **Research** (references/research.md): Search Console (last 28 days), Autocomplete (`node
   tools/blog/suggest.mjs --expand …`), Google Trends Iran, Claude news since the last run, and a
   SERP check of the top 3 candidates. Write the evidence to `docs/seo/blog-engine/research/<date>.md`.
2. **Choose.** Start from today's row in content-calendar-2026-12.md and keep it if its evidence still
   holds (re-check Autocomplete and the live SERP today); otherwise use the calendar's alternatives.
   Choose for targeted traffic, not raw volume: rate each candidate's business value (BV, who is
   searching: API builders 5 … download/navigational 1; research.md §7), drop BV < 3, keep the weekly
   mix (the Wednesday post has BV ≥ 4), pick a high-yield real-query primary keyword (§8), then take the
   highest `2×BV + demand + (6 − difficulty) + freshness`. Trending Claude news (new model,
   feature, product) that fits the hub gets +2 freshness. If the top pick fails a gate, take the next;
   after three failures stop with `BLOCKED` and the reasons. Never pick an excluded intent, a topic an
   existing post already targets (cannibalization), or a claim you cannot source from official docs.
3. **Brief** (in the research file): primary keyword, 4–7 secondaries from real suggestions, search
   intent, reader, the gap competitors leave, H2 outline (5–9), the hook idea, 3+ internal links,
   official sources to cite, cluster, slug, BV and the intent class of each keyword, and the
   conversion link (which product page, where in the article, why it helps that reader).
4. **Write** `content/blog/<slug>.md` exactly in the house format: Persian, technical, calm, precise,
   1,800–3,000 words, real code where it helps, an independence + "آخرین بازبینی" note with today's
   Jalali date and official links, FAQ (3–5) at the end. Hook rules in references/seo-and-hooks.md.
   Read 2 existing posts first and match their voice; reread your draft once as a sceptical senior
   developer and cut every sentence that does not teach something.
5. **Link.** 3+ internal links out (pillar `/blog/claude-api/` when relevant, sibling posts,
   `/services/` or `/#early-access` where natural). Add **one** contextual back-link sentence in 1–2
   related older posts — the only change allowed to published posts; do not touch their `updated`
   date, wording, or anything else.
6. **Cover.** Add a new motif `'<slug>': { word: [...], html: \`...\` }` to `M` in `tools/covers.mjs`
   (built from product UI language: code, chips, terminals, meters; no AI imagery, no logos you do
   not own) and run `node tools/covers.mjs <slug>`. Open `public/img/blog/<slug>.webp` and
   `public/og/<slug>.jpg` and look at them; fix overflow or clipped text before going on.
7. **Gates.** `node tools/blog/check.mjs <slug>` must have no FAIL; fix every WARN you can.
   Then `BLOG_STRICT=1 npm run build` must pass and list the new post. Serve `dist/` (`node
   server.mjs 5230`) and confirm the article, its cover, FAQ and the blog index render.
8. **Publish** (references/publish.md): commit, merge to main, push, deploy, verify live, request
   indexing in Search Console, append to `log.md`, update `backlog.md`.

## Hard rules

- New-post runs are create-only. Monday refresh runs may extend existing posts as described in
  Cadence (never remove correct content, never change slugs or primary keywords). Never change site
  design, templates or other pages. Allowed paths: `content/blog/<new>.md`, `public/img/blog/<new>*`, `public/og/<new>.jpg`,
  the new motif in `tools/covers.mjs`, one back-link sentence in ≤2 older posts, `docs/seo/blog-engine/**`.
- Honesty rules of `docs/seo/article-format.md` are absolute: no prices, no invented stats, quotes,
  customers or dates; no "Claude in Iran", VPN, account buying or bypassing regional limits;
  ClaudeIran is independent, pre-launch and not affiliated with Anthropic.
- Facts about Claude come from official sources read **in this run** (docs/platform/code.claude.com,
  anthropic.com, support.claude.com). If a detail cannot be verified, write it generally or leave it out.
- Brand separation: this engine never writes for mouneskhah.com or arc360, and their data never
  feeds this one.
- Never commit secrets; never print SSH config contents or host names in logs or reports.

## Report (end of every run, also the last line of log.md)

`PUBLISHED <slug> — <url>` · or `READY_NOT_DEPLOYED <slug>` (committed and pushed, server
unreachable) · or `BLOCKED <reason>` · or `SKIPPED <reason>`; plus: primary keyword, BV, why this topic
(the evidence in one line), gates result, word count, links added, and anything the owner must do.
