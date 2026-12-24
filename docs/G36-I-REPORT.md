# G36-I — گالری بدون زوم، گارانتی بدون اسکرول، لوگوی برند بزرگ‌تر

## بخش ۱ — گالری هدر (دیگر به ارتفاع ستون کناری کشیده نمی‌شود)
- رنده: ردیف ۱ در `apps/storefront/src/modules/products/templates/index.tsx`: `items-stretch` → `items-start`
  و `h-full` از `aside` حذف شد.
- ساختار نمایش: کادر اصلی گالری (`product-gallery/index.tsx`) از `aspect-[4/3]` به **`aspect-[4/5]`** (راهنمای
  ۸۰۰×۱۰۰۰) تغییر کرد — هم دسکتاپ (`تغییر ۲۶۹`) هم موبایل (SwiperSlide). تصویر داخلش `object-contain` است.
- اندازه‌گیری mnd (قبل از فیکس): `aside` = 571×521 — کادر عریض ۴:۳ که تصویر ۴:۵ را له/نامهربان نشان می‌داد؛ بعد
  از فیکس: کادر 569×711 (aspect 0.8)، تصویر natural 400×500 با `contain` و اسکیل یکنواخت: دی‌اسکتاپ sx=sy=1.42،
  موبایل sx=sy=0.84 — صفر کراپ/زوم، صفر letterbox، `hScroll=0`.

## بخش ۲ — گارانتی: تصمیم صریح کاربر — هرگز اسکرول داخلی
- ساختار lock ارتفاعی G36-H (grid item خالی + `md:absolute` + `flex-1 overflow-y-auto`) **کاملاً حذف** شد؛ کارت در
  جریان طبیعی صفحه می‌آید (position static/relative، بدون max-height، بدون overflow-y، بدون absolute).
- رندهٔ ۲: `items-stretch` → `items-start` در template های صفحهٔ محصول.
- فقط مهارهای امنیتی ماندند: `contain:layout`، `isolate`، `transform:translateZ(0)`، `overflow-x:hidden` + `min-w-0
  max-w-full` + قانون عرض فرزندان — همگی دست‌نخورده.
- قالب جدید گارانتی (`MndPurchaseCard`) با p-4/text-base/space-y-3 در `tsx-template.ts` جایگزین شد و راهنمای
  ادمین هم به‌روز شد («اگر بلندتر شود، کارت از ستون خرید بلندتر می‌نشیند — بدون اسکرول، بدون برش»).
- اعداد (sdad): قالب استاندارد `cardH=320` در برابر `buyH=183` — کارت چند پیکسل بالاتر می‌نشیند (پذیرفته‌شده)؛
  `scrollH=clientH=290` ⇒ **صفر اسکرول**. کد بلند ۲۲ ردیفه: `cardH=734`, `buyH=183`, `scrollH=clientH=704` — صفحه
  بلندتر می‌شود، هیچ اسکرول/برشی نیست.

## بخش ۳ — لوگوی برند
- `components/brand-logo/index.tsx`: `h-6 max-w-[80px]` → `h-8 max-w-[112px]` (+۳۳٪). اندازه‌گیری واقعی: ۲۴×۴۸ →
  ۳۲×۶۴ (+۳۳٪ در هر دو بعد، +۷۷٪ مساحت) در ۳۹۰/۷۶۸/۱۴۴۰px؛ داخل کارت اطلاعات، بدون تداخل با چیپ‌ها (برخورد
  هندسی خواهرها = صفر)، بدون اسکرول افقی.

## تست‌ها (`.g36i-e2e.mjs`) — **ALL G36-I PASS** (۲۴ PASS / ۰ FAIL)
گالری ۴:۵ + اسکیل یکنواخت (۱۴۴۰ و ۳۹۰) · گارانتی قالب و کد بلند: صفر اسکرول/کات · خصمانهٔ `fixed inset-0
z-99999` @390: `hScroll=0`, fixed در فریم (۳۱۶=۳۱۶), کارت در ویوپورت · رگرسیون slot دست‌نخورده (۱۶۸px +
overscroll contain + paint + بج‌ها) · لوگو در سه عرض.

## اسکرین‌شات — docs/screenshots/g36-i/
`1-gallery-1440-before/after.png` · `1-gallery-390-before/after.png` · `2-warranty-template.png` ·
`2-row-template.png` · `2-warranty-long.png` · `3-hostile-390.png` · `4-slot-regression.png` ·
`5-logo-{1440,768,390}.png`

## نکته/تصحیح نسبت به G36-H
تشخیص قبلی «images این محصول خالی است» نادرست بود — تصاویر واقعی ۴۰۰×۵۰۰ در storefront سرو می‌شوند؛ فقط
`thumbnail` متادیتا به فایل نمونهٔ `Sample_Produts.webp` اشاره می‌کند (بدون تغییر، طبق تصمیم کاربر).

## خط قرمزها
صفر git · description section دست‌نخورده · کامپایلر/SsrProbe/BlockErrorBoundary/nginx دست‌نخورده ·
تصاویر محصولات واقعی تغییر نکردند. sdad در پایان روی قالب‌های shipment (section) برگشت و PDP عمومی 200 است.