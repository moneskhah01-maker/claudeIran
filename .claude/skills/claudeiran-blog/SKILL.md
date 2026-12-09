---
name: claudeiran-blog
description: Research, write, illustrate, fact-check and QUEUE ONE new Persian article for the claudeiran.com blog in the content panel (admin.claudeiran.com), which publishes it itself on its Saturday/Wednesday slot. Picks the topic from real demand (Search Console, Google Trends Iran, Google Autocomplete gl=ir/hl=fa, fresh Claude news), writes it in the house style with a strong hook and full on-page SEO, renders its cover with tools/covers.mjs, passes tools/blog/check.mjs, gets an independent fact-check, then sends it to the panel through the GitHub mailbox. Never deploys and never edits content/blog directly. Use when a scheduled run or the owner asks for a ClaudeIran blog post, the ClaudeIran content calendar, or the blog's keyword research. Not for mouneskhah.com or arc360.agency (the seo-engine skill), and never for editing what an existing post says.
---

# ClaudeIran blog engine

One run = one new article in the content panel's queue, from research to a scheduled, fact-checked post.

**Since 2026-12-09 the content panel publishes** (https://admin.claudeiran.com, code in `cms/`). The panel
holds the queue, checks every gate again, auto-approves engine posts that carry an independent
fact-check (owner's autopilot switch), schedules them on Sat/Wed 11:30, builds the site on the server,
adds back-links in older posts when the new one goes live, and holds any post whose facts are older
than 21 days on publish day. A cloud task re-verifies the next 10 days of the queue on Mon and Thu.
So this engine **never** commits posts to `content/blog`, never deploys, never edits live posts, and never
pushes drafts to the public repo (unpublished text in a public repo would be indexed before the site).
The 20-article plan is `docs/seo/blog-engine/plan-20-2026-12.md`; its queue runs to 2027-02-17.
The site is the repo `moneskhah01-maker/claudeIran` (Vite static site, Persian, RTL). Working copy for
runs: `E:\VeeJay\claudeIran-blog` on the owner's main PC (a git worktree of `E:\VeeJay\claudeIran`; never
touch the main clone's uncommitted work). On another machine the worktree is `D:\webpages\claudeIran-blog`.
Any machine with GitHub access to the private mailbox repo `moneskhah01-maker/claudeiran-queue` can
queue a post (references/publish.md); the server reads the mailbox every hour.

Read before writing anything:
- `docs/seo/article-format.md` — frontmatter, body format, honesty rules (binding)
- `docs/seo/keyword-strategy.md` — topic hub, clusters, **excluded keywords** (binding)
- `references/research.md` — where the data comes from and how to score topics
- `references/seo-and-hooks.md` — the hook, on-page SEO, internal links, cover motif
- `references/publish.md` — fact-check, send to the panel through the mailbox, confirm, log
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

**Queue first:** before anything else, pull the mailbox repo and read `outbox/queue.json` (the next
14 days) and `docs/seo/blog-engine/plan-20-2026-12.json` (the long plan). The panel already owns the
calendar: if the queue holds new posts for the next 4 weeks, stop with `SKIPPED queue full`. Otherwise write
the next planned topic (or the best new one, step 2) and let the panel give it the first free slot.
**One run per day:** if `log.md` on `origin/main` already has a QUEUED or SKIPPED line for today, stop.

A run that starts late (PC was off) still runs that day if it is before 20:00 Tehran; otherwise it logs
`SKIPPED late` and the next slot takes over. Never publish two posts to catch up.

**Monday refresh mode** (content-calendar-2026-12.md §4): pick up to two URLs at position 4–30, or with
impressions and no clicks (GSC, 28 days); compare each with its live SERP and write what the reader is
missing (a direct answer, a section, a table, a code sample, an FAQ, internal links) into
`docs/seo/blog-engine/refresh/<date>.md` for the owner. A refresh of a live post is made by a person in
the panel («به‌روزرسانی مقالهٔ منتشرشده»): the engine never edits a live post. Log `REFRESH-PROPOSED <slugs>`.

## The run

0. **Preflight.** `cd E:\VeeJay\claudeIran-blog` (or `D:\webpages\claudeIran-blog` elsewhere); `git status` must be clean (otherwise stop:
   `BLOCKED dirty worktree`). `git fetch` and `git switch -C blog/<date> origin/main`. `npm ci` if
   `node_modules` is missing. Read the queue (Cadence, "Queue first").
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
4. **Write** `drafts/<slug>/post.md` (local only, never committed) exactly in the house format: Persian, technical, calm, precise,
   1,800–3,000 words, real code where it helps, an independence + "آخرین بازبینی" note with today's
   Jalali date and official links, FAQ (3–5) at the end. Hook rules in references/seo-and-hooks.md.
   Read 2 existing posts first and match their voice; reread your draft once as a sceptical senior
   developer and cut every sentence that does not teach something.
5. **Link.** 3+ internal links out, only to posts that are LIVE (in `content/blog`), never to queued ones
   (pillar `/blog/claude-api/` when relevant, sibling posts, `/services/` or `/#early-access` where
   natural). Choose 1–3 related older live posts as `backlinksFrom`: the panel adds the "read more" link
   in them by itself on the day the new post goes live. Never edit a live post's file.
6. **Cover.** Add a new motif `'<slug>': { word: [...], html: \`...\` }` to `M` in `tools/covers.mjs`
   (built from product UI language: code, chips, terminals, meters; no AI imagery, no logos you do
   not own); copy the draft to `content/blog/<slug>.md` temporarily, run `node tools/covers.mjs <slug>`,
   move the three files to `drafts/<slug>/` (cover.webp, cover-800.webp, og.jpg), delete the temporary
   copy and look at both images; fix overflow or clipped text before going on.
7. **Gates.** With the temporary copy in `content/blog`, `node tools/blog/check.mjs <slug>` must have no FAIL
   except the cover-file ones; fix every WARN you can; delete the copy again.
8. **Fact-check and queue** (references/publish.md): an independent fact-check by a separate agent that
   did not write the post, then the mailbox file, confirmation from `done/`, `log.md` and `backlog.md`.

## Hard rules

- The engine only creates queued posts. It never edits live posts, never deploys, never changes site
  design, templates or other pages, never commits drafts or covers to the public repo. Committed paths:
  the new motif in `tools/covers.mjs` and `docs/seo/blog-engine/**` only.
- The panel is the authority: a person's edit, rejection, unscheduling or archive always wins (the panel
  refuses to overwrite it with 409); never try to work around a 409 or a failed gate.
- Honesty rules of `docs/seo/article-format.md` are absolute: no prices, no invented stats, quotes,
  customers or dates; no "Claude in Iran", VPN, account buying or bypassing regional limits;
  ClaudeIran is independent, pre-launch and not affiliated with Anthropic.
- Facts about Claude come from official sources read **in this run** (docs/platform/code.claude.com,
  anthropic.com, support.claude.com). If a detail cannot be verified, write it generally or leave it out.
- Brand separation: this engine never writes for mouneskhah.com or arc360, and their data never
  feeds this one.
- Never commit secrets; never print SSH config contents or host names in logs or reports.

## Report (end of every run, also the last line of log.md)

`QUEUED <slug> — <slot from done/>` · or `SENT <slug>` (mailbox pushed, no answer yet) · or `BLOCKED <reason>` · or
`SKIPPED <reason>` · or `REFRESH-PROPOSED <slugs>`; plus: primary keyword, BV, why this topic
(the evidence in one line), gates result, word count, links added, and anything the owner must do.
