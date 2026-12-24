# طرح فازی پروژهٔ چت آتیکو (chat-plan)

محیط DEV: `/opt/atico/dev/my-medusa-store`
پورت‌ها: DEV admin `3100`، production admin `3001`، backend `9100`، storefront `8100`.

مراحل به‌صورت خطی اجرا می‌شوند؛ هر مرحله فقط بعد از تأیید معیار پذیرشِ
مرحلهٔ قبل شروع می‌شود. هیچ مرحله‌ای بیشتر از ۳ فایل را تغییر نمی‌دهد.

---

## مرحلهٔ ۰ — عیب‌یابی loading پنل admin (فقط تشخیص، بدون تغییر کد)

**هدف:** پیدا کردن علت ماندن پنل admin روی صفحهٔ loading. در این مرحله هیچ
فایلی تغییر نمی‌کند؛ فقط یک گزارش علت صادر می‌شود.

**فایل‌های درگیر (برای بررسی، نه ویرایش):**
1. `apps/admin/vite.config.ts` (پیکربندی dev server و proxy به backend:9100)
2. `apps/admin/src/components/layout/AdminLayout.tsx` (احتمالاً bootstrap/دریافت
   دادهٔ اولیه که loading را نگه می‌دارد)
3. `apps/admin/index.html` (نکتهٔ مهم: پنل زیر base path مخفی
   `/atico-secure-2026/` سرو می‌شود؛ دسترسی مستقیم به `:3100` ممکن است
   shell متفاوتی بدهد)

**مراحل تشخیص (هر کدام یک دستور جداگانه):**
1. `curl -sS -o /dev/null -w "%{http_code}" http://localhost:9100/health` —
   آیا backend اصلاً بالاست؟
2. `curl -sS -o /dev/null -w "%{http_code}" http://localhost:3100/` —
   آیا dev server admin پاسخ می‌دهد؟
3. بررسی Network Tab مرورگر روی `:3100` برای درخواست‌های pending یا
   status‌های ۴xx/۵xx به سمت `:9100` (به‌ویژه endpoint هایی مثل `/admin/me`
   یا پروفایل کاربر).
4. بررسی Console برای خطای JS یا CSP (طبق comment در `index.html` قبلاً
   مشکلات CSP/CSS Outside وجود داشته).
5. خواندن `AdminLayout.tsx` برای یافتن state ای به نام loading که در صورت
   ناموفق بودن fetch هرگز `false` نمی‌شود (عدم timeout / عدم catch).

**معیار پذیرش:** یک گزارش کوتاه که دقیقاً بگوید loading از کدام منبع می‌آید:
backend down، endpoint ناموجود، proxy اشتباه، یا promise که هیچ‌گاه settle
نمی‌شود. گزارش باید بگوید آیا راه‌حل ساده است (یک مرحلهٔ ۰-ب) یا نیاز به
مرحلهٔ جداگانه دارد.

**روش تست:** پنل در حالت dev باز شود و صفحه تا ظاهر شدن محتوای واقعی
(نه spinner) پیش برود؛ لاگ‌های network و console ضمیمهٔ گزارش شوند.

**روش بازگشت:** این مرحله فقط خواندن/تشخیص است؛ چیزی برای rollback وجود ندارد.

### گزارش عیب‌یابی مرحلهٔ ۰ (۱۳ مهر ۱۴۰۵)

**علت ریشه‌ای (قطعی):** پنل ادمینِ DEV اصلاً در حال اجرا نیست. روی پورت `3100` چیزی گوش
 نمی‌دهد و تنها سرور ادمینِ روشن، یک `vite preview` **تولیدی** از یک checkout دیگر است. 
 بنابراین هرچه در `localhost:3100` باز می‌شود یا یک پورتِ کاملاً مرده است، یا پنل 
 تولیدیِ مسیرِ دیگری که با پروژهٔ DEV هیچ ارتباطی ندارد. این یک مشکل محیطی است، 
 نه باگِ کد.

**شواهد (فایل:خط / دستور):**
1. سلامت backend DEV: `curl http://127.0.0.1:9100/health` → `200`. backend بالا و 
   سالم است؛ علت از اینجا نیست.
2. `ss -ltnp`: هیچ listener روی پورت `3100` وجود ندارد. `curl -s -o /dev/null 
   -w "%{http_code}" http://127.0.0.1:3100/` → `000` (ارتباط برقرار نمی‌شود).
3. `apps/admin/vite.config.ts:108` پورت dev server را `3001` تعریف کرده (نه `3100`) 
   و **هیچ بلوک `server.proxy`ای به backend:9100 در کل فایل وجود ندارد** — برخلاف 
   فرضِ طرح (مرحلهٔ تشخیص ۱ و comment خط ۱۷ این سند).
4. تنها سرور ادمینِ در حال اجرا روی `3001` از طریق `/proc/<pid>/cmdline`:
   `node /opt/atico/my-medusa-store/node_modules/.bin/vite preview --host 0.0.0.0 
   --port 3001` — یعنی `vite preview` (حالت production) از `/opt/atico/my-medusa-store`، 
   یک checkoutِ مجزا (مؤرخ ۷ مهر) غیر از مسیرِ DEV (`/opt/atico/dev/my-medusa-store`).
5. envِ همان checkoutِ در حال اجرا: `VITE_MEDUSA_BACKEND_URL=https://api.aticomarket.com` 
   (تولیدی)، در حالی که env پروژهٔ DEV در `apps/admin/.env:1` برابر 
   `http://localhost:9100` است. بررسی نهایی: `curl https://api.aticomarket.com/health` 
   → `200` (API تولیدی از این ماشین قابل دسترس است، پس آن preview به درستی کار 
   می‌کند — ولی «پنل DEV» نیست).
6. nginx در `/etc/nginx/sites-available/atico:83-87` پیشوند `/atico-secure-2026` را 
   strip کرده و به `127.0.0.1:3001` پاس می‌دهد؛ یعنی مسیر عمومی پنل به همان preview 
   تولیدی ختم می‌شود.
7. CSP سروشده توسط سرورِ در حال اجرا (`curl -sI http://127.0.0.1:3001/atico-secure-2026/`):
   `connect-src 'self' https://api.aticomarket.com`. استثنای loopback در 
   `buildDevSecurityHeaders` (`apps/admin/vite.config.ts:78-98`) **فقط** برای dev server 
   واقعی فعال می‌شود (`command === "serve" && mode === "development" && !isPreview`، 
   خط ۱۰۱) و در `vite preview` هرگز اجرا نمی‌شود (خط ۱۱۲-۱۱۷).
8. کد DEV در صورت خطا می‌شکند: `ModulesProvider` در `finally` مقدار `setIsLoaded(true)` 
   را ست می‌کند (`apps/admin/src/lib/modules-context.tsx:42-44`)، `DashboardPage` در 
   `finally` مقدار `setLoading(false)` را (`apps/admin/src/pages/DashboardPage.tsx:47-49`)، 
   و `isAuthenticated()` (`apps/admin/src/routes.tsx:65-79`) فقط به‌صورت همگام 
   `localStorage` را می‌خواند. بنابراین promiseای که هرگز settle نشود در لایهٔ 
   bootstrap وجود ندارد و spinnerِ بی‌پایان از سمت کدِ DEV نیست.

**نتیجهٔ گزینش بین چهار منبعِ طرح:** نه backend down است، نه endpoint ناموجود، نه 
proxy اشتباه (چون اصلاً proxy‌ای وجود ندارد) و نه promiseِ معلق. علتِ واقعی **سومین 
حالتِ ممکن** است: «سرور اشتباه در حال اجراست» — یک preview تولیدی از checkout دیگر، 
روی پورتی غیر از پورتِ مستندشده در طرح.

**پیشنهاد اصلاح (در این مرحله اعمال نمی‌شود):**
1. توقفِ `vite preview` در حال اجرا از `/opt/atico/my-medusa-store` و اجرای dev server 
   واقعی از `apps/admin` در checkoutِ DEV (دستور `vite`). با config موجود این سرور روی 
   پورت `3001` با `base=/atico-secure-2026/` بالا می‌آید و `buildDevSecurityHeaders` 
   مبدأ `http://localhost:9100` را به `connect-src` اضافه می‌کند.
2. آدرسِ صحیحِ دسترسی: `http://localhost:3001/atico-secure-2026/`. پورتِ `3100` در 
   خط ۴ این سند اشتباه است و باید به `3001` اصلاح شود (یا dev server با 
   `--port 3100` اجرا شود تا با سند تطابق داشته باشد).
3. اختیاری (سخت‌گیری): افزودنِ `server.proxy` در `apps/admin/vite.config.ts` برای 
   endpointهای backend تا درخواست‌ها same-origin شوند و وابستگی به استثنای CSP در 
   dev از بین برود.

---

## مرحلهٔ ۱ — اصلاح aria-expanded و aria-controls ویجت چت

**هدف:** دسترس‌پذیری دکمهٔ لانچر: `aria-expanded` باید از state `open` بیاید و
`aria-controls` باید به عنصری واقعی در DOM ارجاع دهد.

**فایل درگیر (۱):**
1. `apps/storefront/src/modules/chat/components/chat-widget/index.tsx`

**مشاهدات فعلی کد:**
- خط ۷۵۱: `aria-expanded="false"` به‌صورت ثابت نوشته شده.
- خط ۷۵۲: `aria-controls="chat-panel"`.
- خط ۴۷۳: `id="chat-panel"` روی پنل وجود دارد، اما پنل فقط وقتی رندر می‌شود
  که `open === true` باشد (ساختار `{open ? <panel> : <launcher>}` در خطوط
  ۴۶۵ و ۷۴۶). بنابراین در حالت بسته، `aria-controls` به عنصری که در DOM نیست
  ارجاع می‌دهد و چون لانچر فقط در حالت بسته رندر می‌شود، `aria-expanded`
  همیشه `"false"` می‌ماند.

**تغییرات پیشنهادی (در مرحلهٔ اجرا):**
- `aria-expanded={open}` به جای رشتهٔ ثابت.
- پنل `id="chat-panel"` را نگه دارد؛ برای معتبر بودن `aria-controls` در هر دو
  حالت، یا لانچر همیشه mounted بماند و پلنل با کلاس `hidden` مدیریت شود، یا
  یک wrapper دائمی با آن id اطراف پنل ساخته شود. تصمیم نهایی هنگام اجرا
  بر اساس ساده‌ترین راهی گرفته می‌شود که کمترین به هم ریختگی چیدمان را دارد.

**معیار پذیرش:**
1. وقتی ویجت بسته است، لانچر `aria-expanded="false"` دارد.
2. وقتی باز است، `aria-expanded="true"` و `aria-controls` به عنصری موجود در
   DOM با `id="chat-panel"` اشاره می‌کند.
3. هیچ به‌هم‌ریختگی بصری در چیدمان موبایل/دسکتاپ ایجاد نمی‌شود.

**روش تست:**
- بررسی دستی با DevTools (Accessibility pane) در حالت باز و بسته.
- تست component با React Testing Library + jsdom: رندر ویجت، کلیک روی
  `[data-testid=chat-launcher]`، assert کردن `aria-expanded` و وجود عنصر
  `#chat-panel` در document. (الگوی تست موجود `pure.unit.spec.ts` برای لایهٔ
  خالص backend است؛ برای کامپوننت React از همین نظم نام‌گذاری
  `*.unit.spec.tsx` استفاده شود.)

**روش بازگشت:** `git checkout` روی همین فایل؛ چون فقط یک فایل است، بازگشت
آن‌یکی است.

---

## مرحلهٔ ۲ — طراحی guest token و مالکیت conversation

**هدف:** طراحی (نه پیاده‌سازی کامل) مکانیزم توکن مهمان و نگاشت آن به
conversation، به‌طوری که storefront بدون لاگین بتواند صاحب یک مکالمه باشد و
backend بتواند مالکیت را تأیید کند.

**فایل‌های درگیر (۳):**
1. `apps/backend/src/lib/chat/pure.ts` (منطق خالص موجود: `MAX_MESSAGE_LENGTH`،
   `MAX_GUEST_NAME_LENGTH`، `GUEST_TOKEN_BYTES`، `escapeHtml`،
   `validateMessageContent`، نوع‌های `ChatRole`/`ChatStatus`/`MessageStatus`)
2. `apps/backend/src/lib/chat/__tests__/pure.unit.spec.ts` (الگوی تست واحد)
3. `apps/storefront/src/modules/chat/data/sample.ts` (مرجع داده‌های mock فعلی
   که بعداً جایگزین می‌شوند؛ در این مرحله فقط برای استخراج شکل داده خوانده
   می‌شود)

**موارد طراحی که باید مشخص شوند:**
1. **صدور توکن:** backend یک endpoint عمومی (مثلاً `POST /chat/guest-token`)
   می‌دهد یا storefront خودش توکن می‌سازد و backend آن را verify می‌کند؟
   (پیشنهاد: backend صادر کند تا جعل ممکن نباشد.)
2. **ذخیره‌سازی سمت کلاینت:** `localStorage` با کلید ثابت (مثلاً
   `atico_chat_guest_token`) + نام نمایشی مهمان.
3. **نگاشت مالکیت:** `guest_token → conversation_id`؛ اگر توکن معتبر ولی
   بدون conversation بود، یک conversation جدید ساخته می‌شود.
4. **امنیت:** طول توکن (`GUEST_TOKEN_BYTES = 32`)، انقضا، نرخ‌محوری برای
   جلوگیری از سوءاستفاده، و جدا کردن namespace توکن مهمان از توکن admin.
5. **مهاجرت پایگاه داده:** آیا مدل `Conversation`/`ChatMessage` جدید لازم
   است؟ (در این محیط مجوز migration روی DB زنده نداریم؛ باید مطابق comment
   بالای `pure.ts` ابتدا منطق خالص تست شود.)

**معیار پذیرش:**
1. سند طراحی کوتاه (قسمتی از همین فایل یا یک بخش اضافه) که چهار مورد بالا
   را جواب داده باشد.
2. توابع خالص جدید (مثل `generateGuestToken`، `validateGuestToken`،
   `deriveConversationOwnership`) به `pure.ts` اضافه شوند.
3. تست‌های واحد جدید در `pure.unit.spec.ts` با الگوی موجود سبز شوند.

**روش تست:**
- `npm run test` در `apps/backend` محدود به فایل
  `apps/backend/src/lib/chat/__tests__/pure.unit.spec.ts`.
- بررسی دستی: صدور دو توکن متفاوت و اطمینان از عدم برخورد.

**روش بازگشت:** بازگشت `pure.ts` و `pure.unit.spec.ts` به commit قبلی؛ طراحی
در doc باقی می‌ماند.

---

## مرحلهٔ ۳ — اتصال ویجت چت به API واقعی

**هدف:** ویجت چت به‌جای state محلی، پیام‌ها را به backend واقعی ارسال و
دریافت کند (هنوز بدون کارشناس؛ پاسخ‌های خودکار ساده یا خالی).

**فایل‌های درگیر (۳):**
1. `apps/storefront/src/modules/chat/components/chat-widget/index.tsx`
2. `apps/storefront/src/modules/chat/data/sample.ts`
3. یک فایل جدید کلاینت API در storefront (مثلاً
   `apps/storefront/src/modules/chat/api.ts`)

**دامنه:**
- ساخت کلاینت fetch با base URL backend:9100 و ارسال guest token در header.
- جایگزینی `SAMPLE_ROUTE_REPLY(starterId)` (استفاده‌شده در خط ۱۸۸ ویجت) با
  پاسخ واقعی (در این مرحله می‌تواند تأیید سادهٔ دریافت باشد).
- مدیریت خطاها (offline، ۴xx) با پیام فارسی مرتبط.

**معیار پذیرش:**
1. پیام ارسالی در شبکه دیده می‌شود و در پاسخ، شناسهٔ conversation می‌آید.
2. پیام‌ها بعد از reload صفحه با همان guest token بازیابی می‌شوند.
3. در صورت قطعی backend، پیام خطای فارسی نشان داده می‌شود و state می‌شکند.

**روش تست:**
- تست component با mock کردن `fetch` (یا کلاینت API) به سبک
  `*.unit.spec.tsx`.
- تست دستی در حالت dev با مرورگر و DevTools Network.

**روش بازگشت:** بازگشت دو فایل تغییر یافته + حذف فایل جدید `api.ts`.

---

## مرحلهٔ ۴ — حذف داده‌های mock (SAMPLE_ROUTE_REPLY و نمونه‌ها)

**هدف:** خروج کامل از حالت آزمایشی؛ هیچ پاسخ نمونه‌ای در مسیر کاربر نباشد.

**فایل‌های درگیر (۲):**
1. `apps/storefront/src/modules/chat/data/sample.ts`
2. `apps/storefront/src/modules/chat/components/chat-widget/index.tsx`

**دامنه:**
- حذف یا محدود کردن `SAMPLE_ROUTE_REPLY` و سایر ثابت‌های نمونه به استفاده‌های
  مجاز (مثلاً فقط در صفحهٔ preview ادمین).
- به‌روزرسانی کامنت بالای ویجت (خطوط ۳۴–۵۹) که ادعا می‌کند «هیچ API‌ای صدا
  نمی‌زند».
- استخراج شکل دادهٔ پیام از `sample.ts` به یک type مشترک که هم backend و هم
  storefront استفاده کنند.

**معیار پذیرش:**
1. جستجو در storefront نشان می‌دهد `SAMPLE_ROUTE_REPLY` در مسیر کاربر استفاده
   نمی‌شود.
2. type پیام مشترک است و کلاینت و سرور از یک تعریف استفاده می‌کنند.

**روش تست:**
- `grep` برای اطمینان از عدم استفاده.
- build/typecheck storefront بدون خطا.
- تست دستی مسیر شروع کامل.

**روش بازگشت:** بازگشت commit این مرحله.

---

## مرحلهٔ ۵ — اتصال به کارشناس (اپراتور)

**هدف:** وقتی مکالمه نیاز به انسان دارد، به یک کارشناس/اپراتور متصل می‌شود
(یا حداقل در صف قرار می‌گیرد).

**فایل‌های درگیر (۳):**
1. `apps/backend/src/lib/chat/pure.ts` (منطق انتقال وضعیت:
   `ai_active → awaiting_operator → operator_active`)
2. یک فایل جدید سرویس backend (مثلاً
   `apps/backend/src/modules/chat/service.ts`)
3. `apps/storefront/src/modules/chat/components/chat-widget/index.tsx`

**دامنه:**
- تعریف ترتیب صف و تخصیص کارشناس.
- نمایش وضعیت «در انتظار کارشناس» در ویجت.
- (در صورت موجود بودن زیرساخت) ارسال پیام از طریق کانال موجود (مثل تلگرام
  که در `apps/backend/src/api/admin/telegram/...` هست) یا UI ادمین.

**معیار پذیرش:**
1. تغییر وضعیت conversation در backend قابل مشاهده و تست خالص است.
2. کاربر در ویجت وضعیت را می‌بیند.
3. یک پیام از سمت اپراتور به کاربر می‌رسد.

**روش تست:**
- تست واحد خالص برای منطق انتقال وضعیت در `pure.unit.spec.ts`.
- تست یکپارچه با دو کلاینت (کاربر + ادمین) در حالت dev.

**روش بازگشت:** بازگشت commit این مرحله؛ حذف فایل سرویس جدید.

---

## مرحلهٔ ۶ — بخش مدیریت چت در پنل admin

**هدف:** یک صفحهٔ مدیریت/صندوق ورودی برای کارشناسان در پنل admin.

**فایل‌های درگیر (۳):**
1. `apps/admin/src/pages/ChatPreviewPage.tsx` (صفحهٔ preview موجود)
2. `apps/admin/src/routes.tsx` (ثبت route)
3. یک فایل جدید کامپوننت inbox (مثلاً
   `apps/admin/src/components/chat/ChatInbox.tsx`)

**دامنه:**
- تبدیل/گسترش `ChatPreviewPage` به یک inbox واقعی: فهرست conversation‌ها،
- جزئیات مکالمه، ارسال پاسخ.
- استفاده از `isAuthenticated()` (خط ۶۵ `routes.tsx`) برای محافظت route.
- توجه: `ProtectedRoute` فعلی فقط وجود توکن را چک می‌کند؛ برای دسترسی
- اپراتور باید نقش هم بررسی شود.

**معیار پذیرش:**
1. کارشناس وارد می‌شود و فهرست conversation‌های منتظر/فعال را می‌بیند.
2. ارسال پیام از پنل به کاربر در storefront می‌رسد.
3. route محافظت‌شده است.

**روش تست:**
- تست دستی با دو session مرورگر (admin + storefront).
- تست واحد برای منطق نمایش/فیلتر inbox.

**روش بازگشت:** بازگشت commit این مرحله؛ حذف فایل کامپوننت جدید.

---

## نکات کلی

- **الگوی تست:** همهٔ تست‌های خالص backend از الگوی
  `*.unit.spec.ts` (مثل `apps/backend/src/lib/chat/__tests__/pure.unit.spec.ts`)
  پیروی کنند. تست‌های frontend از `*.unit.spec.tsx` با RTL/jsdom.
- **هیچ تغییری بدون گزارش مرحلهٔ قبلی انجام نشود**؛ هر مرحله یک commit
  مجزا با پیام فارسی مرتبط.
- **محدودیت محیط:** مجوز migration روی دیتابیس زنده نداریم؛ منطق خالص
  ابتدا تست شود (طبق comment در `pure.ts`).
- **قانون compiler Medusa:** طبق `docs/KNOWN_ISSUES.md` هر `route.ts` که مسیر
  آن شامل زیررشتهٔ `test` باشد کامپایل نمی‌شود؛ در نام‌گذاری endpoint‌های
  چت از این کلمه استفاده نشود.
