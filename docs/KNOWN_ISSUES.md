# KNOWN_ISSUES — مسیرهای route که کامپایلر Medusa نادیده می‌گیرد

کامپایلر بک‌اند Medusa (build-tools/compiler.js) به‌صورت silent هر فایل `route.ts`
که مسیر نسبی آن شامل زیررشتهٔ `"test"` باشد را از خروجی `.medusa/server` حذف
می‌کند (`_Compiler_backendIgnoreFiles = ["integration-tests","test","unit-tests"]`
اعمال‌شده با `relativeFileName.includes(chunk)`). در اصل (F13/5) این صدا در `telegram`
تعمیر و کلیه آن‌ها تغییر نام یافتند، و یک گارد prebuild (`scripts/check-route-names.mjs`)
اضافه شد.

## Allowlist — در این تسک خارج از حوزە (out of scope)
این سه `route.ts` هنوز در مسیر حاوی «test» هستند و بنابراین هرگز کامپایل نمی‌شوند؛
اگر endpoint وابستهٔ آنها در UI استفاده می‌شود باید به همین روش (تغییر نام پوشه بدون «test»)
تعمیر شوند (به‌همراه به‌روزرسانی کلاینت ادمین).

| route | وضعیت |
|---|---|
| `src/api/admin/custom/sms-settings/test/route.ts` | ⚠️ not compiled |
| `src/api/admin/custom/sms-settings/send-test/route.ts` | ⚠️ not compiled |
| `src/api/admin/payment/zarinpal/test/route.ts` | ⚠️ not compiled |