# G36-F — رفع باگ ذخیره‌نشدن فیلد «کد» بعد از G36-E

## علت ریشه‌ای (فرضیهٔ درست: «ب» — با مدرک)
خطای «محتوای «کد» این بخش باید یک شیء با کلید source باشد.» از
`sanitizeProductReactField` (packages/content-core/src/blocks/product-blocks.ts) می‌آمد — نه از
سروَر. آداپتور ادمین `mapReactField(values.description_react_source, …)` در
NewProductPage.tsx مقدار **رشتهٔ خام** فرم (schema: `description_react_source: z.string()`)
را مستقیم به همان وِلی‌دیتور شیء-شکل می‌داد:
- در node با dist واقعی: `sanitizeProductReactField('<code>')` → همان خطای فارسی، و
  `{source, scope:'section'}` → بدون خطا ولی **scope را حذف می‌کرد** (مشکل (الف) هم همین‌جا بود).
- تزهای (الف)‏/(ج) کاذب: schema بک‌اند scope را می‌پذیرفت (خط ۳۰۰) و لود legacy در ادمین هم
  فقط `.source`/`.scope` می‌خواند — هیچ‌کدام throw نمی‌دادند.
- چرا G36-E تشخصیص نداد؟ تست‌های G36-D/E از POST مستقیم API می‌رفتند و هرگز با فرم UI save نشدند.

## تغییرات
1. `packages/content-core/src/blocks/product-blocks.ts` — `readProductReactField()` جدید:
   شکل یکتا `{source, scope}` در همه‌جا؛ coerce فقط در ورودی (رشتهٔ خام → slot، آرایهٔ مصنوعی
   `react_component` ادیتور → slot)، سخت‌گیری قدیمی حفظ (عدد/آرایهٔ بی‌منبع/`source` غیرنص → همان خطا).
   `sanitizeProductReactField` حالا `{source, scope}` برمی‌گرداند (scope دیگر گم نمی‌شود).
2. `apps/backend/src/api/middlewares.ts` — از `clean.scope` (منبع واحد) استفاده می‌کند؛ یک رشتهٔ
   خام که کلاینت قدیمی بفرستد هم بدون 400 نرمال می‌شود.
3. `apps/admin/src/pages/NewProductPage.tsx` — آداپتور save مقدار را به شکل
   `{ source, scope }` به sanitizer می‌دهد و `clean.scope` را ذخیره می‌کند؛ لود با
   `readReactFieldSource/Scope` تولرنت شد (legacy string/array/object بدون scope).
4. `apps/admin/src/components/products/ProductContentBlocksField.tsx` — هشدار scope از
   `PRODUCT_SCOPE_WARNING[variant]`: توضیحات «گرید مشخصات فنی رندر نمی‌شود…» / گارانتی «تیتر و بج‌ها…».

## تست واقعی (E2E از خود پنل — `.g36f-ui-e2e.mjs`)
پنل زیر basename ادمین واقعی `/atico-secure-2026`؛ incony مرورگر فقط CORS تست-هارنس
`--disable-web-security` (AUTH_CORS تولید فقط origin پنل را دارد — لمس نشد).
- توضیحات: تب «کد» → «درج قالب» (سکشن کامل) → «کامپایل و بررسی» (tsx-check-ok) → «کل سکشن»
  → هشدار گرید مشخصات → **ذخیره موفق**.
- گارانتی: همین‌طور + هشدار بج‌ها → **ذخیره موفق**.
- هر دو scope (slot/section) در PDP واقعی رندر شدند (section: `[role=tabpanel]>[data-product-react]`؛
  slot: wrapper storefront + صفر اسکرول افقی).
- سازگاری عقب‌رو: یک ردیف legacy واقعی در DB با حذف مستقیمِ کلید scope (UPDATE بدون middleware)
  → ادمین بدون خطا لود کرد + کد حفظ شد + در PDP به‌صورت slot رندر شد؛ یک `warranty_react` به‌صورت
  رشتهٔ خام از API هم به `{source, scope:'slot'}` نرمال شد و رندر شد.
- رگرسیون: حالت‌های «ساده» و «بلوکی» هر دو با موفقیت ذخیره شدند. `pageerrors: none`.

## اسکرین‌شات — docs/screenshots/g36-f/
`save-description-section.png` · `save-warranty-section.png` (ذخیرهٔ موفق هر دو فیلد) ·
`1-description-code-section-warning.png` · `2-warranty-code-section-warning.png` ·
`3-pdp-both-sections.png` · `4-legacy-no-scope-loads.png` · `save-simple-mode.png` · `save-blocky-mode.png`

## خط قرمزها
صفر git · کامپایلر/SsrProbe/BlockErrorBoundary/PRODUCT_FORBIDDEN_ALWAYS دست‌نخورده ·
دستاوردهای G36-E (کش، scope، section) سالمه (آخرین تست همان قالب‌های section را دوباره نصب کرد) ·
nginx دست‌نخورده. محصول sdad در پایان روی همان حالت G36-E برگشت (هر دو فیلد = قالب section).