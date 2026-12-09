# Fact-check, queue, log

Run after check.mjs passed for `drafts/<slug>/post.md` and the three cover files are in `drafts/<slug>/`.
The content panel publishes; this engine only queues (SKILL.md). Nothing here touches the live site.

## 1. Independent fact-check

A separate agent that did not write the post re-opens every official page the post cites, read in this
run (platform.claude.com, docs.claude.com, code.claude.com, anthropic.com, support.claude.com,
privacy.claude.com, trust.anthropic.com, or the official docs of a third-party tool the post covers),
checks every technical sentence, parameter, command, model name and code sample, fixes the draft with
minimal edits, re-runs check.mjs and writes `## Fact-check (<date>)` at the end of `drafts/<slug>/brief.md`
(what was checked, each change before → after, what to re-check on publish day). Verdict NEEDS WRITER =
fix and check again; never queue without this section.

## 2. Send to the panel (mailbox)

The panel's server is in Iran and reads the private repo `moneskhah01-maker/claudeiran-queue` every hour.

```bash
gh repo clone moneskhah01-maker/claudeiran-queue /tmp/ciq -- --quiet 2>/dev/null || git -C /tmp/ciq pull -q
node -e "
const fs=require('fs');const d='drafts/<slug>';const b=fs.readFileSync(d+'/brief.md','utf8');
const fc=(b.split(/## Fact-check \\(\\d{4}-\\d\\d-\\d\\d\\)/)[1]||'').trim(); if(!fc) throw new Error('no fact-check section');
const a=n=>fs.readFileSync(d+'/'+n).toString('base64');
fs.mkdirSync('/tmp/ciq/inbox',{recursive:true});
fs.writeFileSync('/tmp/ciq/inbox/<slug>-'+Date.now()+'.json',JSON.stringify({
  markdown:fs.readFileSync(d+'/post.md','utf8'), verifiedAt:new Date().toISOString(),
  factCheck:{by:'independent fact-checker (content engine)',at:new Date().toISOString(),summary:fc.slice(0,3800)},
  assets:{'cover.webp':a('cover.webp'),'cover-800.webp':a('cover-800.webp'),'og.jpg':a('og.jpg')},
  backlinksFrom:[/* 1-3 live slugs */], bv:<BV>, evidence:b.slice(0,8000)}))"
git -C /tmp/ciq add inbox && git -C /tmp/ciq commit -qm "queue: <slug>" && git -C /tmp/ciq push -q
```

Leave out `slot`: the panel gives the first free Sat/Wed slot that respects the cadence. Never touch
`outbox/` or `done/`. The server answers within the hour in `done/<file>`: `status 201/200` with
`"status":"scheduled"` and a `slot` = queued; `fails` = fix the gates and send again; `409` = a person
decided in the panel, stop.

## 3. Log

Append one line to `docs/seo/blog-engine/log.md`:
`| <YYYY-MM-DD> | <slug> | <primary keyword> | QUEUED <slot> or SENT | <score> | <evidence, one line> |`
Move the topic out of `backlog.md`, add the runners-up, commit (`Blog engine: log <date>`, docs only, plus
the new motif in tools/covers.mjs) and push to main. Never commit `drafts/`.
