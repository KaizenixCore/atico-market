# G36-E — «کد (React TSX)»: از اسلات به کنترل کل سکشن + رفع باگ کش

## بخش ۰ — کش (تأییدشده با تست واقعی)
- ریشهٔ باگ: `getCacheOptions("products")` فقط وقتی تگ می‌سازد که کوکی `_medusa_cache_id` باشد
  (کاربر لاگین)؛ برای بازدیدکنندهٔ مهمان خالی برمی‌گردد و لایهٔ واقعیِ گلوگاه،
  **`proxy_cache api_cache` در nginx روی `/store/products`** با `proxy_cache_valid 200 60s` بود.
- فیکس: middleware بک‌اند برای `/store/products*` هدر `Cache-Control: no-store, no-cache, must-revalidate`
  می‌دهد (همان الگوی `/store/product-categories`). تأیید: سه درخواست متوالی → `X-Cache-Status: MISS`.
- لایهٔ دوم (کش‌های خود storefront): subscriber جدید `product.updated/created/deleted/restored`
  → `notifyStoreContentInvalidation(["products","product:<id>"])` → `POST /api/revalidate-content`.
- **معیار ۳ ثانیه PASS**: `admin POST` → دیدن بایت‌های جدید: محلی ۲۳۸۳ms، لبهٔ عمومی ۲۶۱۷ms.
  تنظیم nginx لازم **نشد** (revalidate + no-store کافی است) و فایل nginx دست‌نخورده ماند.

## بخش ۱ — `scope: "slot" | "section"`
- در `productReactFieldSchema` و `makeProductReactFieldSchema`: `scope: z.enum(["slot","section"]).default("slot")`
  ⇒ محصولات بدون این فیلد **دقیقاً** مثل قبل (suite اسلات با scope غایب اجرا شد).
- ادمین: سوییچ «دامنهٔ کد: فقط محتوا | کل سکشن» در تب «کد» هر دو فیلد + هشدار فارسی الزامی
  (`data-testid=pcb-code-scope-warning`).

## بخش ۲ — گارانتی در حالت section
`commitment-card`: اگر `scope="section"` کل بدنهٔ کارت (تیتر + اسلات + ردیف بج‌ها) با خروجی کد
جایگزین می‌شود؛ فقط `div.rounded-2xl border p-3` می‌ماند. در فریم `ProductReactContent`:
`maxHeight:168px` و `overflowY:auto` **حذف**، ولی `contain: layout paint` + `isolate` +
`max-w-full min-w-0 overflow-x-hidden` **حفظ**. حالت اسلات دست‌نخورده (maxH=168px, overflowY=auto).

## بخش ۳ — توضیحات در حالت section
`product-tabs`: با `scope="section"` کل محتوای تب (شامل گرید مشخصات) با کد جایگزین می‌شود.
prop امن جدید `product = { title, specifications, highlights, features }` (فقط متن؛ بدون قیمت/موجودی)
در **هر دو** اسکوپ پاس می‌شود (`buildProductReactProductProp`). دو قالب آماده در `tsx-template.ts`:
«کارت گارانتی کامل با بج‌ها» (۱۸۷۳ کاراکتر) و «سکشن توضیحات کامل با گرید مشخصات» (۲۷۷۱ کاراکتر).

## سقف‌ها (بدون افزایش)
`PRODUCT_WARRANTY_REACT_MAX_SOURCE=12000` (قالب ۱۸۷۳ ⇒ ۱۵.۶٪)، `PRODUCT_DESCRIPTION_REACT_MAX_SOURCE=40000`
(قالب ۲۷۷۱ ⇒ ۶.۹٪). کامپایل واقعی قالب‌ها: warranty js=8970/css=2037، description js=7662/css=3471 —
همه زیر سقف‌های JS/CSS. **نیاز به افزایش سقف نبود** ⇒ عدد دقیق: تغییر سقف = صفر.

## تست‌ها (`/opt/atico/my-medusa-store`)
| اسکریپت | نتیجه |
|---|---|
| `.d2-measure.mjs` (اسلات/legacy) | **ALL D2 PASS** — ۱۵ PASS / ۰ FAIL |
| `.d2-section.mjs` (سکشن × ۳۹۰/۷۶۸/۱۴۴۰) | **ALL SECTION PASS** — ۵۱ PASS / ۰ FAIL |
| `.g36e-cache-accept.mjs` | **ALL PASS** (local 2383ms, public 2617ms ≤ 3000ms) |
| `.g36e-apply-templates.mjs` | **ALL TEMPLATE PASS** (قالب‌های ادمین compile+render) |
| `.g36e-mobile-shot.mjs` | **PASS** — `inner fixed width=316` (به‌جای کل ویوپورت)، hScroll=0 |

نکات: H2 (که قبلاً timeout می‌خورد) حالا با poll تا ۵s سرو می‌شود و PASS است؛ کد خراب فقط
`ErrorBox` محلی می‌دهد (`pageerrors: none`، `bodyText>500`, دکمهٔ خرید زنده)؛ کارت در حالت
section هم‌ارتفاع کارت خرید (۱۸۳px = ۱۸۳px).

## اسکرین‌شات‌ها — `docs/screenshots/g36-e/`
`1-warranty-section-1440.png` · `2-description-section-1440.png` · `3-section-hostile-390.png`
(+`3-viewport-hostile-390.png`) · `4-section-broken-390.png` · `5-d2-pass-output.png` ·
`pdp-warranty-valid-slot.png` (legacy بدون scope) · `section-g36eh{1,2,3}-{390,768,1440}.png`

## وضعیت فعلی محصول تستی
محصول `sdad` (fixture تست‌ها) هر دو فیلدش روی `scope="section"` با **همان دو قالب ادمین** است
(همان چیزی که در اسکرین‌شات‌ها دیده می‌شود). برگرداندن به رفتار امروز: در ادمین سوییچ تب «کد» را روی
«فقط محتوا» بگذارید و ذخیره کنید — یا فیلد `scope` را از metadata پاک کنید (پیش‌فرض slot است).

## خط قرمزها
صفر git · `PRODUCT_FORBIDDEN_ALWAYS`/sanitize/کامپایلر/SsrProbe/BlockErrorBoundary دست‌نخورده ·
nginx بدون تغییر · محصولات بدون `scope` مثل قبل.
