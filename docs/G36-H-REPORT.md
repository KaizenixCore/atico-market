# G36-H — assertion fixes + hard column lock for the section warranty card + image diagnosis

## بخش ۱ — فیکس تست‌ها (باگ کد نبود، باگ assertion بود)
- `parseFloat` برای سقف، `cardH <= buyH + 2`، و `chromium.launchPersistentContext('/tmp/g36h-admin-profile', …)`
  به‌جای `--user-data-dir` در args.
- به‌علاوه دو انتخاب‌گر شکننده اصلاح شد: کارت گارانتی حالا داخل یک grid ITEM تودرتو است، پس ردیف با
  `card.closest('div.grid')` و ستون خرید با `row.children[len-1]` پیدا می‌شود (نه `querySelector('section')`
  — چون کد ادمین خودش می‌تواند ریشهٔ `<section>` داشته باشد و قبلاً همین باعث read غلط در اسکریپت شاهد شد).
- خروجی: **ALL G36-G PASS** (۲۱ PASS / ۰ FAIL) — `/tmp/g36h-e2e2.log`.

## بخش ۲ — قفل سخت ارتفاع گارانتی به ستون خرید
⚠️ دستور کار (grid + `h-full min-h-0 overflow-hidden flex flex-col` + `flex-1 min-h-0 overflow-y-auto`)
**قفل نکرد**: با کد بلند، آیتم درون‌جریان هنوز ارتفاع محتوای خود را به intrinsic sizing ردیف می‌دهد و
ردیف رشد می‌کند — اندازه‌گیری‌شده: `rowH 183 → 1304`, `cardH 1304` با `buyH 183` (کارت از ستون زد بیرون).
✅ فیکس نهایی (CSS خالص، بدون JS/ResizeObserver): grid ITEM به `relative min-h-0` بدون فرزند درون‌جریان
می‌رود (سهم ردیف = ۰، پس فقط ستون خرید ارتفاع ردیف را تعیین می‌کند) و کارت داخلش `md:absolute md:inset-0`
است؛ فریم داخلی `flex-1 min-h-0 overflow-y-auto` با **هیچ max-height**.
- نتیجه: `rowH=183` و `cardH=183 = buyH=183` (بالای هر دو 655)، کد بلند ۲۶ ردیفه (scrollH=1274) داخل
  فریم ۱۵۳px اسکرول می‌شود؛ `maxHeight:none`, `overscroll:auto`, `contain:layout`.
- موبایل (`< md`): کارت درون‌جریان می‌ماند → قفل حل می‌شود، `maxHeight:none`, تمام محتوا دیده می‌شود.
- `slot` دست‌نخورده: `168px` + `overflowY:auto` + `overscroll:contain` + `contain:layout paint` + بج‌ها/تیتر.
- تست خصمانه ۳۹۰px هم PASS ماند (`fixed inset-0 z-99999` عرض ۳۱۶ = عرض فریم، `hScroll=0`) — حذف `paint` امن بود.
- نکتهٔ صادقانه: ستون خرید محصول تستی `sdad` فقط ۱۸۳px است، پس قالب استاندارد (۲۴۸px طبیعی) کمی داخل
  کارت اسکرول می‌شود؛ روی محصولات واقعی با ستون خرید معمولی (۴۰۰px+) کامل جا می‌شود.

## بخش ۳ — قالب استاندارد گارانتی
`PRODUCT_WARRANTY_SECTION_TEMPLATE` با نسخهٔ فشردهٔ کاربر جایگزین شد (۱۷۳۷ کاراکتر، `aria-label`، بدون
`flex h-full justify-center`)؛ برچسب دکمه به «کارت راهنمای خرید (۳ آیتم)» و راهنمای زیر سوییچ «کل سکشن»
فیلد گارانتی اضافه شد: «ارتفاع پیشنهادی: حداکثر ۳ آیتم / حدود ۴۰۰ پیکسل — بلندتر از این داخل کارت اسکرول
می‌شود.» (تست ادمین PASS).

## بخش ۴ — باگ تصویر محصول mnd (فقط تشخیص، هیچ تغییری داده نشد)
- `thumbnail` محصول: `https://api.aticomarket.com/static/1790254650199-Sample_Produts.webp` و آرایهٔ
  `images` **خالی** است. این فایل نامش «Sample_Produts» است — یک تصویر نمونهٔ عمومی (بطری سبز) و
  **تنها محصولی در کل کاتالوگ (۱ از ۱۰۰)** که این thumbnail را دارد.
- اسکریپت‌های E2E ما هرگز روی این محصول write نکردند: همهٔ `apiSave`ها فقط روی `sdad`
  (`prod_01M2XH2VVFVJ1VQAS9VGG3K3MB`) و فقط روی `metadata` بودند؛ هیچ‌کدام `thumbnail`/`images` نمی‌فرستند و
  هیچ‌کدام روی mnd POST نداشتند (mnd فقط GET می‌شد). ⇒ جابه‌جایی تصویر توسط ما رخ نداده؛ مشکل از
  **دادهٔ اولیهٔ محصول** است (ساخت ۲۰۲۶-۰۹-۲۴T11:43Z با تصویر نمونه و بدون images).
- `object-fit`: گالری اصلی `object-contain` است (نه cover) → بریدگی/بزرگ‌نمایی نداریم؛ آنچه دیده می‌شود خودِ
  فایل نمونه است.
- پیشنهاد فیکس (بدون اجرا): آپلود تصویر واقعی کانسیلر و ست‌کردن `thumbnail` + `images[0]`؛ به‌علاوه یک
  هشدار/گزارش در ادمین برای محصولاتی که thumbnail‌شان `Sample_Produts` است (یا افایل خالی images).

## اسکرین‌شات‌ها — docs/screenshots/g36-g/
`0-equal-height-warranty-vs-purchase.png` (کارت گارانتی و کارت خرید هم‌ارتفاع ۱۸۳=۱۸۳) ·
`1-description-wheel-scroll.png` · `2-warranty-g36g-long-warr.png` (+`2-card-…`) ·
`2b-warranty-mobile.png` · `3-slot-regression.png` · `4-hostile-390.png` ·
`5-admin-warranty-height-hint.png`

## خط قرمزها
صفر git · `slot` و حالت‌های ساده/بلوکی دست‌نخورده · کامپایلر/SsrProbe/BlockErrorBoundary/sanitize/nginx
دست‌نخورده · هیچ تغییری در تصاویر محصولات واقعی داده نشد.
