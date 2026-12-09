// Blog covers + social images, rendered from HTML in the Keel design system (no AI imagery).
//   node tools/covers.mjs            → all posts
//   node tools/covers.mjs claude-mcp → one post
// Output: public/img/blog/<slug>.webp (1600×900), <slug>-800.webp (cards), public/og/<slug>.jpg (1200×630).
// Each topic has its own motif made from the product's own UI language (chips, code, gauges, tiers…);
// a new post without a motif falls back to its cluster's motif. Uses the locally installed Chrome.
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const font = f => pathToFileURL(path.join(ROOT, 'public', 'fonts', f)).href;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const posts = readdirSync(path.join(ROOT, 'content', 'blog')).filter(f => f.endsWith('.md') && !f.startsWith('_')).map(f => {
  const fm = {}; const head = readFileSync(path.join(ROOT, 'content', 'blog', f), 'utf8').replace(/\r\n/g, '\n').split('\n---')[0];
  for (const line of head.split('\n')) { const m = line.match(/^([A-Za-z]+):\s*(.*?)\s*$/); if (m) fm[m[1]] = m[2]; }
  return fm;
});
const only = process.argv[2];

/* ---------- motifs (HTML fragments placed in the white panel) ---------- */
const DOT = '<i class="d"></i>';
const M = {
  'claude-api': { word: ['Claude', 'API'], html: `
    <div class="req"><span class="verb">POST</span><span class="mono">/v1/messages</span></div>
    <div class="flow"><i></i><i></i><i></i></div>
    <div class="res"><div class="row"><span class="ok">200</span><span class="mono dim">stop_reason: end_turn</span></div>
      <div class="row usage"><span>input <b>1,204</b></span><span>output <b>386</b></span></div></div>` },
  'claude-tokens-pricing': { word: ['', 'Tokens'], html: `
    <div class="tokens">${[['Claude'], ['API'], ['turns'], ['text'], ['into'], ['tok', 1], ['ens', 1], ['.']].map(([t, h]) => `<span class="${h ? 'hi' : ''}">${esc(t)}</span>`).join('')}</div>
    <div class="meter"><div><small>input</small><b>1,204</b></div><div><small>output</small><b class="acc">386</b></div><div><small>cache read</small><b>920</b></div></div>` },
  'claude-models-haiku-sonnet-opus': { word: ['', 'Models'], html: `
    <div class="tiers">${[['Haiku', 34, 3], ['Sonnet', 62, 2], ['Opus', 92, 1]].map(([n, w, s], k) => `<div class="tier${k === 2 ? ' top' : ''}"><span class="nm">${n}</span><span class="bar"><i style="width:${w}%"></i></span><span class="sp">${[0, 1, 2].map(j => `<i class="${j < s ? 'f' : ''}"></i>`).join('')}</span></div>`).join('')}
      <div class="tier legend"><span></span><span>capability</span><span>speed</span></div></div>` },
  'claude-vs-chatgpt': { word: ['Claude', 'vs ChatGPT'], html: `
    <div class="cmp"><span class="h">Claude</span><span class="mid">vs</span><span class="h">ChatGPT</span>${['tool use', 'streaming', 'caching', 'batch'].map(c => `<span class="c"><svg class="ck" viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7"/></svg></span><span class="crit mono">${c}</span><span class="c"><svg class="ck" viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7"/></svg></span>`).join('')}</div>` },
  'ai-api-cost-control': { word: ['Cost', 'control'], html: `
    <div class="gauge"><svg viewBox="-6 -6 212 122"><path d="M15 100a85 85 0 0 1 170 0" class="trk"/><path d="M15 100a85 85 0 0 1 128-73" class="val"/></svg><div class="gv"><b>68%</b><small>of budget</small></div></div>
    <div class="caps">${[['support-bot', 72], ['summaries', 44], ['internal', 18]].map(([n, w]) => `<div class="cap"><span class="mono">${n}</span><span class="bar"><i style="width:${w}%"></i><em></em></span></div>`).join('')}</div>` },
  'openai-to-claude-migration': { word: ['OpenAI', 'Claude'], arrow: true, html: `
    <div class="code faded"><span class="mono">client.chat.completions.create(</span><span class="mono dim">  messages=[{"role":"system", …}]</span></div>
    <div class="arrow-down">↓</div>
    <div class="code"><span class="mono">client.messages.create(</span><span class="mono"><em>  system</em>=…, <em>max_tokens</em>=1024,</span></div>` },
  'claude-prompt-engineering': { word: ['', 'Prompting'], html: `
    <div class="xml">${['instructions', 'context', 'example', 'output_format'].map((t, i) => `<div class="ln"><span class="tag">&lt;${t}&gt;</span><span class="txt" style="width:${[62, 48, 70, 40][i]}%"></span></div>`).join('')}</div>` },
  'api-key-security': { word: ['API', 'keys'], html: `
    <div class="key"><svg viewBox="0 0 24 24" class="lock"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg><span class="mono">sk-ant-api03-••••••••••2491</span></div>
    <div class="envs"><span>dev</span><span class="on">staging</span><span>prod</span><span class="rot">↻ rotate</span></div>` },
  'claude-tool-use': { word: ['Tool', 'use'], html: `
    <div class="json"><span class="mono"><em>"type"</em>: "tool_use",</span><span class="mono"><em>"name"</em>: "get_order_status",</span><span class="mono"><em>"input"</em>: { "order_id": "A-1042" }</span></div>
    <div class="ret"><span class="mono">tool_result</span><span class="ok">shipped</span></div>` },
  'claude-mcp': { word: ['', 'MCP'], html: `
    <div class="hub"><svg viewBox="0 0 100 100" preserveAspectRatio="none" class="lines"><path d="M16 50H42M58 50 76 11M58 50 76 37M58 50 76 63M58 50 76 89"/></svg>
      <span class="client">Claude</span><span class="core">MCP</span>${['files', 'database', 'tickets', 'docs'].map((n, i) => `<span class="node n${i}">${n}</span>`).join('')}</div>` },
  'claude-code': { word: ['Claude', 'Code'], html: `
    <div class="term"><div class="bar3"><i></i><i></i><i></i></div>
      <span class="mono"><b class="pr">$</b> claude</span><span class="mono dim">› add input validation to checkout</span><span class="mono ok2"><svg class="ck" viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7"/></svg>Edited src/checkout.ts</span><span class="mono ok2"><svg class="ck" viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7"/></svg>Ran npm test — 42 passed</span></div>` },
  'claude-skills': { word: ['', 'Skills'], html: `
    <div class="files"><div class="file b2"></div><div class="file b1"></div><div class="file top"><span class="mono fn">SKILL.md</span><span class="mono"><em>name</em>: release-notes</span><span class="mono"><em>description</em>: Use when…</span><span class="txt"></span><span class="txt s"></span></div></div>` },
  'claude-desktop': { word: ['Claude', 'Desktop'], html: `
    <div class="app"><div class="tb"><i></i><i></i><i></i><span class="mono dim">Claude · Connectors</span></div><div class="body"><div class="side"><i class="on"></i><i></i><i></i><i class="s"></i></div>
      <div class="main">${[['filesystem', 1], ['github', 0]].map(([n, on]) => `<div class="cx"><span class="mono">${n}</span><span class="sw${on ? ' on' : ''}"><i></i></span></div>`).join('')}<span class="mono ext">extension.mcpb</span></div></div></div>` },
  'claude-api-python-chatbot': { word: ['Python', 'Chatbot'], html: `
    <div class="term"><div class="bar3"><i></i><i></i><i></i></div>
      <span class="mono"><b class="pr">$</b> python bot.py</span><span class="mono dim">you&gt; When will my order arrive?</span><span class="mono ok2">bot&gt; Your order ships tomorrow and…</span><span class="mono dim">[tokens in=412 out=58]</span></div>` },
  'claude-context-window': { word: ['Context', 'window'], html: `
    <div class="cap"><span class="mono">context</span><span class="bar">${[['#181C25', 0, 12], ['#4F535D', 12, 36], ['#8A8D95', 48, 30], ['#D97757', 78, 10]].map(([c, l, w]) => `<i style="left:${l}%;width:${w}%;background:${c};border-radius:0"></i>`).join('')}<em style="left:92%"></em></span></div>
    <div class="tokens">${[['system'], ['history'], ['document'], ['output', 1]].map(([t, h]) => `<span class="${h ? 'hi' : ''}">${esc(t)}</span>`).join('')}</div>
    <div class="meter"><div><small>input</small><b>880k</b></div><div><small>output</small><b class="acc">64k</b></div><div><small>limit</small><b>1M</b></div></div>` },
  'n8n-claude': { word: ['n8n', 'Claude'], html: `
    <div style="display:grid;gap:14px">
     <div style="display:flex;align-items:center;gap:12px"><div style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 16px;border-radius:14px;background:#F5F5F7;border:1px solid #E2E2E6"><span class="mono">Webhook</span><span class="mono dim">trigger</span></div><span style="flex:1;height:2px;background:#C7C9D1"></span><div style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 16px;border-radius:14px;background:#F5F5F7;border:1px solid #E2E2E6;background:#181C25;border-color:#181C25"><span class="mono" style="color:#fff">AI Agent</span><span class="mono dim" style="color:#A9ADB6">tools agent</span></div></div>
     <div style="display:flex;justify-content:flex-end;gap:10px"><span class="mono" style="padding:7px 12px;border-radius:999px;border:1px dashed #D97757;color:#B4532F;background:#FBEEE8">Anthropic Chat Model</span><span class="mono" style="padding:7px 12px;border-radius:999px;border:1px dashed #C7C9D1">Memory</span></div>
    </div>` },
  'claude-api-errors': { word: ['API', 'errors'], html: `
    <div class="errs" style="display:grid;gap:8px">${[['400', 'invalid_request', 'fix', 0], ['429', 'rate_limit', 'wait', 1], ['529', 'overloaded', 'retry', 1]].map(([c, t, a, r]) => `<div class="req" style="padding:9px 18px"><span class="verb"${r ? ' style="background:#D97757;color:#181C25"' : ''}>${c}</span><span class="mono">${t}</span><span class="mono dim" style="margin-left:auto">${a}</span></div>`).join('')}</div>
    <div class="ret" style="padding:8px 18px;margin-top:-8px"><span class="mono">retry-after: 8</span><span class="ok">200 OK</span></div>` },
  'claude-code-vscode': { word: ['', 'VS Code'], html: `
    <div class="app"><div class="tb"><i></i><i></i><i></i><span class="mono dim">@app.ts#5-10</span></div>
      <div class="dif"><p class="del"><b>−</b><i style="width:58%"></i></p><p class="add"><b>+</b><i style="width:74%"></i></p>
      <div class="acts"><span class="mono on">Accept this change</span><span class="mono">Reject this change</span></div></div></div>
    <div class="envs sm">${['Manual', 'Accept edits', 'Plan', 'Auto'].map((n, i) => `<span class="${i ? '' : 'on'}">${n}</span>`).join('')}</div>` },
  'claude-prompt-caching': { word: ['Prompt', 'caching'], html: `
    <div class="json tt"><span class="mono"><em>"cache_control"</em>: {…, <em>"ttl"</em>: "1h"}</span><span class="mono">usage.cache_creation_input_tokens: 0</span><span class="mono hl">usage.cache_read_input_tokens: 100000</span><span class="mono">usage.input_tokens: 50</span></div>
    <div class="meter" style="grid-template-columns:1fr 1fr"><div><small>cache read</small><b class="acc">100,000</b></div><div><small>total input</small><b>100,050</b></div></div>` },
  'claude-code-commands': { word: ['', 'Commands'], html: `
    <div class="term"><span class="mono"><b class="pr">$</b> claude -c</span><span class="mono">› /<i class="caret"></i></span>
      <div class="menu">${[['/clear', 'start fresh'], ['/compact', 'summarize context', 1], ['/model', 'change model'], ['/mcp', 'MCP servers']].map(([c, d, on]) => `<p class="${on ? 'on' : ''}"><span class="mono">${c}</span><span class="mono dim">${d}</span></p>`).join('')}</div></div>` },
  'claude-code-vs-codex': { word: ['Claude Code', 'vs Codex'], html: `
    <div class="vs2">${[['Claude Code', 'claude mcp add', '  --transport stdio', '  my-tool -- npx …'], ['Codex', 'codex mcp add', '  my-tool', '  -- npx …']].map(([n, a, b, c]) => `<div class="t2"><span class="lbl">${n}</span><span class="mono"><b class="pr">$</b> ${a}</span><span class="mono dim">${b}</span><span class="mono dim">${c}</span></div>`).join('')}</div>
    <div class="join"></div><div class="shared"><span class="mono on">AGENTS.md</span></div>` },
  'claude-agent-sdk': { word: ['Agent', 'SDK'], html: `
    <div class="code"><span class="mono">query(<em>prompt</em>=…, <em>options</em>=options)</span></div>
    <div class="strm">${['Read', 'Grep', 'mcp__shop__get_order_status'].map(t => `<span class="mono"><svg class="ck" viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7"/></svg>${t}</span>`).join('')}</div>
    <div class="ret"><span class="mono">ResultMessage.subtype</span><span class="ok">success</span></div>` },
  'claude-structured-outputs': { word: ['JSON', 'Schema'], html: `
    <div class="req"><span class="verb">output_config.format</span><span class="mono">"json_schema"</span></div>
    <div class="two"><div class="sch"><span class="hd">schema</span><span class="mono">"type": "object",</span><span class="mono">"required": [ … ],</span><span class="mono">"additionalProperties":</span><span class="mono">    false</span></div>
      <div class="out"><span class="hd"><svg class="ck" viewBox="0 0 24 24"><path d="m5 12.5 4.2 4.2L19 7"/></svg>response</span><span class="mono"><em>"category"</em>: "billing",</span><span class="mono"><em>"priority"</em>: "high",</span><span class="mono"><em>"needs_human"</em>: true</span></div></div>` },
  'claude-code-subagents': { word: ['', 'Subagents'], html: `
    <div class="tree"><div class="ls"><span class="mono">.claude/</span><span class="mono">└ agents/</span><span class="mono on">  code-reviewer.md</span><span class="mono dim">  db-reader.md</span></div>
      <div class="fm"><span class="mono dim">---</span><span class="mono"><em>name</em>: code-reviewer</span><span class="mono"><em>tools</em>: Read, Glob, Grep</span><span class="mono"><em>model</em>: sonnet</span><span class="mono dim">---</span></div></div>
    <div class="envs sm"><em>built-in</em><span>Explore</span><span>Plan</span><span>general-purpose</span></div>` },
  'claude-api-streaming': { word: ['', 'Streaming'], html: `
    <div class="req"><span class="verb">POST</span><span class="mono">/v1/messages</span><span class="mono dim" style="margin-left:auto">"stream": true</span></div>
    <div class="sse"><span class="mono o">event: message_start</span><span class="mono o">event: content_block_start</span><span class="mono">event: content_block_delta</span><span class="mono">data: {… <em>"text_delta"</em>, "text": "Hello"}</span><span class="mono">event: message_delta<i class="caret"></i></span></div>` },
  'claude-batch-api': { word: ['Batch', 'API'], html: `
    <div class="bt"><p class="st"><span class="mono">processing_status</span><span class="mono dim" style="margin-left:auto">in_progress →</span><span class="ok">ended</span></p>${[['ticket-18', 'succeeded', 's'], ['ticket-17', 'succeeded', 's'], ['ticket-20', 'errored', 'e'], ['ticket-19', 'expired', 'x']].map(([id, r, c]) => `<p><span class="mono">${id}</span><span class="rs ${c}">${r}</span></p>`).join('')}</div>` },
  'claude-code-hooks': { word: ['', 'Hooks'], html: `
    <div class="json"><span class="mono"><em>"PreToolUse"</em>: [{</span><span class="mono">  <em>"matcher"</em>: "Bash",</span><span class="mono">  <em>"onFailure"</em>: "block" }]</span></div>
    <div class="term dn"><p><span class="mono">Bash(rm -rf build)</span><span class="ok">deny</span></p><span class="mono dim">PreToolUse:Bash hook error: …</span></div>` },
  'claude-api-vs-subscription': { word: ['API', 'vs Plan'], html: `
    <div class="two sb"><div class="sch"><span class="hd">Claude plan</span>${[['5-hour', 4], ['weekly', 2]].map(([n, f]) => `<p class="wl"><span class="mono">${n}</span><span class="sg">${[0, 1, 2, 3, 4].map(j => `<i class="${j < f ? 'f' : ''}"></i>`).join('')}</span></p>`).join('')}<span class="mono dim">session limit</span></div>
      <div class="out"><span class="hd">Claude API</span><span class="mono"><b class="e4">429</b> rate_limit</span><span class="mono"><em>retry-after</em>: …</span><span class="mono dim">anthropic-ratelimit-*</span></div></div>
    <div class="envs sm ogx"><em>/status</em><span class="on">claude.ai login</span><span>ANTHROPIC_API_KEY</span></div>` },
  'claude-ai': { word: ['Claude', 'AI'], html: `
    <div class="app"><div class="tb"><i></i><i></i><i></i><span class="mono dim">claude.ai</span></div>
      <div class="chat"><p class="me">Hello, Claude</p><p class="bot"><i style="width:86%"></i><i style="width:64%"></i></p>
      <div class="mdl">${['Fable', 'Opus', 'Sonnet', 'Haiku'].map((n, i) => `<span class="${i === 1 ? 'on' : ''}">${n}</span>`).join('')}</div></div></div>
    <div class="envs sm ogx">${['apps', 'Claude Code', 'API'].map(n => `<span>${n}</span>`).join('')}</div>` },
  'anthropic-console': { word: ['', 'Console'], html: `
    <div class="ws"><p class="h"><span class="mono">Workspace limits</span><span class="mono sl">Set limit</span></p>${[['Development', 'personal', 30], ['Staging', 'service account', 55], ['Production', 'service account', 82, 1]].map(([n, k, w, on]) => `<p class="${on ? 'on' : ''}"><svg viewBox="0 0 24 24" class="ky"><circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M21 12v2"/></svg><b>${n}</b><span class="mono kt">${k}</span><span class="bar"><i style="width:${w}%"></i></span></p>`).join('')}</div>
    <div class="req ogx"><span class="verb">header</span><span class="mono">anthropic-workspace-id: wrkspc_…</span></div>` },
  'claude-api-pdf': { word: ['', 'PDF'], html: `
    <div class="pdfr"><div class="json"><span class="mono"><em>"type"</em>: "document",</span><span class="mono"><em>"source"</em>: {</span><span class="mono">  <em>"type"</em>: "file",</span><span class="mono">  <em>"file_id"</em>: … },</span><span class="mono"><em>"citations"</em>: {"enabled": true}</span></div>
      <div class="pg"><span class="pt">PDF</span><i></i><i class="s"></i><i class="hl"></i><i></i><i class="s"></i></div></div>
    <div class="ret ogx"><span class="mono">citations[0].type</span><span class="ok">page_location</span></div>` },
  'prompt-injection': { word: ['Prompt', 'injection'], html: `
    <div class="json"><span class="mono"><em>"type"</em>: "tool_result",</span><span class="mono"><em>"source"</em>: "customer_review",</span><span class="mono untr"><em>"body"</em>: "…review text…"<b>untrusted data</b></span></div>
    <div class="ret"><span class="mono"><svg viewBox="0 0 24 24" class="shd"><path d="M12 3 5 6v5.5c0 4.2 2.9 7.6 7 9.5 4.1-1.9 7-5.3 7-9.5V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.5 10"/></svg>injection_suspected: true</span><span class="ok">withheld</span></div>
    <div class="envs sm ogx"><em>system</em><span class="on">&lt;untrusted_content_policy&gt;</span></div>` },
  'claude-extended-thinking': { word: ['', 'Thinking'], html: `
    <div class="req ogx"><span class="verb">thinking</span><span class="mono">{"type": "adaptive"}</span></div>
    <div class="rsp"><p class="tk"><span class="mono">thinking</span><span class="dots">${'<i></i>'.repeat(6)}</span><span class="mono dim">signature</span></p><p class="tx"><span class="mono">text</span><i style="width:78%"></i><i class="ogx" style="width:52%"></i></p></div>
    <div class="eff"><span class="mono"><em>effort</em>: "medium"</span><div class="trk2">${['low', 'medium', 'high', 'xhigh', 'max'].map((n, i) => `<span class="${i === 1 ? 'on' : ''}"><i></i>${n}</span>`).join('')}</div></div>` },
  'claude-api-privacy': { word: ['Data', 'retention'], html: `
    <div class="dtop"><svg viewBox="0 0 24 24" class="lock"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg><span>training on API data</span><span class="off">off by default</span></div>
    <div class="dr"><p class="h ogx"><span>feature</span><span>ZDR</span><span>retained</span></p>${[['Messages API', 1, 'within 30 days'], ['Batch', 0, '29 days'], ['Files API', 0, 'until deleted', 1]].map(([n, z, r, on]) => `<p class="${on ? 'on' : ''}"><span class="mono">${n}</span><span class="yn ${z ? 'y' : 'n'}">${z ? 'yes' : 'no'}</span><span class="mono rt">${r}</span></p>`).join('')}</div>
    <div class="code"><span class="mono">client.files.<em>delete</em>(uploaded.id)</span></div>` },
  'claude-vs-gemini': { word: ['Claude', 'vs Gemini'], html: `
    <div class="gm">${[['Claude', 'Messages API', ['messages.create(', '  <em>system</em>=SYSTEM,', '  <em>messages</em>=[…])'], 'stateless'], ['Gemini', 'Interactions API', ['interactions.create(', '  <em>system_instruction</em>=…,', '  <em>input</em>=prompt)'], 'store=true']].map(([n, a, ls, t]) => `<div><p class="gh"><b>${n}</b><span class="mono dim">${a}</span></p>${ls.map(l => `<span class="mono">${l}</span>`).join('')}<p class="gf"><em>default</em><span class="mono">${t}</span></p></div>`).join('')}</div>
    <div class="envs sm gmb ogx"><em>both</em>${['1M context', 'tool use', 'JSON schema', 'Batch'].map(n => `<span>${n}</span>`).join('')}</div>` },
  'claude-telegram-bot': { word: ['Telegram', 'Bot'], html: `
    <div class="tgc"><p class="tgh ogx"><i class="av"></i><b>bot</b><small>private chat</small></p>
      <p class="u mono">/start</p><p class="b fa">سلام! سؤالتان را بنویسید. برای پاک کردن حافظه <bdi dir="ltr">/reset</bdi> را بزنید.</p></div>
    <div class="code"><span class="mono"><em>DAILY_TOKEN_BUDGET</em> = 40_000</span><span class="mono dim ogx"># input + output tokens per user per UTC day</span></div>` },
  'rag-claude': { word: ['', 'RAG'], html: `
    <div class="req"><span class="verb">query</span><span class="fa">تا چند روز بعد از خرید می‌توانم پولم را پس بگیرم؟</span></div>
    <div class="rg">${[['kb://refund#0', 'سیاست بازگشت وجه', 1], ['kb://shipping#0', 'ارسال سفارش', 0]].map(([s, t, on]) => `<p class="${on ? 'on' : ''}"><small class="ogx">search_result</small><span class="mono">${s}</span><span class="fa">${t}</span></p>`).join('')}</div>
    <div class="an"><p class="ogx"><span class="mono">text</span><span class="ln2"><i></i><i class="s"></i></span></p><p><span class="mono">citations</span><span class="cite"><b class="fa">سیاست بازگشت وجه</b><span class="mono ogx">kb://refund#0</span></span></p></div>` },
};
const CLUSTER_FALLBACK = { 'مبانی': 'claude-api', 'هزینه و توکن': 'claude-tokens-pricing', 'مدل‌ها': 'claude-models-haiku-sonnet-opus', 'مقایسه': 'claude-vs-chatgpt', 'توسعه': 'claude-tool-use', 'امنیت': 'api-key-security' };

const CSS = `
@font-face{font-family:Manrope;src:url(${font('Manrope-wght.woff2')});font-weight:200 800}
@font-face{font-family:Vazirmatn;src:url(${font('Vazirmatn-wght.woff2')});font-weight:100 900}
*{box-sizing:border-box;margin:0}
html,body{width:var(--w);height:var(--h);overflow:hidden}
body{background:#E9E9EB;font-family:Manrope,Vazirmatn,sans-serif;color:#181C25}
.cv{position:relative;width:100%;height:100%;overflow:hidden;isolation:isolate}
.glow{position:absolute;z-index:-1;width:900px;height:900px;right:-260px;top:-380px;background:radial-gradient(closest-side,rgba(217,119,87,.26),rgba(217,119,87,0))}
.grid{position:absolute;inset:0;z-index:-1;background-image:radial-gradient(rgba(24,28,37,.10) 1.2px,transparent 1.3px);background-size:28px 28px;-webkit-mask-image:linear-gradient(90deg,#000 0,transparent 60%);mask-image:linear-gradient(90deg,#000 0,transparent 60%)}
.pill{position:absolute;top:var(--pad);left:var(--pad);display:inline-flex;align-items:center;gap:12px;background:#fff;border:1.5px solid #E2E2E6;border-radius:999px;padding:10px 22px 10px 18px;font:600 calc(var(--u)*24px)/1.4 Vazirmatn;direction:rtl}
.pill i{width:12px;height:12px;border-radius:50%;background:#D97757;box-shadow:0 0 0 6px rgba(217,119,87,.18)}
.mark{position:absolute;top:var(--pad);right:var(--pad);width:calc(var(--u)*56px);height:calc(var(--u)*56px)}
.word{position:absolute;left:var(--pad);bottom:calc(var(--pad) + 6px);font-size:calc(var(--u)*var(--ws,128px));line-height:1;letter-spacing:-.045em;white-space:nowrap}
.word span{font-weight:300}.word b{font-weight:800}
.band{position:absolute;right:var(--pad);top:calc(var(--pad) + var(--u)*40px);bottom:calc(var(--pad) + var(--u)*150px);display:flex;align-items:center}
.panel{position:relative;width:calc(var(--u)*760px);padding:calc(var(--u)*44px);background:#fff;border-radius:calc(var(--u)*40px);box-shadow:0 40px 90px -30px rgba(24,28,37,.20),0 12px 30px -16px rgba(24,28,37,.10);display:grid;gap:calc(var(--u)*22px);font-size:calc(var(--u)*26px)}
.mono{font-family:"Cascadia Mono","Cascadia Code",Consolas,monospace;font-size:.92em;white-space:pre}
.dim{color:#8A8D95}.mono em{font-style:normal;color:#C15F3C}
.ok{background:rgba(217,119,87,.14);color:#181C25;border-radius:10px;padding:4px 14px;font-weight:700}
.ck{width:1em;height:1em;fill:none;stroke:#D97757;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;vertical-align:-.12em;margin-inline-end:.45em}
.word .arw{width:.62em;height:.36em;margin:0 .14em 0 .06em;fill:none;stroke:#181C25;stroke-width:3.4;stroke-linecap:round;stroke-linejoin:round;vertical-align:.12em}
.req{display:flex;gap:16px;align-items:center;background:#F5F5F7;border-radius:18px;padding:18px 22px}
.verb{background:#181C25;color:#fff;border-radius:10px;padding:4px 14px;font-weight:700;font-size:.85em}
.flow{display:flex;gap:10px;padding-left:40px}.flow i{width:10px;height:10px;border-radius:50%;background:#D97757;opacity:.35}.flow i:nth-child(2){opacity:.65}.flow i:nth-child(3){opacity:1}
.res{background:#F5F5F7;border-radius:18px;padding:18px 22px;display:grid;gap:14px}.row{display:flex;gap:16px;align-items:center}
.usage{gap:28px;color:#4F535D}.usage b{color:#181C25}
.tokens{display:flex;flex-wrap:wrap;gap:10px}.tokens span{background:#F5F5F7;border:1.5px solid #E2E2E6;border-radius:12px;padding:10px 16px;font-family:Consolas,monospace}.tokens .hi{background:rgba(217,119,87,.14);border-color:rgba(217,119,87,.45)}
.meter{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.meter div{background:#F5F5F7;border-radius:16px;padding:14px 18px;display:grid}.meter small{color:#6B6F78;font-size:.75em}.meter b{font-size:1.5em}.acc{color:#C15F3C}
.tiers{display:grid;gap:22px}.tier{display:grid;grid-template-columns:150px 1fr 96px;align-items:center;gap:20px}.tier.top .bar i{background:#D97757}.nm{font-weight:700}
.bar{height:22px;background:#F0F0F2;border-radius:99px;position:relative;overflow:hidden}.bar i{position:absolute;inset:0 auto 0 0;background:#181C25;border-radius:99px}.tier:last-of-type .bar i{background:#D97757}
.sp{display:flex;gap:10px}.sp i{width:14px;height:14px;border-radius:50%;border:2px solid #D97757}.sp i.f{background:#D97757}.tier.legend{color:#8A8D95;font-size:.7em;margin-top:-6px}
.vs{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:22px}.col{background:#F5F5F7;border-radius:22px;padding:24px;display:grid;gap:14px}.col b{font-size:1.1em}.col i{height:14px;border-radius:8px;background:#E2E2E6}.col i.s{width:60%}.col.on{background:#181C25;color:#fff}.col.on i{background:#2B303B}.col.on i:first-of-type{background:#D97757}.cmp{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:16px 22px;text-align:center}.cmp .h{font-weight:800;font-size:1.1em}.cmp .crit{color:#4F535D;background:#F5F5F7;border-radius:10px;padding:6px 14px}.cmp .c .ck{margin:0;width:1.2em;height:1.2em}
.mid{font-weight:800;font-size:1.1em;color:#181C25;justify-self:center;background:#D97757;border-radius:50%;width:2.4em;height:2.4em;display:grid;place-items:center}
.gauge{position:relative;width:62%;margin:0 auto}.gauge svg{width:100%;fill:none;stroke-linecap:round;overflow:visible}.trk{stroke:#EEEEF1;stroke-width:22}.val{stroke:#D97757;stroke-width:22}.gv{position:absolute;left:0;right:0;bottom:6px;text-align:center;display:grid}.gv b{font-size:2em;line-height:1.1}.gv small{color:#6B6F78;font-size:.7em}
.caps{display:grid;gap:14px}.cap{display:grid;grid-template-columns:210px 1fr;align-items:center;gap:18px}.cap .bar em{position:absolute;top:-4px;bottom:-4px;left:80%;width:3px;background:#181C25;border-radius:2px}
.code{background:#181C25;color:#E6E7EA;border-radius:20px;padding:22px 26px;display:grid;gap:8px}.code.faded{background:#F5F5F7;color:#8A8D95}.code em{color:#E8957A}.arrow-down{text-align:center;color:#D97757;font-size:1.6em;line-height:1}
.xml{display:grid;gap:18px}.ln{display:flex;align-items:center;gap:18px}.tag{font-family:Consolas,monospace;color:#C15F3C;background:rgba(217,119,87,.12);border-radius:10px;padding:6px 12px;min-width:250px}.txt{display:block;height:14px;border-radius:8px;background:#E8E8EC}
.key{display:flex;align-items:center;gap:20px;background:#181C25;color:#fff;border-radius:22px;padding:24px 28px}.lock{width:44px;height:44px;fill:none;stroke:#D97757;stroke-width:1.9;flex:none}
.envs{display:flex;gap:12px;flex-wrap:wrap}.envs span{border:1.5px solid #E2E2E6;border-radius:999px;padding:8px 20px;color:#4F535D}.envs .on{border-color:#181C25;color:#181C25;font-weight:700}.envs .rot{margin-left:auto;border-style:dashed;border-color:#D97757;color:#C15F3C}
.json{background:#F5F5F7;border-radius:20px;padding:24px 26px;display:grid;gap:10px;border-left:6px solid #D97757}.ret{display:flex;justify-content:space-between;align-items:center;background:#181C25;color:#fff;border-radius:18px;padding:16px 22px}
.hub{position:relative;height:calc(var(--u)*300px)}.lines{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:#C9C9CF;stroke-width:2.5;stroke-dasharray:6 8}.lines path{vector-effect:non-scaling-stroke}
.client{position:absolute;left:0;top:50%;transform:translateY(-50%);background:#fff;border:2px solid #181C25;border-radius:16px;padding:12px 20px;font-weight:800}
.core{position:absolute;left:50%;top:50%;z-index:1;transform:translate(-50%,-50%);background:#181C25;color:#fff;font-weight:800;border-radius:24px;padding:22px 34px;font-size:1.3em;box-shadow:0 0 0 12px rgba(217,119,87,.16)}
.node{position:absolute;background:#F5F5F7;border:1.5px solid #E2E2E6;border-radius:14px;padding:10px 18px;font-family:Consolas,monospace;font-size:.85em}.node{right:0;transform:translateY(-50%);min-width:24%;text-align:center}.n0{top:11%}.n1{top:37%}.n2{top:63%}.n3{top:89%}
.term{background:#181C25;color:#E6E7EA;border-radius:22px;padding:22px 28px 28px;display:grid;gap:12px}.bar3{display:flex;gap:8px;margin-bottom:6px}.bar3 i{width:12px;height:12px;border-radius:50%;background:#3A4050}.bar3 i:first-child{background:#D97757}.pr{color:#D97757}.ok2{color:#E6E7EA}
.ret .ok{background:#D97757;color:#181C25}
.files{position:relative;height:calc(var(--u)*270px);margin:10px 30px 0 0}.file{position:absolute;inset:0;border-radius:22px;background:#F5F5F7;border:1.5px solid #E2E2E6}.file.b2{transform:translate(24px,-20px) rotate(3deg);opacity:.5}.file.b1{transform:translate(18px,-14px) rotate(1.5deg);opacity:.8}
.file.top{background:#fff;padding:28px 30px;display:grid;align-content:space-between;gap:12px;box-shadow:0 30px 60px -30px rgba(24,28,37,.3)}.fn{font-weight:700;color:#181C25;border-bottom:1.5px solid #E2E2E6;padding-bottom:12px}.file .txt{width:80%}.file .txt.s{width:55%}
.app{background:#fff;border:1.5px solid #E2E2E6;border-radius:24px;overflow:hidden}.tb{display:flex;gap:8px;align-items:center;background:#F5F5F7;padding:10px 20px;border-bottom:1.5px solid #E2E2E6}.tb i{width:12px;height:12px;border-radius:50%;background:#D5D5DA}.tb i:first-child{background:#D97757}.tb span{margin-left:14px}
.app .body{display:grid;grid-template-columns:92px 1fr}.side{background:#181C25;padding:22px 18px;display:grid;gap:14px;align-content:start}.side i{height:12px;border-radius:7px;background:#2B303B}.side i.on{background:#D97757}.side i.s{width:60%}
.main{padding:18px 24px;display:grid;gap:10px}.cx{display:flex;justify-content:space-between;align-items:center;background:#F5F5F7;border-radius:14px;padding:10px 16px}.sw{width:52px;height:28px;border-radius:99px;background:#D5D5DA;position:relative}.sw i{position:absolute;top:4px;left:4px;width:20px;height:20px;border-radius:50%;background:#fff}.sw.on{background:#D97757}.sw.on i{left:28px}.ext{justify-self:start;border:1.5px dashed #D97757;color:#C15F3C;border-radius:10px;padding:6px 14px}
.dif{padding:calc(var(--u)*18px) calc(var(--u)*22px);display:grid;gap:calc(var(--u)*10px)}.dif p{display:flex;align-items:center;gap:14px;border-radius:10px;padding:calc(var(--u)*8px) calc(var(--u)*14px);font:700 1em Consolas,monospace}.dif p i{display:block;height:12px;border-radius:7px}
.dif .del{background:#FBECEC;color:#B43C3C}.dif .del i{background:#EDC9C9}.dif .add{background:#E8F4EC;color:#2E7D4F}.dif .add i{background:#C3E2CE}
.acts{display:flex;gap:10px;margin-top:4px;font-size:.88em}.acts span{border:1.5px solid #E2E2E6;border-radius:10px;padding:calc(var(--u)*6px) calc(var(--u)*14px)}.acts .on{background:#181C25;color:#fff;border-color:#181C25}
.json.tt{padding:calc(var(--u)*22px) calc(var(--u)*26px);gap:calc(var(--u)*10px)}.hl{background:rgba(217,119,87,.16);border-radius:8px;margin:0 -10px;padding:2px 10px;font-weight:700}
.caret{display:inline-block;width:.55em;height:1.05em;background:#D97757;vertical-align:-.18em;margin-left:4px}
.menu{display:grid;gap:2px}.menu p{display:flex;justify-content:space-between;gap:20px;padding:6px 14px;margin:0 -14px;border-radius:10px}.menu p.on{background:#2B303B}.menu p.on .mono:first-child{color:#E8957A;font-weight:700}
.vs2{display:grid;grid-template-columns:1fr 1fr;gap:16px}.t2{background:#181C25;color:#E6E7EA;border-radius:18px;padding:calc(var(--u)*16px) calc(var(--u)*20px);display:grid;gap:6px;font-size:1em}.t2 .lbl{font:800 1.05em Manrope;color:#fff;margin-bottom:4px}
.join{height:calc(var(--u)*30px);margin:calc(var(--u)*-22px) 25% 0;border:2.5px solid #C9C9CF;border-top:0;border-radius:0 0 18px 18px}.shared{display:flex;justify-content:center;gap:12px;margin-top:calc(var(--u)*-22px - 2px)}.shared span{border:1.5px solid #E2E2E6;border-radius:12px;padding:8px 16px}.shared .on{background:rgba(217,119,87,.14);border-color:rgba(217,119,87,.5);font-weight:700}
.strm{display:grid;gap:10px;margin-left:18px;padding-left:22px;border-left:3px solid #EEEEF1}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.two>div{border-radius:18px;padding:calc(var(--u)*16px) calc(var(--u)*20px);display:grid;gap:6px;font-size:.92em;align-content:start}.two .sch{background:#F5F5F7}.two .out{background:#181C25;color:#E6E7EA}.two .out .mono em{color:#E8957A}.hd{font-weight:700;font-size:.8em;color:#8A8D95;margin-bottom:4px}
.tree{display:grid;grid-template-columns:auto 1fr;gap:calc(var(--u)*16px)}.tree>div{border-radius:18px;padding:calc(var(--u)*16px) calc(var(--u)*20px);display:grid;gap:8px;font-size:.92em;align-content:start}.ls{background:#F5F5F7}.ls .on{background:rgba(217,119,87,.16);border-radius:8px;margin:0 -10px;padding:0 10px;font-weight:700}.fm{border:1.5px solid #E2E2E6}
.envs.sm span{padding:calc(var(--u)*8px) calc(var(--u)*18px)}.envs em{font-style:normal;color:#8A8D95;align-self:center;font-size:.85em}
.sse{background:#F5F5F7;border-radius:18px;padding:18px 22px;display:grid;gap:8px}.sse .o{opacity:.45}
.bt{display:grid;gap:calc(var(--u)*8px)}.bt p{display:flex;justify-content:space-between;align-items:center;gap:14px;background:#F5F5F7;border-radius:14px;padding:calc(var(--u)*8px) calc(var(--u)*18px)}.bt p.st{padding:calc(var(--u)*12px) calc(var(--u)*18px);margin-bottom:calc(var(--u)*8px)}
.rs{border-radius:999px;padding:3px 14px;font-weight:700;font-size:.82em}.rs.s{background:rgba(217,119,87,.16)}.rs.e{background:#181C25;color:#fff}.rs.x{border:1.5px dashed #8A8D95;color:#4F535D}
.term.dn{padding:18px 26px;gap:8px}.dn p{display:flex;justify-content:space-between;align-items:center}.dn .ok{background:#D97757;color:#181C25}
.sb>div{gap:calc(var(--u)*12px)}.wl{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:14px}.sg{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}.sg i{height:16px;border-radius:5px;background:#E2E2E6}.sg i.f{background:#181C25}.wl:first-of-type .sg i.f{background:#D97757}
.e4{background:#D97757;color:#181C25;border-radius:8px;padding:1px 9px;margin-right:6px}
.chat{padding:calc(var(--u)*20px) calc(var(--u)*24px);display:grid;gap:calc(var(--u)*14px)}.chat p{border-radius:18px;padding:calc(var(--u)*12px) calc(var(--u)*18px)}.chat .me{justify-self:end;background:#F0EEEA;font-weight:600}
.chat .bot{display:grid;gap:10px;width:78%;background:#F5F5F7}.chat .bot i{display:block;height:12px;border-radius:7px;background:#DCDCE1}
.mdl{display:flex;gap:10px;border-top:1.5px solid #E2E2E6;padding-top:calc(var(--u)*14px)}.mdl span{border:1.5px solid #E2E2E6;border-radius:999px;padding:calc(var(--u)*6px) calc(var(--u)*18px);color:#4F535D;font-size:.9em}.mdl .on{background:#181C25;border-color:#181C25;color:#fff;font-weight:700}
.ws{display:grid;gap:calc(var(--u)*10px)}.ws p{display:grid;grid-template-columns:auto 1fr auto 18%;align-items:center;gap:16px;background:#F5F5F7;border-radius:14px;padding:calc(var(--u)*12px) calc(var(--u)*18px)}.ws p b{font-weight:700}
.ws p.h{display:flex;background:none;padding:0 4px 4px}.ws .sl{margin-left:auto;border:1.5px dashed #D97757;color:#C15F3C;border-radius:10px;padding:3px 12px;font-size:.8em}
.ky{width:1.1em;height:1.1em;fill:none;stroke:#8A8D95;stroke-width:2.2;stroke-linecap:round}.ws p.on .ky{stroke:#D97757}.kt{font-size:.74em;color:#4F535D;border:1.5px solid #E2E2E6;background:#fff;border-radius:8px;padding:2px 10px}.ws .bar{height:14px}.ws p.on .bar i{background:#D97757}
.pdfr{display:grid;grid-template-columns:1fr 26%;gap:18px;align-items:stretch}.pg{position:relative;background:#fff;border:1.5px solid #E2E2E6;border-radius:12px;padding:calc(var(--u)*46px) 16px 16px;display:grid;gap:10px;align-content:start;box-shadow:0 20px 40px -24px rgba(24,28,37,.35)}
.pg i{display:block;height:10px;border-radius:6px;background:#E8E8EC}.pg i.s{width:64%}.pg i.hl{background:#D97757;opacity:.75;box-shadow:0 0 0 5px rgba(217,119,87,.18)}.pt{position:absolute;top:12px;left:14px;background:#181C25;color:#fff;border-radius:7px;padding:1px 9px;font:800 .7em Manrope}
.untr{position:relative;margin:10px -12px 0;padding:8px 12px;border:2px dashed #D97757;border-radius:10px;background:rgba(217,119,87,.10)}.untr b{position:absolute;right:10px;top:-.85em;background:#fff;border:1.5px solid rgba(217,119,87,.6);color:#C15F3C;border-radius:999px;padding:0 10px;font:700 .76em Manrope;line-height:1.5}
.shd{width:1.25em;height:1.25em;fill:none;stroke:#D97757;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vertical-align:-.28em;margin-right:.5em}
.rsp{display:grid;gap:calc(var(--u)*10px)}.rsp p{display:flex;align-items:center;gap:16px;border-radius:14px;padding:calc(var(--u)*12px) calc(var(--u)*18px)}.rsp .tk{background:#F0F0F2;color:#8A8D95}.dots{display:flex;gap:7px}.dots i{width:9px;height:9px;border-radius:50%;background:#C7C9D1}.tk .dim{margin-left:auto;font-size:.8em}
.rsp .tx{border:1.5px solid #E2E2E6;flex-wrap:wrap}.rsp .tx .mono{font-weight:700;width:100%}.rsp .tx i{display:block;height:12px;border-radius:7px;background:#DCDCE1}
.eff{display:grid;gap:calc(var(--u)*12px);background:#181C25;color:#E6E7EA;border-radius:18px;padding:calc(var(--u)*16px) calc(var(--u)*22px)}.eff .mono em{color:#E8957A}
.trk2{display:grid;grid-template-columns:repeat(5,1fr);position:relative}.trk2:before{content:"";position:absolute;left:10%;right:10%;top:7px;height:3px;background:#3A4050}.trk2 span{position:relative;display:grid;justify-items:center;gap:8px;font:600 .8em "Cascadia Mono",Consolas,monospace;color:#8A8D95}
.trk2 i{width:17px;height:17px;border-radius:50%;background:#181C25;border:3px solid #4F535D}.trk2 .on{color:#fff;font-weight:700}.trk2 .on i{background:#D97757;border-color:#D97757;box-shadow:0 0 0 6px rgba(217,119,87,.25)}
.fa{font-family:Vazirmatn,sans-serif;direction:rtl;unicode-bidi:isolate}
.dtop{display:flex;align-items:center;gap:14px;font-weight:600}.dtop .lock{width:1.5em;height:1.5em}.off{margin-left:auto;background:rgba(217,119,87,.14);border:1.5px solid rgba(217,119,87,.5);color:#B4532F;border-radius:999px;padding:3px 16px;font-weight:700;font-size:.85em}
.dr{display:grid;gap:calc(var(--u)*8px)}.dr p{display:grid;grid-template-columns:1fr 17% 33%;align-items:center;gap:16px;background:#F5F5F7;border-radius:14px;padding:calc(var(--u)*10px) calc(var(--u)*18px)}
.dr p.h{background:none;padding:0 calc(var(--u)*18px);color:#8A8D95;font-size:.72em;font-weight:600}.dr .yn{justify-self:start;border-radius:999px;padding:1px 14px;font:700 .8em Manrope}.dr .y{background:rgba(217,119,87,.18)}.dr .n{border:1.5px dashed #8A8D95;color:#4F535D}
.dr .rt{text-align:right}.dr p.h span:last-child{text-align:right}.dr p.on{background:#fff;border:2px solid #D97757}.dr p.on .rt{color:#C15F3C;font-weight:700}
.gm{display:grid;grid-template-columns:1fr 1fr;gap:16px}.gm>div{border-radius:18px;padding:calc(var(--u)*18px) calc(var(--u)*20px);display:grid;gap:6px;align-content:start;font-size:.84em;background:#F5F5F7}.gm>div+div{background:#fff;border:1.5px solid #E2E2E6}
.gm .gh{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:6px}.gm .gh b{font-weight:800;font-size:1.15em}.gm .gh .mono{font-size:.76em}
.gm .gf{display:flex;align-items:center;gap:10px;margin-top:8px;padding-top:12px;border-top:1.5px solid #E2E2E6}.gm .gf em{font-style:normal;color:#8A8D95;font-size:.8em}.gm .gf .mono{background:#181C25;color:#fff;border-radius:8px;padding:2px 12px;font-weight:700}
.tgc{background:#F5F5F7;border-radius:22px;padding:calc(var(--u)*16px) calc(var(--u)*22px) calc(var(--u)*20px);display:grid;gap:calc(var(--u)*12px)}.tgc p{margin:0}
.tgh{display:flex;align-items:center;gap:12px;padding-bottom:calc(var(--u)*12px);border-bottom:1.5px solid #E2E2E6}.tgh .av{width:1.5em;height:1.5em;border-radius:50%;background:#181C25;box-shadow:inset 0 0 0 .38em #181C25,inset 0 0 0 1em #D97757}.tgh small{color:#8A8D95;font-size:.8em}
.tgc .u{justify-self:end;background:#181C25;color:#fff;border-radius:18px 18px 6px 18px;padding:calc(var(--u)*10px) calc(var(--u)*20px);font-weight:700}
.tgc .b{justify-self:start;max-width:86%;background:#fff;border:1.5px solid #E2E2E6;border-radius:18px 18px 18px 6px;padding:calc(var(--u)*12px) calc(var(--u)*20px);line-height:1.6;font-weight:500}
.rg{display:grid;grid-template-columns:1fr 1fr;gap:14px}.rg p{display:grid;gap:4px;border-radius:16px;padding:calc(var(--u)*12px) calc(var(--u)*18px);border:1.5px solid #E2E2E6;background:#fff}.rg small{color:#8A8D95;font:600 .7em "Cascadia Mono",Consolas,monospace}
.rg .fa{font-weight:700;text-align:right}.rg p.on{border:2px solid #D97757;background:rgba(217,119,87,.08)}.rg p:not(.on){opacity:.75}
.an{display:grid;gap:calc(var(--u)*12px);background:#181C25;color:#A9ADB6;border-radius:18px;padding:calc(var(--u)*16px) calc(var(--u)*20px)}.an p{display:flex;align-items:center;justify-content:space-between;gap:20px}.ln2{flex:1;display:grid;gap:10px;justify-items:end}.ln2 i{display:block;width:100%;height:12px;border-radius:7px;background:#3A4050}.ln2 i.s{width:58%}
.gmb{font-size:.84em}.cite{white-space:nowrap;display:inline-flex;align-items:center;gap:12px;background:#D97757;color:#181C25;border-radius:10px;padding:3px 14px}.cite b{font-weight:800}.cite .mono{font-size:.8em;font-weight:700}
/* og layout */
.og .req .fa{font-size:.84em}.og .panel:has(.rg),.og .panel:has(.dr){padding:calc(var(--u)*32px)}.og .dr+.code{padding:14px 22px}.og .gm>div{font-size:.8em}
.og .panel{width:calc(var(--u)*700px)}
.og .two>div{font-size:.8em}.og .tree>div{font-size:.86em}
.og .word{display:none}
.og .ogx{display:none}.og .pdfr{grid-template-columns:1fr 20%;gap:12px}.og .pdfr .json{font-size:.86em;padding:18px 20px}.og .panel:has(.eff){padding:calc(var(--u)*32px)}.og .eff{gap:4px}.og .rsp .tx{flex-wrap:nowrap}.og .rsp .tx .mono{width:auto}
.og .title{position:absolute;right:var(--pad);left:auto;bottom:var(--pad);width:62%;direction:rtl;text-align:right;font:800 44px/1.5 Manrope,Vazirmatn;color:#181C25;text-wrap:balance}
.og .band{bottom:calc(var(--pad) + 160px)}
.og .brand{position:absolute;left:var(--pad);top:calc(var(--pad) + 74px);font:800 24px/1 Vazirmatn;direction:rtl;color:#4F535D}
`;

const MARK = `<svg class="mark" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="#181C25"/><path d="m16 6.5 8.2 9.5-8.2 9.5L7.8 16 16 6.5Z" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M12.2 16h7.6" stroke="#D97757" stroke-width="2.4" stroke-linecap="round"/></svg>`;

function page(p, og) {
  const key = M[p.slug] ? p.slug : CLUSTER_FALLBACK[p.cluster] || 'claude-api';
  const m = M[key];
  const [w, h, u, pad] = og ? [1200, 630, 0.74, 56] : [1600, 900, 1, 80];
  const t0 = String(p.title || '').replace(/[؟?].*$/, '؟');
  const title = t0.length <= 80 ? t0 : t0.slice(0, 80).replace(/\s+\S*$/, '') + '…'; // never cut mid-word
  return `<!doctype html><html><head><meta charset="utf-8"><style>:root{--w:${w}px;--h:${h}px;--u:${u};--pad:${pad}px}${CSS}</style></head>
<body><div class="cv ${og ? 'og' : ''}"><div class="glow"></div><div class="grid"></div>
${og ? `<span class="pill"><i></i>${esc(p.cluster)}</span>` : ''}${MARK}
<div class="band"><div class="panel">${m.html}</div></div>
<div class="word" style="--ws:${Math.round(Math.min(128, 1500 / Math.max(6, (m.word[0] + ' ' + m.word[1] + (m.arrow ? '  ' : '')).trim().length) ))}px">${m.word[0] ? `<span>${esc(m.word[0])} </span>` : ''}${m.arrow ? '<svg class="arw" viewBox="0 0 48 24"><path d="M2 12h40M32 3l10 9-10 9"/></svg>' : ''}<b>${esc(m.word[1])}</b></div>
${og ? `<div class="brand">کلاود ایران · بلاگ مستقل</div><div class="title">${esc(title)}</div>` : ''}
</div></body></html>`;
}

mkdirSync(path.join(ROOT, 'public', 'img', 'blog'), { recursive: true });
mkdirSync(path.join(ROOT, 'public', 'og'), { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'] });
const tab = await browser.newPage();
const tmp = path.join(os.tmpdir(), 'claudeiran-cover.html');
for (const p of posts.filter(p => !only || p.slug === only)) {
  for (const og of [false, true]) {
    const [w, h] = og ? [1200, 630] : [1600, 900];
    writeFileSync(tmp, page(p, og));
    await tab.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await tab.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle0' });
    await tab.evaluate(() => document.fonts.ready);
    const png = await tab.screenshot({ type: 'png' });
    if (og) await sharp(png).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(ROOT, 'public', 'og', `${p.slug}.jpg`));
    else {
      await sharp(png).webp({ quality: 82, effort: 6 }).toFile(path.join(ROOT, 'public', 'img', 'blog', `${p.slug}.webp`));
      await sharp(png).resize({ width: 800 }).webp({ quality: 80, effort: 6 }).toFile(path.join(ROOT, 'public', 'img', 'blog', `${p.slug}-800.webp`));
    }
  }
  console.log(`cover: ${p.slug}`);
}
await browser.close();
