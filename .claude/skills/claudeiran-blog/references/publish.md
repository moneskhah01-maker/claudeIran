# Publish, verify, log

Run from `E:\VeeJay\claudeIran-blog` (main PC; `D:\webpages\claudeIran-blog` elsewhere) in Git Bash, after check.mjs and the strict build passed.

## 1. Commit and merge

```bash
git add content/blog/<slug>.md public/img/blog/<slug>.webp public/img/blog/<slug>-800.webp \
        public/og/<slug>.jpg tools/covers.mjs content/blog/<backlinked>.md docs/seo/blog-engine/
git diff --cached --stat        # only the allowed paths (SKILL.md "Hard rules"); otherwise unstage
git commit -m "Blog: <slug> (<primary keyword>)" -m "Evidence: <one line>" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
git fetch origin && git rebase origin/main          # stop on conflict: BLOCKED rebase conflict
git push origin HEAD:main                           # owner-approved route for blog posts (2026-12-05)
```

If the push is rejected (main moved), fetch, rebase and push once more; never force-push.

## 2. Deploy

```bash
BLOG_STRICT=1 npm run build && bash tools/deploy-vps.sh
```

`deploy-vps.sh` needs the SSH config at `/e/VeeJay/Vps-Iran/config` (drive E:), or `SSH_CFG=<path>`.
It exits 3 when the config is missing: then the post is already on `main`, so finish with
`READY_NOT_DEPLOYED <slug>` in the log; the next run (or the owner) deploys it with the same command.
The script makes a new release, health-checks it and rolls back by itself if it does not answer.
Never print the SSH config, host or IP.

## 3. Verify live (only after a deploy)

```bash
for u in /blog/<slug>/ /img/blog/<slug>-800.webp /og/<slug>.jpg /blog/ /sitemap.xml /blog/feed.xml; do
  curl -s -o /dev/null -w "$u %{http_code}\n" "https://claudeiran.com$u"; done
curl -s https://claudeiran.com/sitemap.xml | grep -c "/blog/<slug>/"     # must be 1
curl -s https://claudeiran.com/blog/<slug>/ | grep -o '<title>[^<]*'     # the seoTitle
```

All 200, the sitemap and blog index list the post, the title is right. Open the URL once in the browser
and look at the hero, cover, code blocks and FAQ at desktop and phone width.

## 4. Request indexing

In Claude in Chrome open Search Console → URL inspection for `https://claudeiran.com/blog/<slug>/`
→ "Request indexing". If Chrome is unavailable, log "indexing not requested" for the owner.
Typing a URL that starts with `/` in that box can open a browser-extension command popup; press Escape
before clicking "Request indexing". A refresh run requests indexing for each refreshed URL.

## 5. Log

Append one line to `docs/seo/blog-engine/log.md`:
`| <YYYY-MM-DD> | <slug> | <primary keyword> | <status> | <score> | <evidence, one line> |`
Move the published topic out of `backlog.md`, add the new runners-up, commit
(`Blog engine: log <date>`) and push to main.
