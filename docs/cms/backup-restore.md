# پشتیبان و بازگردانی داده‌های پنل

از ۲۳ آذر ۱۴۰۵ (۱۴ دسامبر ۲۰۲۶) هر شب ساعت ۳:۱۵ به وقت تهران `claudeiran-backup.timer` روی سرور ایران
از کل `/var/lib/claudeiran` پشتیبان می‌گیرد: مقاله‌ها و تصویرهای پنل، کاربران، توکن‌ها، تنظیمات،
گزارش ممیزی و فهرست انتظار. کد: `cms/backup.mjs`.

| کجا | چه |
|---|---|
| سرور: `/var/lib/claudeiran-backups/files/` | ۱۴ نسخهٔ آخر، `claudeiran-<تاریخ تهران>.tgz.gpg` |
| GitHub: شاخهٔ `backups` مخزن خصوصی `moneskhah01-maker/claudeiran-queue` | ۷ نسخهٔ آخر (یک commit که هر شب جایگزین می‌شود) |
| سرور: `/var/lib/claudeiran/backup-status.json` | نتیجهٔ آخرین اجرا؛ اگر شکست بخورد یا ۳۶ ساعت کهنه شود، پنل و issue هشدار می‌دهند |

فایل‌ها با GPG رمز می‌شوند. کلید عمومی در `ops/backup-public.asc` است و **کلید خصوصی فقط روی کامپیوتر مالک**:
`E:\VeeJay\claudeIran-secrets\backup-private.asc` (رمز ندارد). یک نسخهٔ دوم از آن را جای امن دیگری نگه دارید؛
بدون آن هیچ پشتیبانی باز نمی‌شود. اثر انگشت کلید: `B62D 890B 4E36 8EFA 0E5A  F2F0 F4CA 5D29 D313 02E0`.

## بازگردانی

۱. یک نسخه بگیرید (Git Bash روی کامپیوتر مالک):

```bash
git clone --branch backups --depth 1 https://github.com/moneskhah01-maker/claudeiran-queue.git /tmp/ci-backups
ls /tmp/ci-backups
```

۲. باز کنید و ببینید:

```bash
export GNUPGHOME=$(mktemp -d)
gpg --batch --import /e/VeeJay/claudeIran-secrets/backup-private.asc
gpg --batch --decrypt /tmp/ci-backups/claudeiran-YYYYMMDD-HHMMSS.tgz.gpg > /tmp/claudeiran-data.tgz
tar -tzf /tmp/claudeiran-data.tgz | head
```

۳. روی سرور برگردانید (فقط با تصمیم مالک؛ اول انتشار را متوقف کنید):

```bash
scp -F /e/VeeJay/Vps-Iran/config /tmp/claudeiran-data.tgz vps-iran:/root/
ssh -F /e/VeeJay/Vps-Iran/config vps-iran
systemctl stop claudeiran-publish.timer claudeiran-publish.path claudeiran-mailbox.timer
mv /var/lib/claudeiran /var/lib/claudeiran.before-restore
tar -xzf /root/claudeiran-data.tgz -C /var/lib
chown -R claudeiran:claudeiran /var/lib/claudeiran
systemctl restart claudeiran
systemctl start claudeiran-publish.timer claudeiran-publish.path claudeiran-mailbox.timer
```

کلون صندوق (`mailbox/repo`) در پشتیبان نیست؛ همگام‌سازی بعدی آن را دوباره از GitHub می‌گیرد.
