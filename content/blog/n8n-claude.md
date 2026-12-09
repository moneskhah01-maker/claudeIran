---
slug: n8n-claude
title: اتصال Claude به n8n: از اولین workflow تا ایجنت و رفع خطا
seoTitle: اتصال Claude به n8n (n8n claude) و ساخت ایجنت
description: اتصال Claude به n8n (n8n claude) قدم‌به‌قدم: اعتبارنامهٔ Anthropic، ایجنت با ابزار و حافظه، HTTP Request، MCP و جدول رفع خطاهای ۴۰۰، ۴۰۱ و ۴۰۴.
excerpt: سه راه اتصال Claude به n8n، یک workflow کامل، ایجنت با ابزار و حافظه، MCP در دو جهت و جدول خطاهایی که در n8n به Anthropic می‌خورید.
cluster: توسعه
keywords: n8n claude, اتصال Claude به n8n, n8n anthropic, Anthropic Chat Model, ایجنت هوش مصنوعی n8n, n8n claude mcp, n8n anthropic api key not working
date: 2026-12-09
updated: 2026-12-09
---

وقتی workflow آماده است و گره Claude را وصل کرده‌اید، اجرای اول گاهی با خطای «Bad request» یا «Authorization failed» می‌ایستد. n8n claude یعنی همین ترکیب: n8n مسیر کار را می‌سازد و Claude متن می‌خواند، تصمیم می‌گیرد و جواب می‌نویسد. با این راهنما Claude را به یکی از سه روش رسمی به n8n وصل می‌کنید، یک ایجنت با ابزار و حافظه می‌سازید و هر خطا را از روی پیامش تشخیص می‌دهید.

اول سه راه اتصال را کنار هم می‌بینیم. بعد اعتبارنامه و اولین workflow را می‌سازیم، سراغ ایجنت و گره HTTP Request می‌رویم، MCP را در دو جهت راه می‌اندازیم و با جدول خطاها و کنترل هزینه تمام می‌کنیم.

> **نکته:** کلاود ایران سرویسی مستقل و در مرحلهٔ پیش‌عرضه است و هیچ وابستگی‌ای به Anthropic یا n8n ندارد. جزئیات فنی این مقاله طبق مستندات رسمی در آخرین بازبینی (۱۸ آذر ۱۴۰۵) است: [اعتبارنامهٔ Anthropic در n8n](https://docs.n8n.io/integrations/builtin/credentials/anthropic/)، [گره Anthropic Chat Model](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.lmchatanthropic/)، [گره AI Agent](https://docs.n8n.io/integrations/builtin/cluster-nodes/root-nodes/n8n-nodes-langchain.agent/)، [MCP Server Trigger](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-langchain.mcptrigger/)، [Messages API](https://platform.claude.com/docs/en/api/messages)، [نسخه‌های API](https://platform.claude.com/docs/en/api/versioning) و [خطاهای Claude API](https://platform.claude.com/docs/en/api/errors). دسترسی به Claude API تابع شرایط استفاده و [فهرست مناطق پشتیبانی‌شدهٔ Anthropic](https://www.anthropic.com/supported-countries) است. نام گزینه‌های n8n در نسخه‌های مختلف کمی فرق می‌کند؛ اگر چیزی در صفحهٔ شما نبود، مستندات همان نسخه را ببینید.

## ترکیب n8n claude چیست و از کدام راه وصل شویم؟

ترکیب n8n claude یعنی فراخوانی مدل‌های Claude از داخل یک workflow در n8n، با همان کلید و همان [Claude API](/blog/claude-api/) که در کد هم استفاده می‌کنید. n8n سه راه رسمی برای این کار دارد و انتخاب بین آن‌ها به این بستگی دارد که Claude فقط متن بنویسد، خودش ابزار انتخاب کند یا شما بخواهید درخواست را تا آخرین فیلد کنترل کنید:

| راه | گره | مناسب برای | محدودیت |
|---|---|---|---|
| زیرگره مدل | Anthropic Chat Model زیر Basic LLM Chain یا AI Agent | خلاصه، دسته‌بندی، ایجنت با ابزار و حافظه | فقط گزینه‌هایی که گره نشان می‌دهد |
| گره مستقل | Anthropic (عملیات Message a Model، Analyze Image، Analyze Document و مدیریت فایل) | یک درخواست ساده یا تحلیل تصویر و سند | برای ایجنت و حافظه نیست |
| درخواست خام | HTTP Request به `https://api.anthropic.com/v1/messages` | هر قابلیت تازهٔ API، کنترل کامل بدنه و هدرها | پاسخ و خطا را خودتان می‌خوانید |

اگر تازه شروع می‌کنید، راه اول را بروید. راه سوم را برای وقتی نگه دارید که قابلیتی از API در گره‌ها نیامده است.

## ساخت اعتبارنامهٔ Anthropic و اولین گره Claude

اعتبارنامهٔ Anthropic در n8n فقط یک فیلد اجباری دارد: کلید API. هر دو گره Anthropic و Anthropic Chat Model از همین اعتبارنامه استفاده می‌کنند:

1. در کنسول Anthropic، در بخش API Keys یک کلید تازه بسازید. برای هر workflow یا پروژه کلید جدا بسازید تا مصرفش جدا دیده شود.
2. در n8n از منوی Credentials گزینهٔ Create را بزنید و «Anthropic» را انتخاب کنید.
3. کلید را در فیلد API Key بچسبانید. اگر سازمان شما هدر اضافه لازم دارد، گزینهٔ Add Custom Header نام و مقدار آن را می‌گیرد.
4. اعتبارنامه را ذخیره کنید و در گره‌های Claude انتخابش کنید.

کلید فقط در همین اعتبارنامه بماند. آن را در پارامتر گره‌ها، در متن پرامپت یا در فایل JSON خروجی workflow ننویسید، چون خروجی workflow را معمولاً با دیگران به اشتراک می‌گذارید. نگهداری و چرخش کلید را در [راهنمای امنیت کلید API](/blog/api-key-security/) کامل آورده‌ایم.

## اولین workflow با Claude: زنجیرهٔ Basic LLM Chain

ساده‌ترین workflow مفید با Claude یک زنجیره است: داده وارد می‌شود، Claude آن را پردازش می‌کند و خروجی به گره بعدی می‌رود. مثلاً هر ایمیل پشتیبانی یک خلاصهٔ سه‌خطی و یک برچسب اولویت بگیرد:

1. یک تریگر بگذارید (برای آزمون، Chat Trigger یا Manual Trigger کافی است).
2. گره **Basic LLM Chain** را اضافه کنید. در Source for Prompt یکی از دو حالت را انتخاب کنید: «Take from previous node automatically» که فیلد `chatInput` را از گره قبل برمی‌دارد، یا «Define below» که خودتان متن را با expression می‌نویسید.
3. روی ورودی Model همین زنجیره، زیرگره **Anthropic Chat Model** را وصل کنید، اعتبارنامه را انتخاب کنید و مدل را بگذارید.
4. در Options مقدار **Maximum Number of Tokens** را تعیین کنید تا طول پاسخ و هزینهٔ آن سقف داشته باشد.

متن پرامپت در حالت Define below می‌تواند این باشد:

```text
You are a support triage assistant. Answer in Persian.
Summarize the email below in 3 short lines, then give one priority label: low, normal or urgent.

<email>
{{ $json.body }}
</email>
```

دستور را انگلیسی و زبان خروجی را صریح نوشته‌ایم و متن ایمیل را با تگ از دستور جدا کرده‌ایم؛ چرایی‌اش را در [پرامپت‌نویسی برای Claude](/blog/claude-prompt-engineering/) توضیح داده‌ایم. اگر خروجی باید ماشین‌خوان باشد، گزینهٔ Require Specific Output Format را روشن کنید و یک output parser وصل کنید.

دربارهٔ مدل: مستندات Claude پیشنهاد می‌کند اگر مطمئن نیستید از Claude Opus 5.5 شروع کنید. Claude Sonnet 5.5 بهترین ترکیب سرعت و توانایی است و Claude Haiku 5.5 برای کارهای پرحجم و کوتاه مثل برچسب‌زنی سریع‌تر و کم‌هزینه‌تر است. شناسه‌ها پسوند تاریخ ندارند: `claude-opus-5-5`، `claude-sonnet-5-5` و `claude-haiku-5-5`. معیار انتخاب را در [تفاوت Haiku، Sonnet و Opus](/blog/claude-models-haiku-sonnet-opus/) آورده‌ایم.

> **هشدار:** گره Anthropic Chat Model در Options گزینه‌های Sampling Temperature، Top K و Top P را هم نشان می‌دهد. طبق مستندات Claude، این پارامترها را برای Claude Opus 5.5 نباید فرستاد و نسخهٔ `2026-10-21` API آن‌ها را برای همهٔ مدل‌ها با خطای ۴۰۰ رد می‌کند. اگر این گزینه‌ها را اضافه کرده‌اید و خطای Bad request می‌گیرید، اول آن‌ها را حذف کنید.

## ایجنت هوش مصنوعی n8n با Claude: ابزار و حافظه

گره AI Agent همان زنجیره است، با این فرق که Claude خودش تصمیم می‌گیرد کدام ابزار را صدا بزند. پشت صحنه همان سازوکار [function calling در Claude](/blog/claude-tool-use/) است. از نسخهٔ ۱٫۸۲ n8n، همهٔ ایجنت‌ها از نوع Tools Agent هستند و دست‌کم یک زیرگره ابزار لازم دارند:

- **مدل:** Anthropic Chat Model، با همان تنظیم‌های بخش قبل.
- **ابزار:** مثلاً Call n8n Workflow Tool برای اجرای یک workflow دیگر (جست‌وجوی سفارش در پایگاه داده)، HTTP Request Tool برای صدا زدن یک API، یا Custom Code Tool.
- **حافظه:** Simple Memory با دو پارامتر Session Key (شناسهٔ گفت‌وگو، مثلاً شناسهٔ چت کاربر) و Context Window Length (چند پیام آخر نگه داشته شود).

مهم‌ترین تنظیم هر ابزار، توضیح آن است. Claude از روی نام و توضیح ابزار تصمیم می‌گیرد کی و با چه ورودی صدایش بزند، پس بنویسید ابزار چه می‌کند، چه ورودی‌ای می‌خواهد و کی نباید استفاده شود. برای ورودی‌هایی که باید از گفت‌وگو درآیند، تابع `$fromAI()` را در پارامتر ابزار بگذارید تا خود مدل مقدار را پر کند:

```text
{{ $fromAI('order_id', 'The order number the customer mentioned, e.g. A-1042', 'string') }}
```

یک نکتهٔ عملی از مستندات n8n: Simple Memory برای محیط تولیدی که n8n را در queue mode اجرا می‌کند مناسب نیست، چون حافظه روی یک worker می‌ماند. برای آن حالت، حافظهٔ مبتنی بر پایگاه داده را انتخاب کنید.

هر دور ابزار یک درخواست تازه به Claude است که کل تاریخچه را هم با خودش می‌برد. پس ایجنتی که پنج ابزار را پشت سر هم صدا می‌زند، پنج بار هزینهٔ ورودی می‌دهد و سقف Maximum Number of Tokens در اینجا مهم‌تر از زنجیرهٔ ساده است.

## گره HTTP Request برای کنترل کامل درخواست

گره HTTP Request همان درخواستی را می‌فرستد که SDKهای رسمی می‌فرستند، و هر قابلیت تازهٔ API را بدون انتظار برای به‌روزرسانی گره در اختیارتان می‌گذارد. تنظیم‌ها:

- Method: `POST` و URL: `https://api.anthropic.com/v1/messages`
- Authentication: Generic Credential Type › Header Auth، با نام هدر `x-api-key` و کلید به‌عنوان مقدار (کلید در اعتبارنامه می‌ماند، نه در خود گره)
- هدرهای دیگر: `anthropic-version` با مقدار `2026-10-21` و `content-type` با مقدار `application/json`
- Body: JSON با سه فیلد اجباری `model`، `max_tokens` و `messages`

```json
{
  "model": "claude-sonnet-5-5",
  "max_tokens": 1024,
  "system": "Answer in Persian. Be brief.",
  "messages": [
    { "role": "user", "content": {{ JSON.stringify($json.question) }} }
  ]
}
```

متن ورودی را با `JSON.stringify` در بدنه بگذارید، نه داخل گیومه. اگر متن کاربر خودش گیومه یا خط تازه داشته باشد، روش دوم JSON را می‌شکند و خطای ۴۰۰ می‌گیرید.

پاسخ، آرایه‌ای از بلوک‌هاست و نوع بلوک‌ها ممکن است فرق کند؛ وقتی تفکر مدل روشن است، کنار بلوک متن بلوک `thinking` هم می‌آید. پس متن را با نوع بلوک پیدا کنید، نه با جایگاهش:

```text
{{ $json.content.find(b => b.type === 'text').text }}
```

همان پاسخ فیلد `usage` هم دارد که توکن ورودی و خروجی همان درخواست را می‌گوید. اگر آن را در یک Data Table یا شیت ذخیره کنید، مصرف هر workflow را بدون ابزار دیگری می‌بینید؛ معنی این عددها را در [محاسبهٔ توکن و هزینهٔ Claude API](/blog/claude-tokens-pricing/) توضیح داده‌ایم.

## اتصال MCP بین n8n و Claude در دو جهت

MCP در n8n دو جهت دارد: n8n می‌تواند ابزارهایش را به Claude بدهد، یا ایجنت n8n از ابزارهای یک سرور MCP دیگر استفاده کند. مفهوم پایه را در [MCP چیست](/blog/claude-mcp/) آورده‌ایم؛ اینجا فقط گره‌ها:

| جهت | گره یا امکان | کار |
|---|---|---|
| n8n به Claude | MCP Server Trigger | workflowها را به شکل ابزار MCP عرضه می‌کند؛ Claude Desktop یا Claude Code به نشانی آن وصل می‌شوند |
| n8n به Claude | Instance-level MCP | یک اتصال برای کل n8n؛ مدیر آن را در Instance settings روشن می‌کند و هر workflow جدا با «Available in MCP» اجازه می‌گیرد |
| Claude به n8n | کانکتور n8n در Claude | کانکتوری که n8n ساخته و در فهرست کانکتورهای Claude آمده؛ جست‌وجو، اجرا و ساخت workflow از داخل Claude |
| ایجنت n8n به سرور دیگر | MCP Client Tool | ایجنت n8n ابزارهای یک سرور MCP بیرونی را با نشانی endpoint و احراز هویت آن صدا می‌زند |

MCP Server Trigger فقط به گره‌های ابزار وصل می‌شود، انتقال SSE یا streamable HTTP دارد و stdio را پشتیبانی نمی‌کند. دو نشانی می‌دهد، یکی برای آزمون و یکی برای تولید؛ اپ‌هایی که فقط stdio می‌شناسند با `npx mcp-remote` و هدر `Authorization: Bearer` به نشانی تولیدی وصل می‌شوند. هر workflowی که این‌طور عرضه می‌کنید، عملاً در دسترس هر کسی است که توکن را دارد؛ پس احراز هویت را روشن بگذارید و فقط ابزارهایی را عرضه کنید که نوشتن و پاک‌کردنشان تأیید انسانی دارد.

## خطاهای رایج Anthropic در n8n و راه رفع

n8n خطای API را گاهی در پیام کلی‌تری مثل «Bad request - please check your parameters» می‌پیچد. اول جزئیات خطا را در اجرای ناموفق باز کنید تا پیام اصلی Claude را ببینید، بعد از این جدول کمک بگیرید:

| پیام یا کد | علت محتمل | راه رفع |
|---|---|---|
| ۴۰۱ `authentication_error` | کلید غلط، باطل‌شده یا با فاصلهٔ اضافه کپی شده؛ در HTTP Request هدر Bearer به‌جای `x-api-key` | کلید تازه بسازید و دوباره بچسبانید؛ هدر `x-api-key` و `anthropic-version` را بفرستید |
| ۴۰۰ `invalid_request_error` دربارهٔ `temperature`، `top_p` یا `top_k` | فرستادن این پارامترها به مدلی مثل Opus 5.5 یا در نسخهٔ جدید API | گزینه‌های Sampling Temperature، Top K و Top P را از گره حذف کنید |
| ۴۰۰ دربارهٔ `max_tokens` یا JSON نامعتبر | فیلد اجباری جاافتاده یا متن ورودی که JSON را شکسته | `max_tokens` را بگذارید و متن را با `JSON.stringify` وارد کنید |
| ۴۰۴ `not_found_error` یا «The resource you are requesting could not be found» | شناسهٔ مدل اشتباه یا مدلی که بازنشسته شده؛ یا مسیر نادرست URL | شناسه را از [فهرست مدل‌ها](https://platform.claude.com/docs/en/models/overview) بردارید؛ مسیر `/v1/messages` را چک کنید |
| ۴۱۳ `request_too_large` | سند یا تصویر بزرگ‌تر از حد درخواست | فایل را کوچک یا تکه کنید؛ فایل‌های بزرگ را می‌شود از راه Files API فرستاد |
| ۴۲۹ `rate_limit_error` | رسیدن به سقف نرخ یا سقف خرج سازمان | اگر هدر `retry-after` آمد، همان‌قدر صبر کنید و با فاصلهٔ افزایشی تکرار کنید؛ اگر سقف خرج است (بدون `retry-after`)، تکرار فایده ندارد و باید سقف را در کنسول بررسی کرد |
| ۵۲۹ `overloaded_error` | شلوغی موقت سرویس، نه مشکل workflow شما | تکرار با فاصله؛ برای کار حساس، مسیر جایگزین با مدل دیگر |

یک الگوی رایج هم بعد از هر بازنشستگی مدل دیده می‌شود: workflowی که ماه‌ها کار کرده، یک‌باره ۴۰۴ می‌گیرد. طبق یادداشت‌های انتشار، Claude Sonnet 4.5 در ۹ آذر ۱۴۰۵ بازنشسته شد؛ workflowهای قدیمی‌تان را برای شناسه‌های قدیمی جست‌وجو کنید. توضیح کامل هر کد و منطق تکرار درخواست را در [راهنمای خطاهای Claude API](/blog/claude-api-errors/) نوشته‌ایم.

## هزینه، کش و کلید جدا برای هر workflow

workflow برخلاف چت دستی شبانه‌روز اجرا می‌شود، پس یک خطای کوچک در تریگر می‌تواند هزاران درخواست بسازد. چهار اهرم هزینه را مهار می‌کنند:

1. **سقف خروجی:** Maximum Number of Tokens را برای هر گره به اندازهٔ واقعی خروجی بگذارید، نه حداکثر ممکن.
2. **مدل درست برای هر گام:** برچسب‌زنی و مسیریابی با Haiku، نوشتن پاسخ نهایی با Sonnet یا Opus.
3. **کش پرامپت:** گزینهٔ Prompt Caching در Anthropic Chat Model (غیرفعال، ۵ دقیقه یا ۱ ساعت) بخش ثابت درخواست، مثل دستورالعمل طولانی سیستم، را کش می‌کند. نوشتن در کش از ورودی عادی گران‌تر است (کش یک‌ساعته بیشتر از پنج‌دقیقه‌ای) و خواندن از آن بسیار ارزان‌تر، پس فقط وقتی سود دارد که همان پیشوند در بازهٔ کش چند بار تکرار شود. طبق [مستندات کش پرامپت](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)، در مدل‌های ۵٫۵ پیشوند باید دست‌کم ۵۱۲ توکن باشد.
4. **کلید جدا برای هر workflow:** وقتی هر workflow کلید خودش را دارد، مصرف هر کدام جدا دیده می‌شود و اگر یکی از کنترل خارج شد، فقط همان را خاموش می‌کنید.

اگر تیمتان چند workflow و چند پروژه دارد و می‌خواهد برای هر کدام کلید جدا، بودجه و سقف داشته باشد، [فهرست دسترسی زودهنگام کلاود ایران](/#early-access) برای همین طراحی شده است. اهرم‌های دیگر را در [کنترل هزینهٔ API هوش مصنوعی](/blog/ai-api-cost-control/) آورده‌ایم.

## سؤالات متداول

### برای اتصال Claude به n8n حتماً کلید API لازم است؟
بله، برای گره‌های Anthropic و HTTP Request کلید API از کنسول Anthropic لازم است. n8n Cloud گزینه‌ای به نام Gateway credits هم دارد که به‌جای کلید شخصی از اعتبار خود n8n استفاده می‌کند. اشتراک چت claude.ai جای کلید API را نمی‌گیرد.

### چرا گره Anthropic Chat Model خطای Bad request می‌دهد ولی همان کلید در HTTP Request کار می‌کند؟
معمولاً یکی از پارامترهای اختیاری گره، مثل Sampling Temperature یا Top P، با مدل انتخاب‌شده سازگار نیست یا شناسهٔ مدل در گره قدیمی است. جزئیات خطای اجرا را باز کنید تا پیام اصلی Claude را ببینید، گزینه‌های اختیاری را حذف کنید و شناسهٔ مدل را با فهرست رسمی مدل‌ها مقایسه کنید.

### کدام مدل Claude برای n8n بهتر است؟
برای کارهای پرحجم و کوتاه مثل دسته‌بندی و استخراج داده، Haiku سریع‌تر و کم‌هزینه‌تر است. برای ایجنتی که ابزار صدا می‌زند و پاسخ کامل می‌نویسد Sonnet تعادل خوبی دارد، و مستندات Claude برای وقتی که مطمئن نیستید Opus را پیشنهاد می‌کند. بهترین راه، آزمودن دو مدل روی نمونهٔ واقعی دادهٔ همان workflow است.

### n8n بهتر است یا Claude Code برای ساختن ایجنت؟
این دو کار متفاوتی می‌کنند. n8n workflowهای پایدار می‌سازد که منتظر تریگر می‌مانند و هر بار مسیر مشخصی را اجرا می‌کنند. Claude Code در مخزن کد شما کار می‌کند و برای ساختن و تغییر دادن نرم‌افزار است. می‌شود هر دو را کنار هم به کار برد: با Claude Code و کانکتور n8n، workflow را ساخت و با خود n8n آن را همیشه اجرا کرد.

### کلید API را می‌شود در خود workflow نوشت؟
نباید. کلید را فقط در اعتبارنامهٔ Anthropic یا Header Auth بگذارید تا در خروجی JSON workflow و تاریخچهٔ اجراها دیده نشود. اگر کلید جایی لو رفت، همان لحظه آن را در کنسول Anthropic باطل کنید و کلید تازه بسازید.
