---
slug: claude-api-errors
title: رفع Claude API Error: راهنمای خطاهای ۴۰۰، ۴۰۱، ۴۲۹، ۵۰۰ و ۵۲۹
seoTitle: رفع Claude API Error: خطاهای ۴۰۰، ۴۲۹ و ۵۲۹
description: علت هر Claude API Error و راه رفع آن: خطاهای ۴۰۰، ۴۰۱، ۴۲۹، ۵۰۰ و ۵۲۹، تفاوت سقف نرخ با سقف خرج، و کد پایتون و Node.js برای تکرار درست درخواست.
excerpt: کدام خطای Claude API با تکرار حل می‌شود و کدام نه؟ جدول تشخیص، سه نوع ۴۲۹، خطای وسط استریم و کد آمادهٔ پایتون و Node.js.
cluster: توسعه
keywords: claude api error, خطای Claude API, claude api error 400, claude 429, claude error 529 overloaded, api error claude code, claude rate limit, خطای 429
date: 2026-12-07
updated: 2026-12-07
---

وقتی سرویس شما وسط روز Claude API Error می‌دهد، اول باید یک چیز را بفهمید: این خطا با تکرار حل می‌شود یا نه؟ ۵۲۹ معمولاً با کمی صبر برطرف می‌شود، ۴۰۰ را تا درخواست یا تنظیمات را اصلاح نکنید هر بار می‌گیرید، و ۴۲۹ بسته به علتش می‌تواند هر کدام از این دو باشد. با این راهنما علت خطا را از روی پاسخ تشخیص می‌دهید و کدی می‌نویسید که درست واکنش نشان دهد.

اول جدول تشخیص را می‌بینید. بعد خطاهای پرتکرار را جدا بررسی می‌کنیم، کد پایتون و Node.js را می‌نویسیم و در پایان سراغ خطای وسط استریم و پیام‌های Claude Code می‌رویم.

> **نکته:** کلاود ایران سرویسی مستقل و در مرحلهٔ پیش‌عرضه است و هیچ وابستگی‌ای به Anthropic ندارد. جزئیات فنی این مقاله طبق مستندات رسمی در آخرین بازبینی (۱۶ آذر ۱۴۰۵) است: [خطاهای Claude API](https://platform.claude.com/docs/en/api/errors)، [مدیریت خطا در SDK](https://platform.claude.com/docs/en/api/handle-errors)، [محدودیت نرخ](https://platform.claude.com/docs/en/api/rate-limits)، [استریم](https://platform.claude.com/docs/en/build-with-claude/streaming) و [مرجع خطاهای Claude Code](https://code.claude.com/docs/en/errors).

## Claude API Error چیست و از کجای پاسخ باید شروع کرد؟

Claude API Error پاسخی با کد HTTP ناموفق و بدنهٔ JSON است که نوع خطا، پیام آن و شناسهٔ درخواست را برمی‌گرداند. برای عیب‌یابی، همین سه فیلد و کد HTTP نقطهٔ شروع‌اند:

```json
{
  "type": "error",
  "error": {
    "type": "not_found_error",
    "message": "The requested resource could not be found."
  },
  "request_id": "req_011CSHoEeqs5C35K2UUqR7Fy"
}
```

- **`error.type`** دستهٔ خطاست و تصمیم کد باید بر اساس آن یا کد HTTP باشد.
- **`error.message`** برای انسان نوشته شده است. آن را لاگ کنید، ولی در کد با متنش شرط ننویسید.
- **`error.details.error_code`** در بعضی خطاها هست و علت دقیق را می‌گوید. در خطای ۴۲۹ مهم‌ترین فیلد همین است.
- **`request_id`** را همیشه نگه دارید؛ برای پیگیری از پشتیبانی Anthropic به آن نیاز دارید. همین شناسه در هدر `request-id` هم می‌آید.

این جدول را می‌توانید کنار دست تیم بگذارید:

| کد | `error.type` | علت معمول | تکرار کمک می‌کند؟ | اولین اقدام |
|---|---|---|---|---|
| ۴۰۰ | `invalid_request_error` | قالب یا پارامتر نادرست، یا سقف خرجی که خودتان گذاشته‌اید | خیر | پیام خطا را بخوانید |
| ۴۰۱ | `authentication_error` | کلید نادرست، باطل‌شده یا منقضی | خیر | متغیر محیطی کلید را بررسی کنید |
| ۴۰۲ | `billing_error` | مشکل در صورتحساب یا پرداخت | خیر | مدیر حساب را خبر کنید |
| ۴۰۳ | `permission_error` | کلید به آن منبع دسترسی ندارد | خیر | تنظیمات workspace را ببینید |
| ۴۰۴ | `not_found_error` | مسیر یا شناسهٔ اشتباه | خیر | آدرس و شناسه‌ها را بررسی کنید |
| ۴۱۳ | `request_too_large` | حجم درخواست بیش از حد مجاز | خیر | فایل یا تصویر را کوچک کنید |
| ۴۲۹ | `rate_limit_error` | سقف نرخ، رشد ناگهانی مصرف یا سقف خرج | بستگی دارد | `error_code` و `retry-after` را بخوانید |
| ۵۰۰ | `api_error` | خطای داخلی سرویس | معمولاً بله | با فاصله تکرار کنید |
| ۵۰۴ | `timeout_error` | پردازش بیش از حد طول کشیده | گاهی | از استریم استفاده کنید |
| ۵۲۹ | `overloaded_error` | بار زیاد سرویس برای همهٔ کاربران | بله | با فاصلهٔ فزاینده تکرار کنید |

## خطای ۴۰۰ (claude api error 400) را چطور رفع کنیم؟

خطای ۴۰۰ یعنی API درخواست را فهمیده و رد کرده است؛ پس ارسال دوبارهٔ همان درخواست نتیجه را عوض نمی‌کند. پیام خطا معمولاً دقیقاً می‌گوید مشکل کجاست. این‌ها علت‌هایی هستند که بعد از عوض کردن مدل یا کپی کردن کد قدیمی زیاد دیده می‌شوند:

| بخشی از پیام خطا | علت | اصلاح |
|---|---|---|
| `does not support assistant message prefill` | آخرین پیام نقش assistant دارد و مدل‌های 4.6 به بعد این را نمی‌پذیرند | گفت‌وگو را با پیام user تمام کنید و برای قالب ثابت از structured outputs کمک بگیرید |
| `"thinking.type.enabled" is not supported` | روش قدیمی تفکر روی مدل 4.7 یا جدیدتر | `adaptive` و `output_config.effort` |
| `"thinking.type.disabled" is not supported` | مدلی مثل Opus 5.5 که تفکرش همیشه روشن است | پارامتر `thinking` را حذف کنید |
| `blocks in the latest assistant message cannot be modified` | بلوک تفکر پیش از ارسال دوباره تغییر کرده است | بلوک‌ها را دست‌نخورده برگردانید |
| `tool_choice: type "tool" and "any" are not supported` | اجبار به استفاده از ابزار در مدل‌هایی مثل Opus 5.5 و Sonnet 5.5 | `auto` همراه strict tool use |

دو علت دیگر هم هست که ظاهرش گمراه‌کننده است.

**ورودی بلندتر از ظرفیت مدل.** اگر پیام دربارهٔ طول ورودی است، احتمالاً تاریخچهٔ گفت‌وگو بی‌وقفه بزرگ شده است. روش شمارش و کوتاه کردن آن را در [پنجرهٔ زمینه در Claude](/blog/claude-context-window/) نوشته‌ایم. این با ۴۱۳ فرق دارد: ۴۱۳ دربارهٔ حجم درخواست به بایت است و ربطی به شمار توکن ندارد.

**سقف خرجی که خودتان تعیین کرده‌اید.** اگر سازمان یا workspace به سقف تنظیم‌شدهٔ شما برسد، API به جای ۴۲۹ خطای ۴۰۰ می‌دهد و پیام با `You have reached your specified` شروع می‌شود. اینجا کد ایرادی ندارد. تا زمانی که در پیام آمده صبر کنید یا مدیر حساب سقف را بالا ببرد.

## خطای ۴۰۱ و ۴۰۳: مشکل از کلید است یا دسترسی؟

در ۴۰۱ خود کلید پذیرفته نشده و در ۴۰۳ کلید پذیرفته شده، ولی اجازهٔ آن کار را ندارد. برای ۴۰۱ این سه مورد را به ترتیب بررسی کنید:

1. **متغیر محیطی در همان پردازه هست؟** کلیدی که در ترمینال خودتان `export` کرده‌اید، لزوماً در کانتینر یا سرویس پس‌زمینه وجود ندارد.
2. **کلید کامل کپی شده؟** فاصله یا خط جدید اضافه در انتهای مقدار، کلید درست را خراب می‌کند.
3. **کلید هنوز معتبر است؟** ممکن است باطل یا منقضی شده باشد، مثلاً بعد از چرخش دوره‌ای.

اگر پیام ۴۰۱ با `CORS requests are not allowed` شروع می‌شود، درخواست مستقیم از مرورگر رفته و تنظیمات سازمان آن را بسته است. راه‌حل، فرستادن درخواست از بک‌اند است. این کار جلوی لو رفتن کلید را هم می‌گیرد؛ بقیهٔ اصول را در [امنیت کلید API](/blog/api-key-security/) ببینید.

## خطای ۴۲۹ در Claude: سه علت با سه راه‌حل

خطای ۴۲۹ در Claude API سه علت اصلی دارد و هر سه `rate_limit_error` برمی‌گردانند. در Messages API، `error.details.error_code` دو حالت خاص را از سقف نرخ معمولی جدا می‌کند:

| علت | `error_code` | چه کنیم |
|---|---|---|
| عبور از سقف نرخ (درخواست یا توکن در دقیقه) | کد اختصاصی در مستندات ذکر نشده | به اندازهٔ `retry-after` صبر کنید |
| رشد ناگهانی مصرف (ramp limit) | `ramp_limit_exceeded` | صبر کنید و ترافیک را پله‌پله بالا ببرید |
| رسیدن به سقف خرج ماهانهٔ سطح حساب | `enforced_spend_limit_reached` | تکرار نکنید؛ مدیر حساب باید اقدام کند |

حالت سوم همان جایی است که تکرار خودکار به ضررتان تمام می‌شود. این پاسخ هدر `retry-after` ندارد و تا باز شدن دسترسی، هر تلاش دیگری هم شکست می‌خورد.

حالت دوم هم توسعه‌دهنده‌ها را غافلگیر می‌کند: ممکن است زیر سقف دقیقه‌ای باشید و باز ۴۲۹ بگیرید، چون یک کار زمان‌بندی‌شده صدها درخواست را در چند ثانیه فرستاده است.

### چطور کمتر به claude rate limit بخوریم؟

- **درخواست‌ها را پخش کنید.** سقف دقیقه‌ای ممکن است در بازه‌های کوتاه‌تر اعمال شود؛ مثال مستندات این است که ۶۰ درخواست در دقیقه می‌تواند به شکل یک درخواست در ثانیه اجرا شود.
- **بخش ثابت پرامپت را کش کنید.** در سقف پیش‌فرض توکن ورودی، توکن‌هایی که از کش خوانده می‌شوند حساب نمی‌شوند.
- **کارهای غیرفوری را به Batch بسپارید.** Message Batches سقف‌های جدای خود را دارد و مشمول ramp limit نیست.
- **برای پیشگیری از ۴۲۹، `max_tokens` را کم نکنید.** سقف توکن خروجی با توکن‌های واقعاً تولیدشده سنجیده می‌شود. این پارامتر برای [کنترل هزینهٔ API](/blog/ai-api-cost-control/) مفید است، ولی مشکل نرخ را حل نمی‌کند.

هدرهای `anthropic-ratelimit-*` ظرفیت باقی‌مانده را در پاسخ‌ها نشان می‌دهند. اگر آن‌ها را در مانیتورینگ ثبت کنید، پیش از رسیدن به سقف خبردار می‌شوید.

یک نکتهٔ تیمی هم هست: سقف‌ها در سطح سازمان اعمال می‌شوند، پس اسکریپت آزمایشی یک نفر می‌تواند سرویس اصلی را با ۴۲۹ روبه‌رو کند. اگر تیمتان برای هر پروژه کلید و بودجهٔ جدا می‌خواهد، [فهرست دسترسی زودهنگام](/#early-access) کلاود ایران برای خبر گرفتن از همین قابلیت‌هاست؛ راه‌اندازی آن به تأمین مورد تأیید و قرارداد بستگی دارد.

## خطای ۵۲۹ overloaded و ۵۰۰ یعنی چه؟

خطای ۵۲۹ (`overloaded_error`) یعنی سرویس موقتاً زیر بار سنگین است و ۵۰۰ (`api_error`) یعنی خطایی داخلی در سمت Anthropic رخ داده است. ۵۲۹ با ۴۲۹ فرق دارد: ممکن است شما کم‌مصرف باشید و باز آن را بگیرید، چون به ترافیک همهٔ کاربران مربوط است.

چهار اقدام به ترتیب اولویت:

1. با فاصلهٔ فزاینده (exponential backoff) و تعداد محدود تکرار کنید.
2. اگر پاسخ هدر `x-should-retry: false` دارد، تکرار نکنید. SDK رسمی این هدر را خودش رعایت می‌کند.
3. صفحهٔ [وضعیت سرویس Claude](https://status.claude.com) را ببینید.
4. اگر کار فوری است، مدل دیگری را امتحان کنید. مستندات Claude Code می‌گوید ظرفیت برای هر مدل جدا حساب می‌شود. پیش از آن مطمئن شوید پرامپتتان روی مدل جایگزین هم آزموده شده است؛ راهنمای [انتخاب مدل Claude](/blog/claude-models-haiku-sonnet-opus/) کمک می‌کند.

برای ۵۰۴ و درخواست‌های بسیار طولانی، تکرار سادهٔ همان درخواست ممکن است دوباره به همان دیوار بخورد. پاسخ را استریم کنید یا کار را به Batch بسپارید.

## کد مدیریت خطا و تکرار درخواست در پایتون و Node.js

کد درست خطاها را به دو گروه تقسیم می‌کند: «بعداً دوباره» و «کسی باید اصلاحش کند». لازم نیست حلقهٔ تکرار را از صفر بنویسید. SDK رسمی به‌طور پیش‌فرض تا دو بار دیگر تلاش می‌کند، یعنی سه تلاش در مجموع. خطاهای اتصال، timeout و کدهای ۴۰۸، ۴۰۹، ۴۲۹ و ۵۰۰ به بالا را پوشش می‌دهد و به `retry-after` هم احترام می‌گذارد.

```python
import logging
import anthropic

log = logging.getLogger("claude")
client = anthropic.Anthropic(max_retries=3, timeout=60.0)  # defaults: 2 retries, 10 minutes


class TryLater(Exception):
    """Temporary: queue the job or ask the user to wait."""


class NeedsFix(Exception):
    """Permanent: a person must change the code, key or limits."""


def ask(messages):
    try:
        return client.messages.create(
            model="claude-opus-5-5",
            max_tokens=2048,
            messages=messages,
        )
    except anthropic.EnforcedSpendLimitReachedError as e:
        # A 429 that retries cannot fix. Must come before RateLimitError.
        log.critical("spend cap reached request_id=%s", e.request_id)
        raise NeedsFix("spend cap") from e
    except (anthropic.RateLimitError, anthropic.InternalServerError) as e:
        # Other 429s, and every 5xx including 529
        log.warning("temporary status=%s request_id=%s", e.status_code, e.request_id)
        raise TryLater() from e
    except anthropic.APIConnectionError as e:
        # No response: network failure or client timeout
        log.warning("connection failed")
        raise TryLater() from e
    except anthropic.APIStatusError as e:
        # 400, 401, 403, 404, 413, ...
        log.error("status=%s type=%s request_id=%s message=%s",
                  e.status_code, e.type, e.request_id, e.api_message)
        raise NeedsFix(e.type) from e
```

ترتیب `except`ها مهم است: `RateLimitError` کلاس والد `EnforcedSpendLimitReachedError` است و اگر اول بیاید، سقف خرج را هم موقتی حساب می‌کند. این کد به نسخهٔ جدید SDK نیاز دارد. همین منطق در Node.js:

```javascript
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ maxRetries: 3 });

function classify(err) {
  if (err instanceof Anthropic.EnforcedSpendLimitReachedError) return "needs-fix";
  if (err instanceof Anthropic.RateLimitError) return "try-later";
  if (err instanceof Anthropic.InternalServerError) return "try-later"; // 5xx, 529
  if (err instanceof Anthropic.APIConnectionError) return "try-later";
  if (err instanceof Anthropic.APIError) return "needs-fix";            // other API errors
  throw err; // not an API error: a bug in our own code
}

export async function ask(messages) {
  try {
    const message = await client.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 2048,
      messages,
    });
    return { ok: true, message };
  } catch (err) {
    const action = classify(err);
    console.error({ action, status: err.status, type: err.type, requestId: err.requestID });
    return { ok: false, action };
  }
}
```

> **هشدار:** تکرار خودتان را روی تکرار SDK سوار نکنید. اگر حلقهٔ شما سه بار تلاش کند و SDK هم در هر بار سه تلاش داشته باشد، یک درخواست به نُه تلاش می‌رسد و هنگام شلوغی اوضاع را بدتر می‌کند. یکی را انتخاب کنید و برای غیرفعال کردن تکرار SDK مقدار `max_retries=0` بگذارید.

زمان انتظار کاربر را هم حساب کنید: با `timeout=60` و سه تکرار، بدترین حالت حدود چهار دقیقه به‌اضافهٔ فاصله‌هاست. این برای یک کار پس‌زمینه پذیرفتنی و برای چت زنده بسیار طولانی است.

## خطای وسط استریم را چطور بگیریم؟

در استریم ممکن است اول کد ۲۰۰ بگیرید و خطا بعد از شروع پاسخ برسد. SDK این خطا را تکرار نمی‌کند و چون کد HTTP همان ۲۰۰ است، `RateLimitError` یا `OverloadedError` هم آن را نمی‌گیرند. باید `APIStatusError` را بگیرید و `type` را بررسی کنید:

```python
try:
    with client.messages.stream(
        model="claude-opus-5-5",
        max_tokens=2048,
        messages=[{"role": "user", "content": "سلام"}],
    ) as stream:
        for text in stream.text_stream:
            print(text, end="", flush=True)
except anthropic.APIStatusError as e:
    if e.type == "overloaded_error":
        print("\noverloaded mid-stream, ask the user to retry")
    else:
        raise
```

قطع شدن خود اتصال حالت دیگری است: رویداد خطایی نمی‌رسد و در پایتون معمولاً `httpx2.TransportError` می‌گیرید. پاسخ نیمه‌کاره را هرگز مثل پاسخ کامل ذخیره نکنید.

برای ادامه دادن متن در مدل‌های 4.6 به بعد، مستندات توصیه می‌کند متن دریافت‌شده را در یک پیام user بگذارید و بخواهید از همان‌جا ادامه دهد. بلوک‌های ابزار و تفکر را نمی‌شود نیمه‌کاره بازیابی کرد. نمونهٔ کامل گفت‌وگوی استریمی را در [ساخت چت بات با پایتون](/blog/claude-api-python-chatbot/) می‌بینید.

## API Error در Claude Code چه فرقی دارد؟

بیشتر پیام‌های API Error در Claude Code همان خطاهای API هستند، با این تفاوت که ابزار پیش از نمایش بسیاری از خطاهای موقت، چند بار خودش تکرار کرده است. چند پیام پرجست‌وجو:

- **`Repeated 529 Overloaded errors`**: سرویس شلوغ است و به سهمیهٔ شما ربطی ندارد. چند دقیقه صبر کنید یا با `/model` مدل را عوض کنید.
- **`Server is temporarily limiting requests (not your usage limit)`**: محدودیتی کوتاه‌مدت که به سقف پلن شما مربوط نیست. کمی بعد دوباره امتحان کنید.
- **`Request rejected (429)`**: به سقف نرخ کلید یا پروژه خورده‌اید. با `/status` ببینید کدام اعتبارنامه فعال است؛ گاهی یک `ANTHROPIC_API_KEY` فراموش‌شده در محیط، درخواست‌ها را به کلید دیگری می‌برد.
- **`Claude's response exceeded the … output token maximum`**: پاسخ به سقف خروجی رسیده و بریده شده است. اگر بخشی از متن آمده، بنویسید `continue`؛ برای جلوگیری، کار را به تکه‌های کوچک‌تر تقسیم کنید.

> **خلاصه:** ۴۰۰ تا ۴۱۳ معمولاً اصلاح می‌خواهند، ۵۰۰ و ۵۲۹ صبر می‌خواهند و ۴۲۹ را باید از روی `error_code` تشخیص داد. تکرار را به SDK بسپارید، سقف خرج را جدا بگیرید و `request_id` هر خطا را لاگ کنید.

## سؤالات متداول

### تفاوت خطای ۴۲۹ و ۵۲۹ در Claude API چیست؟
خطای ۴۲۹ به مصرف سازمان شما مربوط است: سقف نرخ، رشد ناگهانی مصرف یا سقف خرج. خطای ۵۲۹ یعنی سرویس موقتاً زیر بار زیاد است و ممکن است برای کاربر کم‌مصرف هم رخ دهد. در ۵۲۹ با فاصلهٔ فزاینده تکرار کنید، ولی در ۴۲۹ اول علت را از فیلد error_code بخوانید.

### بعد از خطای ۴۲۹ چقدر باید صبر کرد؟
اگر پاسخ هدر retry-after دارد، دست‌کم به همان تعداد ثانیه صبر کنید. اگر این هدر نیست، ممکن است به سقف خرج ماهانه رسیده باشید که با صبر چندثانیه‌ای حل نمی‌شود. SDK رسمی هدر را خودش می‌خواند و در نبود آن از فاصلهٔ فزاینده استفاده می‌کند.

### چرا با اینکه از سقف نرخ رد نشده‌ام خطای ۴۲۹ می‌گیرم؟
احتمالاً مصرف شما در زمان کوتاهی جهش کرده و به ramp limit خورده‌اید. در Messages API، مقدار error_code در این حالت ramp_limit_exceeded است. ترافیک را در سطحی که درخواست‌ها موفق می‌شوند نگه دارید و بعد پله‌پله بالا ببرید.

### چرا کدی که قبلاً کار می‌کرد ناگهان خطا می‌دهد؟
یکی از علت‌های رایج، بازنشسته شدن مدل است. برای نمونه، طبق یادداشت‌های انتشار رسمی، Claude Sonnet 4.5 در ۳۰ نوامبر ۲۰۲۶ روی Claude API بازنشسته شد و درخواست به آن خطا برمی‌گرداند. شناسهٔ مدل را در تنظیمات نگه دارید تا عوض کردنش ساده باشد و پارامترها را هم با مدل جدید تطبیق دهید.
