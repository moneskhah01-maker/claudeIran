---
slug: claude-code
title: Claude Code چیست؟ راهنمای نصب، احراز هویت و کار تیمی با کلود کد
seoTitle: Claude Code چیست؟ نصب، کلید API و استفادهٔ تیمی
description: Claude Code (کلود کد) چیست و چه فرقی با Claude API دارد؟ نصب رسمی، ورود با حساب یا کلید API، CLAUDE.md، مجوزها و سازوکار کنترل مصرف در تیم.
excerpt: ابزار کدنویسی عاملی Anthropic از نصب تا کار تیمی: احراز هویت، مجوزها، CLAUDE.md، اسکیل‌ها و MCP و سازوکار کنترل مصرف.
cluster: توسعه
keywords: Claude Code چیست, کلود کد, کلاد کد, نصب Claude Code, Claude Code با کلید API, CLAUDE.md, Claude Code و Claude API
date: 2026-11-30
updated: 2026-11-30
---

Claude Code چیست؟ کوتاه‌ترین جواب این است: Claude با اجازهٔ دسترسی به ترمینال و فایل‌های پروژهٔ شما. همین دسترسی Claude Code (کلود کد) را از یک چت‌بات کدنویس جدا می‌کند، چون خودش کد را می‌خواند، فایل‌ها را ویرایش می‌کند و تست‌ها را اجرا می‌کند. و همین دسترسی است که تیم‌ها را دربارهٔ امنیت و مصرف به فکر می‌اندازد.

در این راهنما می‌بینیم Claude Code دقیقاً چیست، چه نسبتی با Claude API دارد، چطور از منبع رسمی نصب و احراز هویت می‌شود، اولین جلسه با آن چه شکلی است و چطور با مجوزها، CLAUDE.md و چند سازوکار ساده، آن را در تیم مهار کنیم.

> **نکته:** کلاود ایران سرویسی مستقل و در مرحلهٔ پیش‌عرضه است و هیچ وابستگی‌ای به Anthropic ندارد. فرمان‌ها، نام تنظیمات و رفتار حالت‌های مجوز در این مقاله طبق [مستندات رسمی Claude Code](https://code.claude.com/docs/en/overview) در آخرین بازبینی (۹ آذر ۱۴۰۵) است. این ابزار زود به‌زود به‌روز می‌شود؛ پیش از استفاده در تیم، صفحه‌های رسمی را دوباره چک کنید.

## Claude Code (کلاد کد) چیست؟

Claude Code ابزار کدنویسی عاملی (agentic) شرکت Anthropic است. مستندات رسمی آن را ابزاری معرفی می‌کند که کد شما را می‌خواند، فایل‌ها را ویرایش می‌کند، فرمان اجرا می‌کند و با ابزارهای توسعهٔ شما یکپارچه می‌شود. فرقش با افزونه‌های تکمیل خودکار کد این است که فقط سطر بعدی را پیشنهاد نمی‌دهد. یک کار کامل را می‌گیرد، مثلاً «تست‌های ماژول احراز هویت را بنویس، اجرا کن و خطاها را رفع کن»، و قدم‌به‌قدم تا انجامش پیش می‌رود.

### از پیشنهاد کد تا انجام کار: معنی «عاملی»

در چت معمولی، کد را کپی می‌کنید و تغییر را خودتان اعمال می‌کنید. در Claude Code، مدل خودش تصمیم می‌گیرد کدام فایل را باز کند، چه تغییری بدهد و برای اطمینان کدام فرمان را اجرا کند. شما هدف را می‌گویید و در نقاط حساس اجازه می‌دهید یا نمی‌دهید.

### Claude Code در کجاها اجرا می‌شود

طبق مستندات، همهٔ محیط‌ها به یک موتور مشترک وصل‌اند، پس CLAUDE.md، تنظیمات و سرورهای MCP مخزن در همه‌شان کار می‌کند:

| محیط | مناسب برای | نکته |
|---|---|---|
| ترمینال (CLI) | کامل‌ترین تجربه، اسکریپت و CI | فرمان `claude` در پوشهٔ پروژه |
| VS Code و Cursor | دیدن diff کنار کد و ارجاع به فایل با @ | افزونهٔ رسمی از بازار افزونه‌ها |
| JetBrains (IntelliJ، PyCharm و…) | تیم‌هایی که در این IDEها کار می‌کنند | پلاگین به نصب جداگانهٔ CLI نیاز دارد |
| اپ دسکتاپ (تب Code) | کار بدون ترمینال و چند جلسهٔ موازی | CLI جدا لازم ندارد |
| وب، همان «کلود کد وب» (`claude.ai/code`) | کار طولانی روی مخزن‌هایی که محلی ندارید | جلسه روی ماشین ابری اجرا می‌شود |

نصب خود اپ دسکتاپ، افزونه‌ها و سرورهای MCP محلی آن را در [راهنمای Claude Desktop](/blog/claude-desktop/) جدا توضیح داده‌ایم.

### Claude Code، Claude API و چت claude.ai چه فرقی دارند؟

این سه محصول از مدل‌های یکسان استفاده می‌کنند، ولی کارشان فرق دارد:

| | چت claude.ai | Claude API | Claude Code |
|---|---|---|---|
| چیست | رابط گفت‌وگو در وب و اپ | رابط برنامه‌نویسی (Messages API) | ابزار آمادهٔ کدنویسی عاملی |
| حلقهٔ ابزار را چه کسی اجرا می‌کند | خود سرویس | کد شما | خود Claude Code، روی ماشین شما |
| دسترسی به فایل و ترمینال | فقط فایل‌هایی که بارگذاری می‌کنید | هرچه کد شما در اختیارش بگذارد | فایل‌های پروژه و shell، با مجوز شما |
| خروجی | پاسخ و فایل در گفت‌وگو | پاسخ ساختاریافته برای برنامهٔ شما | تغییر واقعی در فایل، commit و pull request |
| مناسب برای | پرسش، نوشتن، تحلیل | ساخت محصول و سرویس | توسعهٔ روزمرهٔ نرم‌افزار |

### چه کارهایی از آن برمی‌آید و چه کارهایی نه

مستندات این کارها را نمونه می‌آورد: نوشتن تست، رفع خطاهای lint، حل تعارض merge، به‌روز کردن وابستگی‌ها، ردگیری باگ از روی پیام خطا، و ساختن commit و pull request. ولی Claude Code جای بازبینی کد را نمی‌گیرد. مسئولیت هر تغییر با کسی است که تأییدش کرده؛ diff را بخوانید و تست‌ها را خودتان ببینید.

## Claude Code چطور کار می‌کند و چه نسبتی با Claude API دارد؟

Claude Code در اصل یک «هارنس» (harness) است: لایه‌ای که مدل Claude را به ابزارهای محلی وصل می‌کند و زمینه و مجوزها را مدیریت می‌کند. وقتی با حساب Anthropic یا کلید Console کار می‌کنید، زیر این لایه همان [Claude API و Messages API](/blog/claude-api/) کار می‌کند؛ با ارائه‌دهندهٔ ابری، درخواست‌ها به همان ابر می‌روند.

### حلقهٔ کار: زمینه، ابزار، مجوز، اجرا، بررسی

```text
  developer: "fix the failing login test"
      │
      ▼
┌──────────────── Claude Code (on your machine) ────────────────┐
│ context: CLAUDE.md + files read so far + conversation         │
│ tools:   Read · Edit · Bash · Grep · WebFetch …               │
│                                                               │
│   request ─────────────▶ Messages API (Claude model)          │
│                               │                               │
│   tool_use: Edit auth.ts ◀────┘                               │
│        │                                                      │
│        ▼                                                      │
│   permission check (mode + allow / ask / deny rules)          │
│        │ allowed                                              │
│        ▼                                                      │
│   run tool locally ──▶ tool_result ──▶ next request …         │
│                                                               │
│   … until the model answers or the change is done             │
└───────────────────────────────────────────────────────────────┘
        ▲ extended by: skills · hooks · MCP servers · subagents
```

1. درخواست شما همراه با CLAUDE.md و زمینهٔ فعلی به مدل می‌رود.
2. مدل درخواست استفاده از یک ابزار را برمی‌گرداند، مثلاً اجرای `npm test`.
3. Claude Code آن را با حالت مجوز و قواعد شما می‌سنجد و در صورت لزوم می‌پرسد.
4. ابزار روی ماشین شما اجرا می‌شود و نتیجه به مدل برمی‌گردد، تا کار تمام شود یا با Escape متوقفش کنید.

### همان مدل‌ها و همان tool use، با ابزارهای آماده

اگر [حلقهٔ tool use در Claude](/blog/claude-tool-use/) را خوانده باشید، این تصویر آشناست: `tool_use`، اجرای ابزار، `tool_result` و دور بعد. فرق این است که در Claude Code ابزارها را خودتان تعریف نمی‌کنید. خواندن و ویرایش فایل، جست‌وجو و اجرای فرمان shell آماده‌اند، و مدیریت زمینه و سیستم مجوز هم ساخته شده است.

### کی Claude Code و کی کد خودتان روی API

اگر کار، توسعهٔ نرم‌افزار روی مخزن کد است، Claude Code آماده‌ترین گزینه است. اگر قابلیتی هوشمند در محصول خودتان می‌سازید، مثلاً ربات پشتیبانی، کد خودتان روی Claude API راه درست است، چون کنترل ورودی، خروجی و هزینه با شماست. میان این دو، Agent SDK قرار دارد: طبق مستندات، همان ابزارها و قابلیت‌های Claude Code به شکل کتابخانه، برای ساختن ایجنت خودتان.

## نصب Claude Code از منبع رسمی

پیش از نصب، [صفحهٔ رسمی پیش‌نیازها](https://code.claude.com/docs/en/setup#system-requirements) را ببینید. در زمان نوشتن، مستندات macOS نسخهٔ ۱۳ به بعد، ویندوز ۱۰ (نسخهٔ ۱۸۰۹ به بعد) یا Windows Server ۲۰۱۹، اوبونتو ۲۰٫۰۴، دبیان ۱۰ یا Alpine ۳٫۱۹ به بعد، دست‌کم ۴ گیگابایت رم و یکی از shellهای Bash، Zsh، PowerShell یا CMD را می‌خواهد.

### نصب‌کنندهٔ بومی (روش پیشنهادی)

نصب‌کنندهٔ بومی (native installer) روش پیشنهادی مستندات است، به Node.js نیاز ندارد و در پس‌زمینه خودکار به‌روز می‌شود:

```bash
# macOS, Linux, WSL
curl -fsSL https://claude.ai/install.sh | bash

# Windows PowerShell
irm https://claude.ai/install.ps1 | iex

# Windows CMD
curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd
```

روی ویندوز، نصب Git for Windows پیشنهاد می‌شود تا Claude Code بتواند از ابزار Bash استفاده کند؛ بدون آن، PowerShell به‌جای shell به کار می‌رود.

### Homebrew، WinGet و مدیر بسته‌های لینوکس

```bash
# macOS (Homebrew): stable channel; use claude-code@latest for every release
brew install --cask claude-code

# Windows (WinGet)
winget install Anthropic.ClaudeCode

# npm, alternative only: needs Node.js 22+, never with sudo
npm install -g @anthropic-ai/claude-code@latest
```

طبق مستندات فعلی، نصب با Homebrew و WinGet خودکار به‌روز نمی‌شود و باید هر از گاهی `brew upgrade claude-code` یا `winget upgrade Anthropic.ClaudeCode` را اجرا کنید. برای لینوکس مخزن‌های امضاشدهٔ apt، dnf و apk هم هست. npm فقط مسیر جایگزین است.

### بررسی نصب و به‌روزرسانی

```bash
claude --version   # prints the installed version
claude doctor      # read-only diagnostics: install health, settings errors, last update
claude update      # apply an update now
```

برای تیم‌ها، تنظیم `autoUpdatesChannel` با مقدار `"stable"` نسخه‌ای حدوداً یک‌هفته‌ای و بدون انتشارهای مشکل‌دار می‌دهد.

### چرا فقط از منبع رسمی نصب کنیم

Claude Code با دسترسی کامل کاربر شما به فایل‌ها و ترمینال اجرا می‌شود، پس نسخه‌ای که از اسکریپت یا مخزن غیررسمی بیاید می‌تواند از خواندن کلیدها تا فرستادن کد به بیرون هر کاری بکند. فقط از فرمان‌های بالا نصب کنید. هر انتشار یک `manifest.json` امضاشده با کلید GPG شرکت Anthropic دارد و روش تأیید امضا در صفحهٔ setup آمده است.

## احراز هویت: حساب یا کلید API

بعد از نصب، با اجرای `claude` یک پنجرهٔ مرورگر برای ورود باز می‌شود. مستندات انواع حساب و روش‌های زیر را فهرست می‌کند:

| روش | مناسب برای | صورتحساب به شکل سازوکار | کنترل مدیر |
|---|---|---|---|
| حساب اشتراکی Claude | توسعه‌دهندهٔ تنها | سهمیهٔ اشتراک | ندارد |
| Claude for Teams یا Enterprise | بیشتر تیم‌ها (توصیهٔ مستندات) | سهمیهٔ هر صندلی، با امکان مصرف اضافه زیر سقف خرج | پنل مدیر claude.ai، تنظیمات مدیریت‌شده، SSO |
| Claude Console | سازمان‌هایی که صورتحساب API می‌خواهند | توکنی | workspace، نقش‌ها، سقف خرج و سقف نرخ |
| کلید API در محیط یا `apiKeyHelper` | CI، اسکریپت، کلید چرخشی | توکنی، به حساب صاحب کلید | سیاست کلید و secret manager سازمان |
| ارائه‌دهندهٔ ابری (Amazon Bedrock، Agent Platform در Google Cloud، Microsoft Foundry) | سازمان‌هایی که روی همان ابر هستند | صورتحساب همان ابر | بودجه و دسترسی‌های همان ابر |
| gateway سازمانی (Claude apps gateway) | ورود با SSO و مسیریابی متمرکز | بسته به ارائه‌دهندهٔ پشت gateway | سقف خرج هر کاربر در gateway |

در Console، نقش **Claude Code** فقط اجازهٔ ساخت کلید Claude Code را می‌دهد و نقش **Developer** هر نوع کلیدی را. جزئیات هر روش در [صفحهٔ رسمی احراز هویت Claude Code](https://code.claude.com/docs/en/iam) آمده است.

### استفاده با کلید API: `ANTHROPIC_API_KEY`

اگر متغیر محیطی `ANTHROPIC_API_KEY` تنظیم شده باشد، Claude Code در حالت تعاملی یک بار می‌پرسد که از این کلید استفاده کند یا نه و انتخاب شما را به خاطر می‌سپارد. در حالت غیرتعاملی (`-p`) کلید همیشه استفاده می‌شود. کلید را از secret manager بخوانید، نه از فایلی داخل مخزن؛ قواعد کلی‌اش را در [نگهداری امن کلید API در تیم](/blog/api-key-security/) نوشته‌ایم.

```bash
# Read the key from your secret store, never from a file inside the repo
export ANTHROPIC_API_KEY="$(your-secret-cli get claude-code-dev-key)"
cd your-project
claude
```

### `apiKeyHelper` برای کلید چرخشی و vault

برای کلیدهای کوتاه‌عمر، تنظیم `apiKeyHelper` اسکریپتی را اجرا می‌کند که کلید را از vault می‌خواند و چاپ می‌کند؛ Claude Code در شرایط مشخص‌شده در مستندات آن را دوباره اجرا می‌کند.

```json
{
  "apiKeyHelper": "/opt/team-tools/get-claude-key.sh"
}
```

```bash
#!/bin/bash
# /opt/team-tools/get-claude-key.sh
# Print only the key on stdout. Example backend: HashiCorp Vault.
vault kv get -field=api_key secret/claude-code/dev
```

طبق مستندات فعلی، این دو روش در CLI، افزونهٔ VS Code، Agent SDK و GitHub Actions کار می‌کنند؛ اپ دسکتاپ و جلسه‌های ابری آن‌ها را نمی‌خوانند.

### وقتی چند اعتبارنامه هست: ترتیب اولویت و `/status`

ترتیب انتخاب اعتبارنامه طبق مستندات، از بالا به پایین:

1. اعتبارنامهٔ ارائه‌دهندهٔ ابری، وقتی `CLAUDE_CODE_USE_BEDROCK`، `CLAUDE_CODE_USE_VERTEX` یا `CLAUDE_CODE_USE_FOUNDRY` تنظیم شده باشد (مستندات فعلی سرویس گوگل را Agent Platform می‌نامد، ولی نام متغیر هنوز `VERTEX` دارد)
2. متغیر `ANTHROPIC_AUTH_TOKEN` (برای gateway و proxy با توکن bearer)
3. متغیر `ANTHROPIC_API_KEY`
4. خروجی اسکریپت `apiKeyHelper`
5. متغیر `CLAUDE_CODE_OAUTH_TOKEN` (توکن بلندمدتی که `claude setup-token` می‌سازد)
6. پروفایل Anthropic و اعتبارنامه‌های federation
7. ورود حساب با `/login`

دام رایج: اگر با حساب وارد شده‌اید ولی `ANTHROPIC_API_KEY` هم در محیط مانده، بعد از تأیید، کلید مقدم می‌شود. با `unset ANTHROPIC_API_KEY` به حساب برگردید و با `/status` ببینید کدام روش فعال است.

## اولین جلسه و CLAUDE.md

### شروع در پوشهٔ پروژه

```bash
cd your-project
claude                                   # interactive session in this folder
claude "explain the folder structure"    # start with a first prompt
claude --permission-mode plan            # explore and plan before any edit
```

جلسهٔ اول را با پرسش‌های فقط‌خواندنی شروع کنید: «ساختار پروژه را توضیح بده» یا «فرمان تست این مخزن چیست؟». بعد سراغ کار کوچک و قابل‌بررسی بروید. درخواست مشخص («اعتبارسنجی ورودی را به تابع login در `auth.ts` اضافه کن») نتیجهٔ بهتری می‌دهد و فایل‌های کمتری می‌خواند؛ اصولش را در [درخواست دقیق و ساختاریافته](/blog/claude-prompt-engineering/) آورده‌ایم.

### CLAUDE.md: دستورالعمل پایدار پروژه

CLAUDE.md فایلی Markdown است که Claude Code در شروع هر جلسه می‌خواند: فرمان build و تست، قواعد کد و هر چیزی که مدل خودش از کد نمی‌فهمد. فرمان `/init` کد را تحلیل می‌کند و یک CLAUDE.md اولیه می‌سازد؛ اگر فایل از قبل باشد، پیشنهاد بهبود می‌دهد.

```markdown
# Project: orders-service

## Commands
- Install: `npm ci`
- Test: `npm test` (run before every commit)
- Lint: `npm run lint`

## Code rules
- TypeScript strict mode; no `any` in new code
- Keep handlers in `src/routes/`, business logic in `src/services/`
- Every new endpoint needs a test in `tests/`

## Boundaries
- Never read or print `.env` or anything under `secrets/`
- Do not run database migrations; ask the user instead
- Do not push or open pull requests unless asked
```

فایل پروژه در `./CLAUDE.md` یا `./.claude/CLAUDE.md` می‌نشیند و در git با تیم مشترک است. ترجیحات شخصی در `~/.claude/CLAUDE.md` و یادداشت شخصی همان پروژه در `CLAUDE.local.md` (داخل `.gitignore`) می‌آید. مستندات توصیه می‌کند هر CLAUDE.md زیر ۲۰۰ خط بماند، چون فایل بلندتر زمینه را اشغال می‌کند و پایبندی مدل را کم می‌کند.

> **هشدار:** CLAUDE.md رفتار مدل را هدایت می‌کند، ولی قفل امنیتی نیست. طبق مستندات، قواعد مجوز را خود Claude Code اعمال می‌کند، نه مدل. جملهٔ «.env را نخوان» در CLAUDE.md خوب است، ولی قاعدهٔ `deny` در `settings.json` است که واقعاً جلوی ابزار را می‌گیرد.

### حالت plan برای کارهای بزرگ

برای تغییرهای چندفایلی، با `Shift+Tab` به حالت plan بروید تا Claude Code فقط بخواند و برنامه بدهد و پیش از تأیید شما چیزی را ویرایش نکند. اگر مسیر اشتباه بود، با Escape متوقفش کنید و با `/rewind` برگردید.

## مجوزها و امنیت در Claude Code

### شش حالت مجوز و کی کدام را بزنیم

| حالت | رفتار | کی | هشدار |
|---|---|---|---|
| `default` (در CLI با نام مستعار `manual`) | خواندن فایل‌های پوشهٔ کاری آزاد، پیش از ویرایش و بیشتر فرمان‌ها می‌پرسد | مخزن ناآشنا، کار حساس | امن‌ترین نقطهٔ شروع |
| `acceptEdits` | ویرایش فایل و فرمان‌های رایج فایل (مثل `mkdir` و `mv`) داخل پوشهٔ کاری بدون پرسش | کار روان روی مخزن آشنا با git تمیز | diff را بعداً بازبینی کنید |
| `plan` | خواندن و فرمان‌های کاوش، بدون ویرایش کد تا تأیید برنامه | تغییرهای بزرگ و چندفایلی | ویرایش تا تأیید مسدود است |
| `auto` | یک مدل طبقه‌بند (classifier) پیش از اجرا هر کار را می‌سنجد | کاهش پرسش‌ها در کار روزمره | طبق مستندات، ایمنی را تضمین نمی‌کند |
| `dontAsk` | هر چیزی که نیاز به پرسش داشت، رد می‌شود | CI و اسکریپت قفل‌شده | فقط ابزارهای از پیش مجاز اجرا می‌شوند |
| `bypassPermissions` | همه‌چیز بدون پرسش | فقط کانتینر یا VM ایزوله | هیچ محافظتی در برابر prompt injection ندارد |

حالت را در جلسه با `Shift+Tab`، در شروع با پرچم `--permission-mode` و به‌طور پیش‌فرض با `permissions.defaultMode` در تنظیمات عوض می‌کنید. قاعدهٔ `deny` در همهٔ حالت‌ها، حتی `bypassPermissions`، اعمال می‌شود.

> **نکته:** این بخش نسخه‌حساس است؛ طبق مستندات در آخرین بازبینی (۹ آذر ۱۴۰۵): از نسخهٔ ۲٫۱٫۲۸۳ به بعد، جلسه‌های تعاملی ترمینال و VS Code به‌طور پیش‌فرض در حالت `auto` شروع می‌شوند و اگر `auto` برای جلسه در دسترس نباشد، حالت `default` جایش را می‌گیرد. اجراهای غیرتعاملی (`claude -p`) و Agent SDK در `default` شروع می‌شوند. `auto` و `bypassPermissions` از `.claude/settings.json` و `.claude/settings.local.json` پروژه اثر ندارند تا مخزن نتواند حالت سهل‌گیر را تحمیل کند، و افزونهٔ VS Code حالت شروع را اصلاً از تنظیمات پروژه نمی‌خواند و تنظیم `claudeCode.initialPermissionMode` خودش را دارد. اگر می‌خواهید در ترمینال پیش از هر ویرایش پرسیده شود، `permissions.defaultMode` را `default` بگذارید.

### قواعد allow، ask و deny در `settings.json`

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "defaultMode": "default",
    "allow": [
      "Bash(npm test)",
      "Bash(npm run lint)",
      "Bash(npm run test *)"
    ],
    "ask": [
      "Bash(git push *)"
    ],
    "deny": [
      "Read(./.env)",
      "Read(./.env.*)",
      "Read(./secrets/**)",
      "Bash(curl *)"
    ]
  }
}
```

این فایل در `.claude/settings.json` پروژه commit می‌شود تا همهٔ تیم یک قاعده داشته باشند. قواعد به این ترتیب سنجیده می‌شوند: اول deny، بعد ask، بعد allow، و اولین تطابق تصمیم می‌گیرد. پس یک allow دقیق‌تر نمی‌تواند استثنایی در یک deny کلی باز کند. قواعد را در جلسه با `/permissions` می‌بینید و ویرایش می‌کنید، و قواعد allow پروژه فقط بعد از اینکه پوشه را «مورد اعتماد» (workspace trust) اعلام کردید اعمال می‌شوند.

> **نکته:** مستندات صریحاً می‌گوید قاعدهٔ `Read` جلوی ابزارهای فایل Claude را می‌گیرد، ولی اسکریپتی که خودش فایل را باز می‌کند یا فرمانی مثل `grep -r` که نام فایل را نمی‌آورد، از آن رد می‌شود. الگوهای Bash هم شکننده‌اند: `Bash(curl *)` فرمان `/usr/bin/curl` یا `sh -c` را نمی‌گیرد. برای مرز سخت، sandbox سیستم‌عامل را روشن کنید.

### سلسله‌مراتب تنظیمات

از بالاترین اولویت به پایین: تنظیمات مدیریت‌شده (managed) که سازمان مستقر می‌کند و هیچ فایل دیگری آن را کنار نمی‌زند؛ پرچم‌های خط فرمان؛ `.claude/settings.local.json` (شخصی و بیرون از git)؛ `.claude/settings.json` (مشترک تیم)؛ و `~/.claude/settings.json` (شخصی در همهٔ پروژه‌ها). فهرست‌هایی مثل `permissions.allow` بین سطح‌ها با هم ادغام می‌شوند و deny از هر سطحی بر allow سطح دیگر غلبه می‌کند. برای دیدن فایل‌هایی که بارگذاری شده‌اند، `/status` را بزنید.

### مخزن ناآشنا، prompt injection و رازها

مخزنی که از بیرون clone می‌کنید ممکن است `.claude/settings.json`، hook، اسکیل یا `.mcp.json` داشته باشد. پیش از اعتماد به پوشه، این‌ها را مثل کد بخوانید، چون hook یعنی فرمانی که خودکار اجرا می‌شود. هر متنی که Claude می‌خواند، از README تا یک صفحهٔ وب، می‌تواند دستور پنهان داشته باشد (prompt injection)؛ به همین دلیل قواعد ask برای push و فرمان‌های شبکه ارزش دارند. کلید و رمز هیچ‌وقت داخل مخزن، CLAUDE.md یا متن درخواست نیاید.

## گسترش Claude Code: اسکیل، hook، MCP و subagent

| جزء | چیست | کی بارگذاری یا اجرا می‌شود | مثال |
|---|---|---|---|
| CLAUDE.md | دستورالعمل پایدار پروژه | شروع هر جلسه | فرمان تست، قواعد کد |
| Skill | بستهٔ دانش و روال کار | فقط وقتی کار به آن مربوط است یا با `/skill-name` | روال بازبینی PR تیم |
| Hook | فرمان قطعی بیرون از مدل | قبل یا بعد از رویدادهای مشخص | فرمت خودکار پس از هر ویرایش |
| MCP | اتصال به ابزار و دادهٔ بیرونی | وقتی مدل ابزار آن را صدا بزند | Jira، اسناد، پایگاه داده |
| Subagent | دستیار با زمینهٔ جدا در `.claude/agents/` | وقتی کار به آن سپرده شود | اجرای تست و خلاصهٔ خطاها |
| Plugin | بسته‌بندی همهٔ موارد بالا برای اشتراک | هر جا فعال شود | ابزارهای مشترک چند تیم |

**اسکیل‌ها** در `.claude/skills/<name>/SKILL.md` (برای پروژه) یا `~/.claude/skills/<name>/SKILL.md` (شخصی) می‌نشینند. فرقشان با CLAUDE.md این است که فقط توضیح کوتاهشان همیشه در زمینه است و بدنه وقتی لازم شد باز می‌شود. اگر در ترمینال با حساب claude.ai وارد شده باشید، طبق مستندات فعلی اسکیل‌های فعال همان حساب هم یک‌طرفه به Claude Code همگام می‌شوند. ساختار و روش ساختشان را در [اسکیل‌های Claude (Skills) چیست](/blog/claude-skills/) آورده‌ایم، و [اسکیل‌های آمادهٔ Claude برای هر نقش](/services/) (مثل [اسکیل طراحی سایت](/services/skills/web-developer/)) را با [روش نصب اسکیل در Claude Code](/services/#install) هم منتشر کرده‌ایم.

**Hookها** برخلاف دستورالعمل، قطعی‌اند: مثلاً یک hook از نوع `PreToolUse` می‌تواند پیش از هر فرمان Bash خروجی تست را کوتاه کند یا ویرایش فایل‌های حساس را رد کند. با `/hooks` فهرستشان را می‌بینید.

**سرورهای MCP** دسترسی تازه می‌دهند. طبق مستندات فعلی:

```bash
# remote HTTP server, shared with the team via .mcp.json
claude mcp add --transport http docs-search --scope project https://mcp.example.com/mcp

# local stdio server; everything after -- is the server command
claude mcp add --transport stdio orders -- python /absolute/path/to/server.py

claude mcp list   # status of configured servers (or /mcp inside a session)
```

Claude Code پیش از استفاده از سرورهای `.mcp.json` پروژه در جلسهٔ تعاملی تأیید می‌گیرد. معماری، ساخت سرور و امنیتش را در [MCP چیست و چطور سرور MCP را به Claude Code وصل کنیم](/blog/claude-mcp/) نوشته‌ایم.

## Claude Code در تیم: کنترل مصرف، CI و چک‌لیست

### مصرف چطور شکل می‌گیرد

Claude Code بر اساس توکن مصرف می‌کند و هر درخواست کل گفت‌وگو را همراه دارد. هر دور ابزار یک درخواست تازه است، پس جلسه‌ای که از صبح باز مانده، حتی برای یک پرسش کوتاه، کل تاریخچه را دوباره می‌فرستد. کش پرامپت این بار را سبک می‌کند ولی صفر نمی‌کند. subagentها، تفکر (thinking) و فایل‌های بزرگ هم مصرف را بالا می‌برند. سازوکار [توکن ورودی و خروجی و تفکر](/blog/claude-tokens-pricing/) را جدا توضیح داده‌ایم.

### اهرم‌های هر توسعه‌دهنده

- `/usage`: مصرف جلسهٔ فعلی و، در حساب‌های اشتراکی، سهم اسکیل‌ها، subagentها و سرورهای MCP به همراه پیشنهاد کاهش.
- `/context`: چه چیزی زمینه را اشغال کرده است. راه‌های سبک نگه‌داشتنش در [مدیریت context window](/blog/claude-context-window/) آمده است.
- `/clear` بین کارهای نامرتبط، و `/compact` با دستور (مثلاً `/compact Focus on code changes`) وقتی ادامهٔ همان کار لازم است.
- `/model` برای [انتخاب مدل مناسب هر کار](/blog/claude-models-haiku-sonnet-opus/): مستندات می‌گوید Sonnet بیشتر کارهای کدنویسی را خوب انجام می‌دهد و Opus برای تصمیم‌های معماری و استدلال چندمرحله‌ای بماند.
- `/effort` برای کم کردن عمق تفکر در کارهای ساده.
- `/insights` برای گزارشی از الگوی کار و نقاط اصطکاک در جلسه‌های اخیر.

### اهرم‌های مدیر

در سازمان‌های Console، اولین باری که Claude Code برای یک عضو کلید می‌سازد، workspace‌ای با نام «Claude Code» خودکار ساخته می‌شود. روی همین workspace می‌شود سقف خرج و سقف نرخ (rate limit) گذاشت تا مصرف ابزار کدنویسی سهم سرویس‌های تولیدی را نخورد. گزارش هر کاربر در داشبورد Console و در Claude Code Analytics API در دسترس است. در Teams و Enterprise، مصرف از سهمیهٔ هر صندلی کم می‌شود و سقف خرج در پنل مدیر claude.ai تنظیم می‌شود. خروجی OpenTelemetry در همهٔ روش‌ها، از جمله ارائه‌دهنده‌های ابری، توکن و فعالیت هر کاربر را به سامانهٔ پایش خودتان می‌فرستد. اصل کلی همان [اهرم‌های کنترل هزینهٔ API](/blog/ai-api-cost-control/) است: کلید و بودجهٔ جدا برای هر پروژه، هشدار و گزارش. کلاود ایران هم در طراحی پیش‌عرضه‌اش روی همین الگو، یعنی [کلید جدا و سقف مصرف برای هر پروژه](/#features)، تمرکز کرده و راه‌اندازی آن به قطعی شدن تأمین مورد تأیید و قرارداد بستگی دارد.

### Claude Code در CI با `claude -p`

```bash
# Non-interactive run in CI: bare mode skips local hooks, MCP servers and CLAUDE.md;
# only pre-approved tools run, everything that would prompt is denied
claude --bare -p "run the test suite and summarize failures" \
  --permission-mode dontAsk \
  --allowedTools "Bash(npm test),Read"
```

در CI کلید را از secrets همان سامانه بدهید، حالت `dontAsk` را با فهرست کوتاه ابزارهای مجاز ترکیب کنید و برای این مسیر کلید جدایی بسازید تا مصرفش جدا دیده شود. طبق مستندات، `claude -p` بدون `--bare` پنجرهٔ اعتماد به پوشه نشان نمی‌دهد و hookهای `.claude/settings.json` و سرورهای `.mcp.json` مخزن را حتی در پوشهٔ ناآشنا اجرا می‌کند؛ حالت `--bare` این‌ها را بار نمی‌کند ولی قواعد مجوز فایل‌های تنظیمات را می‌خواند. این حالت ورود حساب را نمی‌خواند و با `ANTHROPIC_API_KEY` یا `apiKeyHelper` کار می‌کند.

### کی Claude Code انتخاب درستی نیست

- وقتی قابلیتی برای کاربران محصولتان می‌سازید؛ آنجا کد خودتان روی API کنترل بهتری می‌دهد.
- روی ماشینی که به محیط تولید یا کلیدهای پرقدرت دسترسی مستقیم دارد.
- برای کاری که diffش را نمی‌توانید بازبینی کنید یا تستی برای سنجیدنش ندارید.
- روی کدی که سیاست سازمان اجازهٔ ارسالش به سرویس بیرونی را نمی‌دهد.

### چک‌لیست پذیرش Claude Code در تیم

- [ ] نصب فقط از نصب‌کنندهٔ رسمی یا مدیر بسته‌های رسمی، با کانال به‌روزرسانی مشخص.
- [ ] روش احراز هویت تیم یکی است و هیچ کلیدی در مخزن یا CLAUDE.md نیست.
- [ ] `.claude/settings.json` مشترک با `defaultMode` برابر `default` و deny برای `.env` و `secrets/` commit شده است (در افزونهٔ VS Code، حالت شروع با تنظیم `claudeCode.initialPermissionMode` خود افزونه).
- [ ] در CI از `claude --bare -p` با `dontAsk` و فهرست کوتاه `--allowedTools` استفاده می‌شود.
- [ ] `bypassPermissions` فقط در کانتینر ایزوله، هرگز روی ماشین توسعه.
- [ ] `.claude/`، hookها و `.mcp.json` هر مخزن بیرونی پیش از اعتماد به پوشه بازبینی می‌شوند.
- [ ] push و فرمان‌های شبکه قاعدهٔ ask یا deny دارند.
- [ ] CLAUDE.md پروژه کوتاه است و روال‌های تخصصی به اسکیل منتقل شده‌اند.
- [ ] workspace، سقف خرج و گزارش هر کاربر تنظیم شده است.
- [ ] `/clear` بین کارها و مدل مناسب هر کار، عادت تیم است.
- [ ] هر تغییر پیش از merge بازبینی انسانی و تست دارد.

> **خلاصه:** Claude Code همان مدل‌ها و همان حلقهٔ tool use است، با ابزارهای آماده روی مخزن شما. از منبع رسمی نصبش کنید، روش احراز هویت را آگاهانه انتخاب کنید، با CLAUDE.md و `settings.json` مرزها را مشخص کنید و مصرف را با `/usage`، مدل مناسب و workspace جدا زیر نظر بگیرید.

## سؤالات متداول

### Claude Code چیست و با Claude API چه فرقی دارد؟
Claude Code ابزار کدنویسی عاملی Anthropic است که روی مخزن شما کد می‌خواند، فایل ویرایش می‌کند و فرمان اجرا می‌کند و ابزارهای کار با فایل و ترمینال، مدیریت زمینه و سیستم مجوز را آماده دارد. Claude API رابط برنامه‌نویسی است که شما رویش محصول می‌سازید و حلقهٔ ابزارها را کد خودتان اجرا می‌کند. اگر همین موتور را در برنامهٔ خودتان بخواهید، Agent SDK میان این دو قرار می‌گیرد.

### آیا Claude Code (کلاود کد) فقط در ترمینال کار می‌کند؟
نه. افزونهٔ VS Code و Cursor، پلاگین JetBrains، اپ دسکتاپ و نسخهٔ وب هم دارد و همه از یک موتور استفاده می‌کنند. CLAUDE.md، تنظیمات و سرورهای MCP مخزن در همهٔ این محیط‌ها کار می‌کند.

### می‌شود Claude Code را با کلید API استفاده کرد؟
بله. اگر متغیر `ANTHROPIC_API_KEY` تنظیم شده باشد و در اولین اجرا استفاده از آن را تأیید کنید، Claude Code به‌جای ورود حساب از کلید استفاده می‌کند. برای کلیدهای چرخشی هم تنظیم `apiKeyHelper` وجود دارد. اگر هم حساب و هم کلید دارید، با `/status` ببینید کدام فعال است.

### Claude Code بدون اجازه فایل‌ها را تغییر می‌دهد؟
در حالت `default` پیش از ویرایش فایل و اجرای بیشتر فرمان‌ها اجازه می‌گیرد. طبق مستندات فعلی، جلسهٔ تعاملی در نسخه‌های تازه به‌طور پیش‌فرض در حالت `auto` شروع می‌شود که در آن یک مدل طبقه‌بند هر کار را پیش از اجرا می‌سنجد و این حالت را می‌شود با تنظیم `permissions.defaultMode` به `default` برگرداند. قاعدهٔ deny در همهٔ حالت‌ها اعمال می‌شود و حالت‌های `auto` و `bypassPermissions` از فایل تنظیمات پروژه اثر ندارند.

### مصرف Claude Code در تیم را چطور ببینیم و محدود کنیم؟
هر توسعه‌دهنده مصرف جلسه را با `/usage` می‌بیند و با `/clear`، `/compact` و انتخاب مدل مناسب کمش می‌کند. در سطح سازمان، روی Console برای workspace مخصوص Claude Code سقف خرج و سقف نرخ تعریف می‌شود و گزارش هر کاربر در داشبورد یا Analytics API در دسترس است. در Teams و Enterprise هم سقف خرج از پنل مدیر تنظیم می‌شود.
