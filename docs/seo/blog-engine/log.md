# ClaudeIran blog engine log

One line per run (newest last). Status: PUBLISHED, READY_NOT_DEPLOYED, BLOCKED, SKIPPED.
Posts before the engine: 12 articles, 2026-11-23 to 2026-11-30 (see `content/blog`).

| date | slug | primary keyword | status | score | evidence |
|---|---|---|---|---|---|
| 2026-12-05 | — | — | SETUP | — | engine created: skill .claude/skills/claudeiran-blog, schedule Sat/Mon/Wed 09:30 Tehran |
| 2026-12-05 | claude-desktop | Claude Desktop چیست | READY_NOT_DEPLOYED | 16 | Trends IR «دانلود کلود دسکتاپ» +450%, «claude ai desktop app» breakout; 253 gl=ir suggestions for «claude desktop»; no Persian SERP. Gates PASS, 2,281 words, back-links in claude-mcp + claude-code. Committed 76bb7b0 on main; deploy exit 3 (drive E: not connected); indexing not requested |
| 2026-12-05 | claude-api-python-chatbot | ساخت چت بات با پایتون | READY_NOT_DEPLOYED | 17 | Owner asked for 2 posts today. GSC 28d: API cluster «api claude» pos 7.5 + calude api/claudeapi/api cloude pos 4–8 lands on / and /blog/claude-api/ with no tutorial; Autocomplete gl=ir «ساخت چت بات با پایتون», «claude api python example». BV 5. Gates PASS, 2,724 words; back-links in claude-api + claude-tool-use |
| 2026-12-05 | claude-context-window | context window چیست | READY_NOT_DEPLOYED | 16 | Autocomplete gl=ir «context window چیست», «context window is full claude»; English-only SERP; GSC «توکن کلاد» pos 71 shows token/context demand. BV 4. Gates PASS, 2,700 words; back-links in claude-tokens-pricing + claude-api |
| 2026-12-07 | claude-api-errors | claude api error | READY_NOT_DEPLOYED | 17 | Autocomplete gl=ir: 10 suggestions each for claude api error / 429 / 529 / rate limit; no Persian page found (US-index SERP); Trends IR ~0 for the head term. BV 5. Gates PASS (1 WARN: status.claude.com link), ~2,300 words; back-links in claude-api + claude-api-python-chatbot. Commit f4cb60c on main; deploy exit 3 (drive E: not connected), live URL 404; indexing not requested. The 2026-12-05 posts claude-desktop and claude-context-window now answer 200 live |
- 2026-12-06 GSC indexing run: all 5 blog URLs (claude-desktop, claude-context-window, claude-api-python-chatbot, claude-code, claude-skills) already 'URL is on Google' - nothing requested. Sitemap sitemap.xml: Success, 28 discovered. Indexed 28 / not indexed 17 (redirect 3, 404 1, crawled-not-indexed 13; last update 11/30/26).
