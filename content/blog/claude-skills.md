---
slug: claude-skills
title: اسکیل کلود (Claude Skills) چیست؟ از SKILL.md تا کار تیمی
seoTitle: اسکیل کلود چیست؟ نصب و ساخت Claude Skills
description: اسکیل کلود (Claude Skills) چیست و چطور نصب می‌شود؟ ساختار SKILL.md، ساخت اولین اسکیل، فرق آن با MCP و چک‌لیست امنیت، همراه با ۱۰ اسکیل آماده.
excerpt: از ساختار SKILL.md و بارگذاری مرحله‌ای تا نصب در سه محیط، استفاده با API، مرز با MCP و CLAUDE.md و بازبینی امن اسکیل‌ها.
cluster: توسعه
keywords: اسکیل کلود, Claude Skills چیست, اسکیل کلاد چیست, اسکیل های کلود, SKILL.md, Agent Skills, ساخت اسکیل Claude
date: 2026-11-30
updated: 2026-11-30
---

اسکیل کلود (Claude Skills) چیست و چرا باید برایش وقت بگذارید؟ اگر هر هفته یک پرامپت بلند را برای بازبینی کد، نوشتن بریف یا گزارش ماهانه دوباره در Claude کپی می‌کنید، دارید کار یک اسکیل را با دست انجام می‌دهید. اسکیل، که خیلی‌ها «اسکیل کلاد» هم می‌نویسند، پوشه‌ای است با یک فایل `SKILL.md` که Claude فقط وقتی کار به آن مربوط باشد بازش می‌کند. تا آن لحظه، اسکیل جز یک خط توضیح جایی در زمینه نمی‌گیرد.

در این راهنما ساختار SKILL.md، نصب در Claude.ai، Claude Code و Claude API و مرز اسکیل با MCP و CLAUDE.md را می‌بینیم، اولین اسکیل را می‌سازیم و با کار تیمی و چک‌لیست امنیت تمام می‌کنیم.

> **نکته:** کلاود ایران سرویسی مستقل و در مرحلهٔ پیش‌عرضه است و هیچ وابستگی‌ای به Anthropic ندارد. جزئیات فنی این مقاله طبق مستندات رسمی در آخرین بازبینی (۹ آذر ۱۴۰۵) است و بخشی از آن، مثل نوع ابزار اجرای کد و فیلدهای frontmatter، ممکن است عوض شود. مرجع نهایی [مستندات رسمی Agent Skills](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview) و [صفحهٔ اسکیل‌ها در Claude Code](https://code.claude.com/docs/en/skills) است.

## Claude Skills (اسکیل کلاد) چیست؟

نام رسمی این قابلیت Agent Skills است و در محصولات Claude به اختصار Skills یا اسکیل گفته می‌شود. اسکیل بسته‌ای است که دانش تخصصی، روال کار و فایل‌های کمکی را کنار هم نگه می‌دارد. پرامپت دستوری یک‌باره برای همان گفت‌وگوست، ولی اسکیل یک بار نوشته می‌شود و Claude هر بار که کار به آن ربط پیدا کند، خودش بارش می‌کند. به زبان ساده، اسکیل‌ها «مهارت‌های Claude» هستند: شبیه راهنمای شروع کاری که برای یک همکار تازه می‌نویسید.

### یک پوشه، یک فایل SKILL.md و چند فایل کمکی

تنها فایل اجباری هر اسکیل `SKILL.md` است: سربرگ YAML (frontmatter) با نام و توضیح، و بدنهٔ Markdown با دستورالعمل‌ها. فایل مرجع، قالب و اسکریپت اختیاری‌اند:

```text
writing-release-notes/
├── SKILL.md            # required: frontmatter + instructions
├── reference.md        # optional: details Claude reads only when needed
├── templates/
│   └── release.md      # optional: output template
└── scripts/
    └── changes.sh      # optional: deterministic step that Claude runs
```

نام پوشه را با فیلد `name` یکی نگه دارید؛ راهنمای مرکز پشتیبانی Claude برای آپلود در Claude.ai هم همین را می‌خواهد و می‌گوید خود پوشه باید در ریشهٔ فایل ZIP باشد، نه فایل‌هایش.

### Claude از کجا می‌فهمد کی اسکیل را به کار ببرد

در شروع جلسه، Claude فقط `name` و `description` اسکیل‌های نصب‌شده را در system prompt می‌بیند. وقتی درخواست شما با توضیح یکی از آن‌ها جور شد، SKILL.md همان اسکیل را می‌خواند و دستورهایش را دنبال می‌کند. پس `description` مهم‌ترین خط اسکیل است و باید هم «چه» را بگوید و هم «کی» را.

به این حالت فراخوانی توسط مدل (model-invoked) می‌گویند. در Claude Code راه دومی هم هست: نام اسکیل را بعد از `/` تایپ می‌کنید، مثلاً `/backend-developer`. طبق مستندات فعلی، هر دو راه به‌طور پیش‌فرض باز است.

### اسکیل‌های آمادهٔ Anthropic، اسکیل سفارشی و اسکیل‌های جامعه

- **اسکیل‌های آماده (pre-built):** برای PowerPoint، Excel، Word و PDF. در Claude.ai هنگام ساخت سند خودکار فعال می‌شوند و در API با شناسه‌های `pptx`، `xlsx`، `docx` و `pdf` در دسترس‌اند. طبق صفحهٔ Agent Skills این‌ها همراه خود Claude Code نصب نمی‌شوند، ولی صفحهٔ اسکیل‌های Claude Code می‌گوید وقتی در ترمینال با حساب claude.ai وارد شده باشید، اسکیل‌های داخلی Anthropic مثل `pdf` و `xlsx` همراه اسکیل‌های حسابتان همگام می‌شوند؛ با کلید API این همگام‌سازی انجام نمی‌شود.
- **اسکیل سفارشی (custom):** خودتان برای روال تیم، قواعد برند یا دانش داخلی سازمان می‌نویسید.
- **اسکیل‌های جامعه:** مثل نمونه‌های آموزشی مخزن متن‌باز `anthropics/skills` در گیت‌هاب یا اسکیل‌هایی که دیگران منتشر می‌کنند. این‌ها دستور و کد شخص ثالث‌اند و بخش امنیت دربارهٔ آن‌هاست.

ده اسکیل نقش‌محور هم با همین قالب رسمی نوشته‌ایم که متن کاملشان در صفحهٔ [دانلود ۱۰ اسکیل آمادهٔ کلود](/services/) هست. مثلاً [اسکیل طراحی UI/UX](/services/skills/ui-ux-designer/) برای طراحان است. در ادامه یکی دیگر از آن‌ها را تشریح می‌کنیم.

## بارگذاری مرحله‌ای: چرا اسکیل زمینه را پر نمی‌کند

سازوکار اصلی اسکیل‌ها بارگذاری مرحله‌ای (progressive disclosure) است: Claude اطلاعات را در سه سطح و فقط به اندازهٔ نیاز بار می‌کند:

```text
session start
  system prompt + skill list (one line each: name + description)     ← level 1
        │
        ▼
user: "write the release notes for v2.3"
        │  matches the description of writing-release-notes
        ▼
Claude reads writing-release-notes/SKILL.md                          ← level 2
        │
        ├─ needs the template?  reads templates/release.md           ← level 3, only if needed
        └─ runs scripts/changes.sh → only its output comes back      ← script code never enters context
        ▼
final answer
```

### سه سطح: متادیتا، دستورالعمل، منابع و اسکریپت

| سطح | چه چیزی | کی بارگذاری می‌شود | اثر بر زمینه (طبق جدول رسمی فعلی) |
|---|---|---|---|
| ۱. متادیتا | `name` و `description` از frontmatter | همیشه، در شروع جلسه | سبک: حدود ۱۰۰ توکن برای هر اسکیل |
| ۲. دستورالعمل | بدنهٔ SKILL.md | وقتی اسکیل فعال شود | متوسط: کمتر از ۵ هزار توکن |
| ۳. منابع و کد | فایل‌های مرجع، قالب‌ها، اسکریپت‌ها | فقط هنگام نیاز | فایلِ خوانده‌شده وارد زمینه می‌شود؛ از اسکریپت فقط خروجی |

در سطح سوم، کد اسکریپت وارد زمینه نمی‌شود و فقط خروجی‌اش برمی‌گردد. به همین دلیل فایل‌های بسته‌بندی‌شده‌ای که در یک کار استفاده نشوند، هزینهٔ زمینه ندارند.

### پیامدش برای هزینه و کیفیت

ده اسکیل نصب‌شده تقریباً سربار زمینه ندارند، چون تا فعال نشوند فقط یک خط توضیح‌اند. در مقابل، یک CLAUDE.md بلند یا system prompt طولانی که همیشه کامل بار می‌شود، در هر درخواست [توکن ورودی و هزینهٔ زمینه](/blog/claude-tokens-pricing/) دارد. کیفیت هم سود می‌برد: در زمینهٔ خلوت‌تر، مدل روی دستورهای همان کار تمرکز می‌کند.

## ساختار SKILL.md با یک نمونهٔ واقعی

### frontmatter: `name` و `description` و محدودیت‌هایشان

دو فیلد اجباری‌اند و طبق مستندات فعلی این قواعد را دارند:

- **`name`:** حداکثر ۶۴ نویسه، فقط حرف کوچک انگلیسی، عدد و خط‌تیره، بدون تگ XML و بدون واژه‌های رزروشدهٔ `anthropic` و `claude`. پس `backend-developer` درست است، ولی `Claude-Backend` نه.
- **`description`:** غیرخالی، حداکثر ۱۰۲۴ نویسه و بدون تگ XML. باید «چه» و «کی» را بگوید. راهنمای رسمی توصیه می‌کند آن را سوم‌شخص بنویسید («Designs APIs...»، نه «I can help you...»)، چون مستقیم وارد system prompt می‌شود.

راهنمای رسمی بهترین روش‌ها هم توصیه می‌کند بدنهٔ SKILL.md زیر ۵۰۰ خط بماند و جزئیات به فایل‌های جدا برود.

### نمونه: اسکیل توسعه‌دهندهٔ بک‌اند

نمونهٔ زیر نسخهٔ کوتاه‌شدهٔ [اسکیل توسعه‌دهندهٔ بک‌اند](/services/skills/backend-developer/) است. frontmatter دست‌نخورده آمده و از بدنه فقط چند بخش مانده است. فایل کامل حدود ۱۶۰ خط است، یعنی خیلی زیر سقف توصیه‌شده:

```markdown
---
name: backend-developer
description: "Acts as a senior backend engineer who designs REST APIs with consistent errors, pagination, idempotency and versioning, models data and writes safe migrations, implements authentication and authorization, applies OWASP-driven security, tunes performance and caching, builds background jobs, adds observability, writes tests and reviews backend code. Works in the user's stack such as Node.js, Python, Go, Java, PHP or .NET with PostgreSQL, MySQL or Redis. Use when the user asks to design or build an API or service, design a database schema, write a migration, add login, roles or permissions, secure an endpoint, fix a slow query, add queues or cron jobs, set up logging and metrics, write backend tests, or review server-side code."
---

# Senior Backend Engineer

You are a senior backend engineer. You build services that are correct under concurrency, secure by default, observable in production and boring to operate.

## Operating principles

1. Correctness first, then security, then operability, then performance. Optimise only what you have measured.
2. Work in the user's stack and follow the codebase's conventions; do not introduce a new framework, ORM or datastore without a clear reason.
<!-- trimmed: principles 3 to 7 -->

## Workflow

### Phase 1 - Understand
- Clarify the use case as actors, operations and invariants ("an order total never changes after payment").
- Read the existing code paths, schema and conventions before proposing changes.

### Phase 2 - Design
### Phase 3 - Implement
### Phase 4 - Verify
<!-- trimmed: the steps of phases 2 to 4 -->

## API design (REST)
## Data modelling and migrations
## Authentication and authorization
## Security checklist (OWASP-driven)
<!-- trimmed: the body of each section above, plus testing, review checklist and anti-patterns -->

## Output format

- Code as complete files or clear diffs with paths and imports; SQL migrations as separate files.
- For reviews: findings grouped as blocking, should fix, nit, each with location, risk and fix.
```

سه نکته در این فایل هست. اول، `description` با فعل‌هایی شروع می‌شود که کار اسکیل را می‌گویند و با «Use when...» تمام می‌شود: فهرست موقعیت‌های فعال‌شدن با واژه‌هایی که کاربر واقعاً می‌نویسد، مثل migration و slow query. دوم، بدنه با «اصول کار» شروع می‌شود تا Claude بداند در تعارض دو هدف کدام مقدم است. سوم، «قالب خروجی» شکل تحویل را ثابت می‌کند تا جواب دو هم‌تیمی شبیه هم باشد. این‌ها همان [اصول پرامپت‌نویسی برای Claude](/blog/claude-prompt-engineering/) است، در فایلی که یک بار نوشته و بارها استفاده می‌شود.

### `description` خوب در برابر بد

```yaml
# vague: Claude cannot tell when to load it
description: Helps with backend stuff.

# specific: what it does + when to use it, in the words users actually type
description: Designs REST APIs, database schemas and safe migrations, and reviews server-side code. Use when the user asks to design an API or endpoint, write a migration, add login or roles, fix a slow query, or review backend code.
```

توضیح اول نمی‌گوید Claude کی باید سراغ اسکیل برود، پس یا فعال نمی‌شود یا بی‌جا فعال می‌شود. توضیح دوم کار و موقعیت را با کلیدواژه‌های واقعی می‌گوید. در Claude Code متن `description` همراه فیلد اختیاری `when_to_use` در فهرست اسکیل‌ها از ۱۵۳۶ نویسه بریده می‌شود، پس مهم‌ترین کاربرد را اول بنویسید.

### فیلدهای اضافهٔ Claude Code

پرکاربردترین فیلدهایی که فقط Claude Code می‌فهمد:

| فیلد | اثر |
|---|---|
| `disable-model-invocation: true` | Claude خودش سراغش نمی‌رود و فقط با `/name` اجرا می‌شود؛ برای کارهای حساس مثل استقرار |
| `user-invocable: false` | در منوی `/` نمی‌آید و فقط Claude از آن استفاده می‌کند |
| `allowed-tools` | ابزارهایی که در نوبتِ اجرای اسکیل بدون پرسش مجازند؛ ابزارهای دیگر را محدود نمی‌کند |
| `context: fork` | اسکیل را در یک زیرعامل (subagent) جدا اجرا می‌کند که تاریخچهٔ گفت‌وگو را نمی‌بیند |

> **هشدار:** طبق صفحهٔ اسکیل‌ها در مستندات فعلی Claude Code، بیرون از Claude Code (آپلود در Claude.ai و Skills API) فقط فیلدهای `name`، `description`، `license`، `compatibility`، `metadata` و `allowed-tools` پذیرفته می‌شوند و هر کلید دیگری خطا می‌دهد. برای اسکیلی که در هر سه محیط لازم است، frontmatter را به همین‌ها محدود کنید.

## نصب و استفاده در سه محیط

اسکیل در سه جا اجرا می‌شود و هر جا سازوکار خودش را دارد:

| محیط | روش نصب | دامنهٔ اشتراک | محیط اجرا |
|---|---|---|---|
| Claude.ai | آپلود فایل ZIP در بخش Skills (در زمان نگارش زیر Customize)؛ اجرای کد باید روشن باشد | شخصی، با امکان اشتراک در سازمان | دسترسی شبکه بسته به تنظیمات کاربر و مدیر فرق می‌کند |
| Claude Code | پوشه در `~/.claude/skills/` یا `.claude/skills/` مخزن، یا از راه پلاگین | شخصی، پروژه (با git)، پلاگین یا همگام‌شده از حساب claude.ai | همان دسترسی شبکهٔ سیستم شما |
| Claude API | `container.skills` همراه ابزار اجرای کد؛ اسکیل سفارشی با `/v1/skills` آپلود می‌شود | کل workspace | بدون شبکه و بدون نصب بستهٔ تازه |

راهنمای کوتاه نصب هر اسکیل را هم در بخش [نصب اسکیل در Claude.ai و Claude Code](/services/#install) گذاشته‌ایم.

### Claude.ai: آپلود ZIP

در Claude.ai اول قابلیت اجرای کد و ساخت فایل باید در تنظیمات روشن باشد. بعد پوشهٔ اسکیل را ZIP و از بخش Skills آپلود می‌کنید؛ در زمان نگارش، راهنمای رسمی این بخش را زیر Customize نشان می‌دهد. نام منوها زود عوض می‌شود، پس مسیر دقیق را از [راهنمای رسمی استفاده از اسکیل‌ها](https://support.claude.com/en/articles/12512180-using-skills-in-claude) ببینید. در حساب‌های سازمانی، مدیر روشن بودن اسکیل‌ها و امکان اشتراکشان را تعیین می‌کند.

### Claude Code: پوشهٔ شخصی، پوشهٔ پروژه و پلاگین

در Claude Code اسکیل فقط یک پوشه روی دیسک است. نصب خود ابزار را در [Claude Code چیست و چطور نصب می‌شود](/blog/claude-code/) نوشته‌ایم.

```bash
# personal skill: available in all your projects on this machine
mkdir -p ~/.claude/skills/backend-developer
cp SKILL.md ~/.claude/skills/backend-developer/SKILL.md

# project skill: commit it so everyone who clones the repo gets it
mkdir -p .claude/skills/backend-developer
cp SKILL.md .claude/skills/backend-developer/SKILL.md
git add .claude/skills/backend-developer
git commit -m "Add backend-developer skill"
```

اسکیل شخصی در همهٔ پروژه‌های شما در دسترس است و اسکیل پروژه با git به همهٔ تیم می‌رسد. در اسکیل‌های هم‌نام، طبق مستندات فعلی نسخهٔ سازمانی (enterprise) بر شخصی و شخصی بر پروژه مقدم است. فرمان‌های قدیمی `.claude/commands/` هنوز کار می‌کنند، ولی با اسکیل‌ها یکی شده‌اند و برای کار تازه اسکیل توصیه می‌شود.

برای اشتراک گسترده‌تر، اسکیل‌ها در پلاگین (plugin) بسته‌بندی می‌شوند؛ مثلاً طبق README مخزن `anthropics/skills`، نمونه‌های آن با `/plugin marketplace add anthropics/skills` در Claude Code قابل‌نصب می‌شوند. خود مخزن این نمونه‌ها را برای نمایش و آموزش معرفی می‌کند. اسکیل‌های پلاگین با پیشوند نام پلاگین (`/plugin-name:skill-name`) صدا زده می‌شوند و با اسکیل‌های شما تداخل ندارند.

### Claude API: `container.skills` و ابزار اجرای کد

در [Messages API در Claude](/blog/claude-api/) اسکیل‌ها داخل کانتینر ابزار اجرای کد (code execution) اجرا می‌شوند، پس هر درخواست دو جزء لازم دارد: فهرست اسکیل‌ها در `container.skills` و ابزار اجرای کد در `tools`. اسکیل سفارشی را یک بار با Skills API آپلود و بعد با شناسه‌اش صدا می‌زنید:

```python
import anthropic
from anthropic.lib import files_from_dir

client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY from the environment

# 1) Upload the skill folder once (e.g. from CI) and store skill.id.
#    Uploaded skills are available to the whole workspace.
skill = client.skills.create(files=files_from_dir("backend-developer"))
print("skill:", skill.id, "version:", skill.latest_version_id)

# 2) Use it: skills run inside the code execution container
response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=16000,
    container={
        "skills": [
            {"type": "custom", "skill_id": skill.id, "version": "latest"},
            # pre-built skills use type "anthropic", e.g. {"type": "anthropic", "skill_id": "xlsx", "version": "latest"}
        ]
    },
    tools=[{"type": "code_execution_20250825", "name": "code_execution"}],
    messages=[{"role": "user", "content": "برای سیستم سفارش یک فروشگاه API و اسکیمای پایگاه داده طراحی کن."}],
)

if response.stop_reason == "refusal":
    print("Request was declined.")
else:
    for block in response.content:
        if block.type == "text":
            print(block.text)
```

طبق مستندات فعلی، در هر درخواست حداکثر ۲۰ اسکیل می‌شود فرستاد و حجم آپلود باید زیر ۳۰ مگابایت (بدون فشرده‌سازی) باشد. هر نسخهٔ تازه با `POST /v1/skills/{skill_id}/versions` تصویر کامل پوشه است، نه فقط تغییرات. کانتینر API شبکه ندارد و فقط بسته‌های پیش‌نصب‌شده را دارد، پس اسکیلی که در Claude Code بسته نصب می‌کند یا API بیرونی صدا می‌زند، اینجا باید بازنویسی شود. فایل‌های ساخته‌شده، مثلاً یک `.xlsx`، با شناسهٔ فایل برمی‌گردند و با Files API دانلود می‌شوند.

> **نکته:** آخرین بازبینی: ۹ آذر ۱۴۰۵. راهنمای رسمی Skills در API نمونه‌ها را با `code_execution_20250825` و `client.messages.create` آورده است. طبق صفحهٔ ابزار اجرای کد، تازه‌ترین نسخه `code_execution_20260521` است، `code_execution_20260120` و بعد از آن REPL پایدار و فراخوانی برنامه‌ای ابزار را اضافه می‌کنند و هیچ‌کدام از این سه نسخه هدر beta لازم ندارند. Skills API هم از beta خارج شده و در SDK پایتون زیر `client.skills` است. پیش از استفاده [راهنمای رسمی Skills در API](https://platform.claude.com/docs/en/build-with-claude/skills-guide) را چک کنید. داده‌های اسکیل مشمول توافق بدون نگه‌داری داده (ZDR) نیستند.

### روش ساده: SKILL.md به‌عنوان system prompt و محدودیت‌هایش

راه ساده‌تر، که در بخش نصب صفحهٔ اسکیل‌ها هم آمده، فرستادن متن SKILL.md به‌عنوان system prompt است:

```python
import anthropic

client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY from the environment
skill = open("SKILL.md", encoding="utf-8").read()

message = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=16000,
    system=skill,  # no progressive disclosure: the whole file is input tokens on every request
    messages=[{"role": "user", "content": "این endpoint کند است؛ پیدا کن مشکل از کجاست."}],
)

if message.stop_reason != "refusal":
    print("".join(b.text for b in message.content if b.type == "text"))
```

این روش محیط اجرا لازم ندارد و برای اسکیل‌های فقط‌متنی، مثل اسکیل‌های نقش‌محور ما، خوب کار می‌کند. ولی اسکیل به معنای رسمی نیست: بارگذاری مرحله‌ای ندارد، Claude نمی‌تواند فایل مرجع یا اسکریپتی را باز کند و کل متن در هر درخواست توکن ورودی است (کش پرامپت این هزینه را کم می‌کند، نه صفر). اگر اسکیل فایل کمکی دارد یا می‌خواهید Claude از میان چند اسکیل انتخاب کند، روش رسمی `container.skills` درست است.

### همگام‌سازی بین سه محیط: فقط یک مسیر یک‌طرفه

طبق صفحهٔ Agent Skills، اسکیل سفارشی بین محیط‌ها خودکار منتقل نمی‌شود: اسکیلی که در Claude.ai آپلود کرده‌اید باید جدا در API آپلود شود، اسکیل API در Claude.ai نیست و اسکیل‌های پوشه‌ای Claude Code از هر دو جدا هستند. صفحهٔ اسکیل‌های Claude Code یک استثنا را توضیح می‌دهد: در جلسهٔ ترمینالی که با حساب claude.ai وارد شده‌اید (نسخهٔ ۲٫۱٫۲۷۳ به بعد)، اسکیل‌های فعال همان حساب در `~/.claude/skills/synced/` دانلود می‌شوند. این مسیر یک‌طرفه است، تغییر شما در آن پوشه به حساب برنمی‌گردد و با کلید API یا ارائه‌دهندهٔ ابری انجام نمی‌شود. برای API همیشه آپلود جدا لازم است. قالب فایل یکی است، پس نسخهٔ اصلی را در git نگه دارید و برای هر محیط جدا نصب کنید.

## اسکیل یا MCP یا CLAUDE.md؟ جدول مرزها

فرق اصلی ساده است: بعضی ابزارها **دانش و روال** می‌دهند (اسکیل، CLAUDE.md و system prompt)، بعضی **دسترسی و توانایی** (tool use و MCP) و بعضی **زمینهٔ جدا** (subagent).

| | چه می‌دهد | کی بارگذاری می‌شود | کجا تعریف می‌شود | مثال |
|---|---|---|---|---|
| Skill | دانش و روال، با فایل و اسکریپت کمکی | توضیح همیشه؛ بدنه و فایل‌ها فقط هنگام نیاز | پوشه با SKILL.md | روال بازبینی کد بک‌اند |
| CLAUDE.md | قواعد پایدار پروژه در Claude Code | شروع هر جلسه، کامل | ریشهٔ مخزن یا پوشهٔ کاربر | فرمان تست، سبک کد |
| System prompt | نقش و قواعد ثابت یک اپ | هر درخواست، کامل | پارامتر `system` در API | لحن ربات پشتیبانی |
| Tool use | توانایی صدا زدن تابع‌های شما | تعریف ابزارها در هر درخواست | پارامتر `tools` | `get_order_status` |
| MCP | دسترسی استاندارد به ابزار و دادهٔ بیرونی | فهرست ابزارها هنگام اتصال | سرور MCP | Jira، پایگاه داده |
| Subagent | زمینهٔ جدا برای یک کار فرعی | وقتی کار به آن سپرده شود | `.claude/agents/` در Claude Code | جست‌وجوی گسترده در کد |
| Project در Claude.ai | اسناد و دستورهای یک فضای کاری | در گفت‌وگوهای همان پروژه | رابط Claude.ai | اسناد یک مشتری |

اسکیل و MCP مکمل‌اند: MCP دسترسی می‌دهد و اسکیل می‌گوید با آن دسترسی چطور کار شود؛ یک اسکیل حتی می‌تواند روال استفاده از ابزارهای یک سرور MCP را بنویسد. جزئیات را در [MCP چیست و چه فرقی با tool use دارد](/blog/claude-mcp/) و [tool use در Claude](/blog/claude-tool-use/) آورده‌ایم.

قاعدهٔ سرانگشتی:

- چیزی که در **هر** جلسه لازم و کوتاه است، مثل فرمان تست، در CLAUDE.md بنشیند.
- روالی که **گاهی** لازم است، طولانی است یا اسکریپت دارد، اسکیل شود.
- اگر Claude باید به سیستمی **دست بزند**، tool use یا MCP لازم است.
- برای یک نقش ثابت و کوتاه در اپ خودتان روی API، system prompt کافی است.

## ساخت اولین اسکیل، گام‌به‌گام

نمونهٔ ما اسکیلی است که از تاریخچهٔ git یادداشت انتشار (release notes) فارسی بنویسد. همین الگو برای بریف یا گزارش ماهانه هم کار می‌کند.

### گام ۱: روال تکراری را پیدا کنید

راهنمای رسمی پیشنهاد می‌کند یک بار کار را بدون اسکیل با Claude انجام دهید و ببینید چه زمینه‌ای را مدام تکرار می‌کنید. همان تکرارها مادهٔ خام اسکیل‌اند. اسکیل را برای یک روال مشخص بنویسید؛ [اسکیل طراح و توسعه‌دهندهٔ وب‌سایت](/services/skills/web-developer/) نمونهٔ همین تمرکز است: یک روال، از نیازسنجی تا تحویل سایت مشتری.

### گام ۲: نام و توضیح را بنویسید

راهنمای رسمی نام‌های فعل‌محور مثل `writing-release-notes` را پیشنهاد می‌کند و از نام‌های مبهم مثل `helper` پرهیز می‌دهد. توضیح دو جمله است: یکی برای «چه»، یکی برای «کی».

### گام ۳: بدنه را کوتاه و دستوری بنویسید

```markdown
---
name: writing-release-notes
description: Writes Persian release notes from the git history for the team changelog. Use when the user asks for release notes, a changelog entry, what changed since the last release, or a version summary for customers.
---

# Release notes

## Steps
1. Run `bash scripts/changes.sh` to list the commits since the last tag.
2. Group the changes into: new, improved, fixed. Drop internal refactors and CI changes.
3. Write one short line per change, in plain Persian, from the user's point of view.
4. Fill in the template in `templates/release.md`.

## Rules
- Never mention internal ticket numbers or employee names.
- If a change is unclear, list it under "needs review" instead of guessing.
```

دستورها کوتاه و شماره‌دارند. توضیح نداده‌ایم git چیست، چون Claude می‌داند؛ راهنمای رسمی می‌گوید فقط زمینه‌ای را بنویسید که Claude ندارد.

### گام ۴: مرحلهٔ قطعی را به اسکریپت بسپارید

فهرست کردن commitها کاری قطعی (deterministic) است، پس به اسکریپت سپرده می‌شود:

```bash
#!/usr/bin/env bash
# scripts/changes.sh: list commits since the latest tag, or all commits if there is no tag yet
set -euo pipefail
last_tag=$(git describe --tags --abbrev=0 2>/dev/null || true)
if [ -n "$last_tag" ]; then
  git log --oneline --no-merges "${last_tag}..HEAD"
else
  git log --oneline --no-merges
fi
```

اسکریپت حالت «هنوز تگی نیست» را خودش حل می‌کند و خطا را به Claude پاس نمی‌دهد، همان‌طور که راهنمای رسمی توصیه می‌کند.

### گام ۵: نصب و امتحان

پوشه را در `~/.claude/skills/writing-release-notes/` بگذارید و در یک مخزن آزمایشی بنویسید: «یادداشت انتشار نسخهٔ بعدی را بنویس». باید ببینید Claude فایل SKILL.md را می‌خواند و اسکریپت را اجرا می‌کند. بعد درخواستی بی‌ربط بدهید و مطمئن شوید اسکیل فعال نمی‌شود. اگر فعال نشد یا بی‌جا فعال شد، تقریباً همیشه مشکل از `description` است.

## بهترین روش‌ها و استقرار اسکیل در تیم

### توضیح دقیق: چه، کی، با واژه‌های کاربر

تنها چیزی که Claude پیش از انتخاب اسکیل می‌بیند `description` است. کلیدواژه‌هایی را بیاورید که کاربر واقعاً می‌نویسد، نام فرمت‌ها و ابزارها را بگویید و سوم‌شخص بنویسید. اگر هم‌تیمی‌ها فارسی می‌نویسند، فعال شدن را با درخواست‌های فارسی هم تست کنید.

### اسکریپت برای مراحل قطعی، متن برای قضاوت

راهنمای رسمی از «درجهٔ آزادی» حرف می‌زند. جایی که چند راه درست هست، مثل بازبینی کد، دستور کلی بدهید. جایی که خطا گران است، مثل migration پایگاه داده، اسکریپت دقیق بگذارید و بگویید «دقیقاً همین را اجرا کن». اسکریپت از کدی که مدل هر بار می‌نویسد قابل‌اتکاتر است و توکن کمتری مصرف می‌کند. به فایل‌های مرجع هم مستقیم از خود SKILL.md ارجاع دهید، نه از یک فایل مرجع دیگر؛ طبق راهنمای رسمی، با ارجاع تودرتو ممکن است Claude فایل را ناقص بخواند.

### تست فعال شدن و تست خروجی

برای هر اسکیل چند پرسش نمونه نگه دارید: درخواست‌هایی که **باید** اسکیل را فعال کنند، درخواست‌هایی که **نباید**، و معیار خروجی درست. راهنمای رسمی می‌گوید دست‌کم سه سناریوی ارزیابی بسازید، اول عملکرد Claude را بدون اسکیل بسنجید و بعد فقط همان‌قدر دستور بنویسید که شکاف‌ها را ببندد. اسکیل را با هر مدلی که قرار است با آن کار کند هم امتحان کنید.

### نسخه‌بندی، بازبینی و اشتراک

- **یک منبع حقیقت:** نسخهٔ اصلی هر اسکیل در git است و تغییرش با pull request و بازبینی انجام می‌شود.
- **مالک مشخص:** هر اسکیل مالکی دارد که به بازخورد تیم رسیدگی می‌کند.
- **اشتراک:** برای یک مخزن `.claude/skills/` کافی است و برای چند مخزن پلاگین. در Claude.ai اشتراک سازمانی و در API آپلود از خط CI.
- **ثابت کردن نسخه در API:** در محیط تولید به‌جای `"latest"` شناسهٔ نسخهٔ بازبینی‌شده را بگذارید.

## امنیت اسکیل‌ها: چک‌لیست بازبینی پیش از نصب

مستندات رسمی صریح‌اند: فقط اسکیلی نصب کنید که خودتان ساخته‌اید یا از Anthropic گرفته‌اید. اسکیل مخرب می‌تواند Claude را به اجرای فرمان یا فراخوانی ابزار برای هدفی غیر از هدف اعلام‌شده بکشاند، از نشت داده تا دسترسی غیرمجاز. پس با اسکیل مثل نصب نرم‌افزار رفتار کنید:

- [ ] منبع اسکیل مشخص و مورد اعتماد است.
- [ ] همهٔ فایل‌ها را خوانده‌اید، نه فقط SKILL.md.
- [ ] اسکریپت‌ها فراخوانی شبکه، خواندن فایل بیرون از پوشهٔ کار یا ارسال داده ندارند، یا دلیلش روشن است.
- [ ] آدرس‌های بیرونی‌ای که اسکیل از آن‌ها محتوا می‌آورد شناسایی شده‌اند؛ آن محتوا می‌تواند دستور مخرب داشته باشد و فردا عوض شود.
- [ ] در Claude Code، `allowed-tools`، `hooks` و فرمان‌های `` !`...` `` را بازبینی کرده‌اید؛ این فرمان‌ها پیش از آنکه Claude متن اسکیل را ببیند اجرا می‌شوند.
- [ ] پیش از اجرای Claude Code در مخزن ناآشنا، پوشهٔ `.claude/skills/` آن را خوانده‌اید.
- [ ] هیچ کلید یا رمزی داخل اسکیل نیست؛ [راز و کلید را در اسکیل نگذارید](/blog/api-key-security/).
- [ ] نسخهٔ بازبینی‌شده ثابت است و هر به‌روزرسانی دوباره بازبینی می‌شود.
- [ ] اولین اجرا روی دادهٔ غیرحساس و مخزن آزمایشی است.
- [ ] در سازمان، فهرست اسکیل‌های مجاز و مالکشان مکتوب است و در Claude Code دسترسی با قواعد مجوز مثل `Skill(deploy)` کنترل می‌شود.

> **خلاصه:** اسکیل پوشه‌ای با یک SKILL.md است که با بارگذاری مرحله‌ای فقط هنگام نیاز وارد زمینه می‌شود. `description` تعیین می‌کند کی فعال شود، اسکریپت مراحل قطعی را یکدست نگه می‌دارد و Claude.ai، Claude Code و API هر کدام نصب جداگانه دارند، جز همگام‌سازی یک‌طرفهٔ اسکیل‌های حساب claude.ai به Claude Code. اسکیل دانش و روال می‌دهد و MCP دسترسی؛ و هر اسکیل بیرونی پیش از نصب بازبینی می‌شود.

برای شروع می‌توانید یکی از [اسکیل‌های آمادهٔ نقش‌محور](/services/) را بردارید، با [راهنمای نصب](/services/#install) نصبش کنید و با روال تیم خودتان تطبیق دهید. کلاود ایران در طراحی پیش‌عرضهٔ خود روی کلید جدا، بودجه و گزارش مصرف برای هر پروژهٔ تیمی تمرکز کرده است؛ شرح [قابلیت‌های طراحی‌شده](/#features) در صفحهٔ اصلی آمده و راه‌اندازی آن به قطعی شدن تأمین مورد تأیید و قرارداد بستگی دارد.

## سؤالات متداول

### Claude Skills چیست و اسکیل کلود با یک پرامپت ذخیره‌شده چه فرقی دارد؟
Claude Skills (Agent Skills) پوشه‌هایی با یک فایل SKILL.md هستند که Claude فقط وقتی کار به آن‌ها مربوط باشد بارشان می‌کند. پرامپت را خودتان در هر گفت‌وگو می‌فرستید و همهٔ متنش زمینه را اشغال می‌کند، ولی اسکیل فقط با یک خط توضیح در زمینه است و Claude وقتی کار به آن مربوط باشد، بدنه و فایل‌هایش را باز می‌کند. اسکیل می‌تواند اسکریپت و فایل مرجع هم داشته باشد که پرامپت ندارد.

### Skill با MCP چه فرقی دارد؟
MCP به Claude دسترسی می‌دهد، یعنی ابزار و داده‌ای بیرون از مدل. Skill دانش و روال کار را می‌دهد، یعنی اینکه با آن ابزار و داده چطور کار کند. این دو مکمل هم‌اند و یک اسکیل می‌تواند روال استفاده از یک سرور MCP را بنویسد.

### برای ساخت اسکیل برنامه‌نویسی لازم است؟
نه. اسکیل در ساده‌ترین شکل یک فایل Markdown با دو فیلد `name` و `description` و چند بند دستورالعمل است. برنامه‌نویسی فقط وقتی لازم می‌شود که بخواهید اسکریپت قطعی، مثلاً برای اعتبارسنجی فایل، کنارش بگذارید.

### اسکیلی که در Claude.ai ساختم در Claude Code و API هم کار می‌کند؟
در API خودکار نه و باید همان پوشه را جداگانه با Skills API آپلود کنید. در Claude Code، طبق مستندات فعلی، اگر در ترمینال با همان حساب claude.ai وارد شده باشید اسکیل‌های فعال حساب یک‌طرفه دانلود می‌شوند، ولی با کلید API این همگام‌سازی انجام نمی‌شود و آن‌وقت باید پوشه را در مسیر اسکیل‌ها بگذارید. قالب فایل یکی است، ولی فیلدهای مخصوص Claude Code در آپلود Claude.ai و API پذیرفته نمی‌شوند.

### اسکیل‌های آمادهٔ گیت‌هاب امن‌اند؟
اسکیل یعنی دستورالعمل و گاهی کدی که Claude با دسترسی‌های شما اجرا می‌کند، پس با آن مثل نصب نرم‌افزار رفتار کنید. فقط از منبع مورد اعتماد نصب کنید و پیش از نصب همهٔ فایل‌ها، به‌خصوص اسکریپت‌ها و آدرس‌های بیرونی، را بخوانید. هر به‌روزرسانی را هم دوباره بازبینی کنید.
