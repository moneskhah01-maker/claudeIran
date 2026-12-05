# ClaudeIran blog backlog (ranked candidates)

Maintained by the `claudeiran-blog` skill. Re-score every run; evidence older than 30 days must be
re-checked before use. Score = 2×BV + demand + (6 − difficulty) + freshness (references/research.md §7–9).
BV = business value of the searcher's intent (5 = building/budgeting with the API … 1 = download/navigational);
BV < 3 never enters this list. Excluded intents (keyword-strategy.md) never enter this list.

**Week of 2026-12-05:** Sat = claude-desktop (BV 3, scheduled) + two owner-requested extras
(claude-api-python-chatbot BV 5, claude-context-window BV 4; they do not count toward the scheduled
limit). Monday and Wednesday runs go ahead as scheduled and must be BV ≥ 4.

Published 2026-12-05 and removed from this list: ساخت چت بات با پایتون, context window چیست.

| # | topic | primary keyword (real query) | BV | score | evidence (date) |
|---|---|---|---|---|---|
| 1 | Claude and Persian text via the API: tokens, quality, prompting in Persian | Claude فارسی | 4 | 15 | Autocomplete: «claude ai فارسی» (2026-12-05); GSC: «توکن کلاد» pos 71.5, «کلود هوش مصنوعی» pos 97 (2026-12-05). Developer angle only |
| 2 | Streaming responses (SSE) with the Claude API in Python and Node.js | استریم پاسخ Claude API | 5 | 16 | no Persian page (2026-11-23); demand unproven: needs an Autocomplete/GSC signal first. Links naturally from claude-api-python-chatbot |
| 3 | Claude API errors 429/529 and retries (developer angle) | خطای 429 در API | 5 | 14 | Autocomplete «خطای 429 چیست», «رفع خطای 429» but mixed app intent (e.g. Police app) on 2026-12-05 → target the API long-tail, not the head term |
| 4 | Build an AI agent with Python and the Claude API (tool loop, MCP, Agent SDK) | ساخت ایجنت هوش مصنوعی با پایتون | 4 | 13 | Autocomplete: «ایجنت هوش مصنوعی چیست/آموزش ساخت/با پایتون/n8n» (2026-12-05); «چیست» SERP crowded, target the how-to |
| 5 | Prompt caching in Claude: when it pays off | prompt caching claude | 5 | 14 | Autocomplete: «prompt caching claude», «prompt caching anthropic», «prompt caching claude code» (2026-12-05); English-only SERP expected. Check overlap with ai-api-cost-control |
| 6 | API key: what it is and how to get one for Claude (beginner) | کلید api چیست | 4 | 13 | Autocomplete «کلید api چیست», «کلید api هوش مصنوعی», «claude api key» (2026-12-05); must not cannibalize api-key-security (different primary, beginner intent) |
