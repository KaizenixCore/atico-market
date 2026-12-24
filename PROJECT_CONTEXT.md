# PROJECT_CONTEXT.md — آتیکو مارکت (Atico Market)

> **آخرین به‌روزرسانی:** ۲۰ خرداد ۱۴۰۵  
> **نسخه Medusa:** 2.15.5  
> **Monorepo Manager:** Turborepo + npm workspaces

---

## ۱. معرفی پروژه آتیکو مارکت

پروژه **آتیکو مارکت** یک فروشگاه اینترنتی ایرانی (فروش کفش و پوشاک) است که با هسته **Medusa v2** ساخته شده. پروژه از یک معماری **Monorepo** پیروی می‌کند و شامل سه اپلیکیشن اصلی است:

| اپلیکیشن | نقش | پورت پیش‌فرض |
|----------|------|--------------|
| `apps/backend` | سرور Medusa v2 (API + Admin Dashboard داخلی) | `9000` |
| `apps/storefront` | فروشگاه Frontend با Next.js 15 | `8000` |
| `apps/admin` | پنل مدیریت فارسی اختصاصی (RTL) | `3001` |

**شناسه‌های npm:**
- Backend: `@dtc/backend`
- Storefront: `@dtc/storefront`
- Admin: `react-vite-tailwind` (بدون اسکوپ)

---

## ۲. ساختار Monorepo

```
my-medusa-store/
├── package.json               # ریشه پروژه (npm workspaces + Turborepo)
├── turbo.json                 # تنظیمات Turborepo
├── .npmrc                     # تنظیمات npm
├── apps/
│   ├── backend/               # سرور Medusa v2
│   ├── storefront/            # فروشگاه Next.js 15
│   └── admin/                 # پنل مدیریت فارسی RTL
```

### دستورهای Turborepo

```bash
npm run dev                   # اجرای همزمان همه اپ‌ها
npm run build                 # build همه اپ‌ها
npm run backend:seed          # seed کردن دیتابیس
npm run backend:dev           # فقط backend در حالت dev
npm run storefront:dev        # فقط storefront در حالت dev
```

> **توجه:** backend و storefront فقط از طریق `--filter` جداگانه قابل اجرا هستند. admin از طریق turbo تحت پوشش نیست (مستقیماً با `npm run dev` در مسیر apps/admin اجرا می‌شود).

### Overrideهای مهم در root package.json

- `react` و `react-dom` به نسخه `18.3.1` قفل شده‌اند
- `ajv` به نسخه 8 override شده
- `pnpm` overrides برای تایپ‌های React نسخه 19 در نظر گرفته شده (اگرچه پروژه از npm استفاده می‌کند)

---

## ۳. توضیح apps/backend

یک سرور **Medusa v2 (نسخه 2.15.5)** که تمام APIهای تجارت الکترونیک را فراهم می‌کند.

### تکنولوژی‌ها
- **مدیریت بسته:** npm
- **Node.js:** >= 20
- **دیتابیس:** PostgreSQL (از طریق `DATABASE_URL`)
- **فریم‌ورک:** `@medusajs/framework` + `@medusajs/medusa`

### فایل‌های مهم

| فایل | توضیح |
|------|-------|
| `medusa-config.ts` | تنظیمات اصلی (Database URL، CORS، JWT، Cookie) |
| `instrumentation.ts` | برنامه‌های اولیه و ثبت Subscriber |
| `jest.config.js` | تنظیمات تست‌های واحد و integration |
| `src/admin/` | کامپوننت‌های Dashboard اختصاصی Medusa Admin |
| `src/admin/i18n/index.ts` | بین‌المللی‌سازی پنل ادمین داخلی مدوسا |
| `src/api/` | API Routeهای سفارشی (admin و store) |
| `src/jobs/` | Jobهای زمانبندی |
| `src/links/` | Linkهای بین ماژول‌ها |
| `src/modules/` | ماژول‌های سفارشی |
| `src/subscribers/` | Subscriberهای رویدادها |
| `src/workflows/` | Workflowهای سفارشی |
| `src/migration-scripts/initial-data-seed.ts` | اسکریپت seed اولیه |
| `static/` | فایل‌های استاتیک (تصاویر محصولات) |

### اسکریپت‌های در دسترس

| دستور | توضیح |
|-------|-------|
| `npm run dev` | `medusa develop` — سرور توسعه با hot-reload |
| `npm run build` | `medusa build` — build برای تولید |
| `npm run start` | `medusa start` — اجرای سرور در محیط تولید |
| `npm run test:unit` | تست‌های واحد با Jest |
| `npm run test:integration:http` | تست‌های HTTP integration |
| `npm run test:integration:modules` | تست‌های ماژول integration |

### متغیرهای محیطی (.env)

| متغیر | توضیح |
|-------|-------|
| `DATABASE_URL` | اتصال به PostgreSQL |
| `STORE_CORS` | CORS برای store API |
| `ADMIN_CORS` | CORS برای admin API |
| `AUTH_CORS` | CORS برای احراز هویت |
| `JWT_SECRET` | کلید رمزگذاری JWT |
| `COOKIE_SECRET` | کلید رمزگذاری کوکی |

---

## ۴. توضیح apps/storefront

فروشگاه Frontend بر پایه **Next.js 15** که از مدوسا استارتر رسمی (DTC Starter) گرفته شده.

### تکنولوژی‌ها
- **فریم‌ورک:** Next.js 15.5.18 (با Turbopack)
- **SDK:** `@medusajs/js-sdk` 2.15.5
- **کامپوننت‌ها:** `@headlessui/react` + `@radix-ui/react-accordion`
- **آیکون‌ها:** `@medusajs/icons`
- **استایل:** Tailwind CSS 3 با `@medusajs/ui-preset`
- **پرداخت:** Stripe (react-stripe-js)
- **State:** React (بدون Redux یا Zustand)

### ساختار ماژول‌ها

```
src/modules/
├── account/         # حساب کاربری
├── cart/            # سبد خرید
├── categories/      # دسته‌بندی‌ها
├── checkout/        # تسویه حساب (چند مرحله‌ای)
├── collections/     # کلکسیون‌ها
├── common/          # کامپوننت‌های مشترک
├── home/            # صفحه اصلی
├── layout/          # هدر، فوتر، ناوبری
├── order/           # سفارش‌ها
├── products/        # محصولات و جزئیات
├── shipping/        # روش‌های حمل و نقل
├── skeletons/       # حالت‌های بارگذاری
└── store/           # اطلاعات فروشگاه
```

### مسیرها (App Router)

```
/[countryCode]/(checkout)/    # صفحات تسویه حساب
/[countryCode]/(main)/        # صفحات اصلی فروشگاه
```

### متغیرهای محیطی

| متغیر | مقدار پیش‌فرض |
|-------|--------------|
| `NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` | — |
| `NEXT_PUBLIC_MEDUSA_BACKEND_URL` | `http://localhost:9000` |
| `NEXT_PUBLIC_DEFAULT_REGION` | `dk` |
| `NEXT_PUBLIC_BASE_URL` | `https://localhost:8000` |
| `NEXT_PUBLIC_STRIPE_KEY` | (اختیاری) |

---

## ۵. توضیح apps/admin

پنل مدیریت **فارسی (RTL)** که کاملاً اختصاصی و از صفر با React + Vite + Tailwind CSS v4 نوشته شده است.

### تکنولوژی‌ها
- **فریم‌ورک:** React 18.3.1 + Vite 7.3.2
- **استایل:** Tailwind CSS 4.1.17 (با `@tailwindcss/vite`)
- **مسیریابی:** react-router-dom v7
- **فرم:** react-hook-form + zod
- **جدول:** @tanstack/react-table
- **نمودار:** Recharts 2.12.7
- **HTTP Client:** axios + fetch
- **آیکون‌ها:** lucide-react
- **تاریخ:** date-fns v4

### صفحات

| مسیر | کامپوننت | توضیح |
|------|----------|-------|
| `/login` | `LoginPage` | صفحه ورود ادمین |
| `/` | `DashboardPage` | داشبورد با آمار و نمودارها |
| `/products` | `ProductsPage` | لیست محصولات (جدول) |
| `/products/new` | `NewProductPage` | ایجاد محصول جدید |
| `/products/:id` | `ProductDetailsPage` | جزئیات محصول |
| `/products/:id/edit` | `NewProductPage` | ویرایش محصول |
| `/orders` | `OrdersPage` | لیست سفارش‌ها |
| `/customers` | `CustomersPage` | لیست مشتریان |
| `/categories` | `CategoriesPage` | مدیریت دسته‌بندی‌ها |
| `/reports` | `ReportsPage` | گزارش‌ها |
| `/settings` | `SettingsPage` | تنظیمات |

### ساختار کامپوننت‌ها

```
src/components/
├── dashboard/        # ویجت‌های داشبورد (StatCard, RevenueChart, RecentOrders)
├── layout/           # AdminLayout, Sidebar, Topbar, MobileSidebar
├── products/         # ProductForm, ProductFormTabs, ProductsTable, ProductStatusBadge
└── shared/           # DataTable, EmptyState, ErrorState, LoadingState, ImageUploader, PageHeader
```

### امنیت

- توکن احراز هویت در `localStorage` / `sessionStorage` ذخیره می‌شود
- چک می‌کند که `medusa_admin_token`، `admin_token`، `auth_token`، `token`، `access_token` یا `jwt` وجود دارد
- اعتبارسنجی ادمین از طریق API `POST /auth/user/emailpass`
- کاربر پیش‌فرض: `superadmin@atico.com` / `Admin2024!`

---

## ۶. دستورهای اجرای پروژه

### شروع کار (توسعه)

```bash
# از ریشه monorepo
cd ~/atico-modern/storefront/my-medusa-store

# نصب وابستگی‌ها
npm install

# اجرای همزمان backend + storefront
npm run dev

# اجرای جداگانه backend
npm run backend:dev

# اجرای جداگانه storefront
npm run storefront:dev

# اجرای admin پنل فارسی (مستقل)
cd apps/admin && npm run dev
```

### راه‌اندازی اولیه (Seed)

```bash
# ابتدا کانفیگ دیتابیس را در apps/backend/.env تنظیم کنید
DATABASE_URL=postgres://user:pass@localhost:5432/atico_medusa

# سپس migration و seed
cd apps/backend
npx medusa db:migrate
npx medusa db:seed -f src/migration-scripts/initial-data-seed.ts

# ایجاد کاربر ادمین
npx medusa user -e admin@test.com -p supersecret
```

### تست‌ها (backend)

```bash
npm run test:unit
npm run test:integration:http
npm run test:integration:modules
```

---

## ۷. قوانین توسعه

### اصول کلی
1. **تغییرات در فایل‌های موجود:** فقط با `replace_in_file` و تأیید دقیق SEARCH/REPLACE
2. **فایل‌های جدید:** با `write_to_file` ساخته شوند
3. **کامنت‌های فارسی:** در کدهای admin مجاز است، در backend/storefront ترجیحاً انگلیسی
4. **TypeScript:** Strict mode فعال است. از `any` فقط در موارد ضروری استفاده شود
5. **فونت:** پنل admin از Vazirmatn استفاده می‌کند (RTL). storefront از Inter (LTR)
6. **تغییرات وابستگی‌ها:** نصب/حذف پکیج‌ها نیاز به تأیید دارد
7. **تغییر ساختار دیتابیس:** فقط از طریق ماژول‌های Medusa v2 انجام شود، نه SQL مستقیم

### زبان کد
- **apps/admin:** کامنت‌ها و متن‌های UI به فارسی
- **apps/backend:** کد و کامنت به انگلیسی
- **apps/storefront:** کد و کامنت به انگلیسی

---

## ۸. مسیرهای مهم

| مسیر | توضیح |
|------|-------|
| `~/atico-modern/storefront/my-medusa-store/` | ریشه Monorepo |
| `~/atico-modern/storefront/my-medusa-store/apps/backend/` | سرور Medusa v2 |
| `~/atico-modern/storefront/my-medusa-store/apps/storefront/` | فروشگاه Next.js |
| `~/atico-modern/storefront/my-medusa-store/apps/admin/` | پنل مدیریت فارسی |
| `~/atico-modern/storefront/my-medusa-store/apps/backend/medusa-config.ts` | کانفیگ اصلی مدوسا |
| `~/atico-modern/storefront/my-medusa-store/apps/admin/src/lib/medusa-client.ts` | کلاینت API مدوسا (Admin) |
| `~/atico-modern/storefront/my-medusa-store/apps/admin/src/types/medusa.ts` | تایپ‌های مدوسا v2 |
| `~/atico-modern/storefront/my-medusa-store/apps/backend/src/migration-scripts/initial-data-seed.ts` | اسکریپت seed |
| `~/atico-modern/storefront/my-medusa-store/apps/backend/src/admin/i18n/index.ts` | i18n پنل داخلی مدوسا |

---

## ۹. نکات مهم درباره Medusa v2

### معماری
- **Modular Architecture:** تمام قابلیت‌های تجاری به صورت ماژول‌های مجزا
- **Workflows:** عملیات تجاری از طریق Workflowهای قابل ترکیب
- **Links:** اتصال بین موجودیت‌های مختلف از طریق Linkها
- **Subscribers:** واکنش به رویدادهای سیستمی
- **API Routes:** امکان اضافه کردن APIهای سفارشی در `src/api/{admin|store}/custom/`

### تفاوت‌های کلیدی با v1
1. دیتابیس با PostgreSQL (SQLite فقط برای توسعه)
2. احراز هویت از طریق `POST /auth/user/emailpass`
3. تصاویر به صورت آرایه‌ای از آبجکت‌های `{ url: string }` ارسال می‌شوند
4. موجودی (Inventory) از طریق Inventory Module مدیریت می‌شود و در خود واریانت نیست
5. فیلد `inventory_quantity` در واریانت ممکن است مقدار واقعی نداشته باشد
6. Product Options و Variants باید در POST اولیه محصول ارسال شوند
7. Publishable API Key برای دسترسی storefront الزامی است
8. Sales Channel تعیین می‌کند کدام محصول در کدام کانال فروش نمایش داده شود

### API Endpointهای مهم

| مسیر | توضیح |
|------|-------|
| `POST /auth/user/emailpass` | ورود ادمین |
| `GET /admin/products` | لیست محصولات (با پشتیبانی `fields`) |
| `POST /admin/products` | ایجاد محصول |
| `GET /admin/products/:id` | جزئیات محصول |
| `POST /admin/products/:id` | به‌روزرسانی محصول |
| `DELETE /admin/products/:id` | حذف محصول |
| `GET /admin/orders` | لیست سفارش‌ها |
| `GET /admin/customers` | لیست مشتریان |
| `GET /admin/product-categories` | لیست دسته‌بندی‌ها |
| `GET /admin/collections` | لیست کلکسیون‌ها |
| `GET /admin/regions` | لیست مناطق |

### نکات API
- Admin API نیاز به `Authorization: Bearer <token>` دارد
- Store API نیاز به `x-publishable-api-key: <key>` دارد
- پارامتر `fields` برای انتخاب فیلدهای response استفاده می‌شود
- برای دریافت کامل داده‌های وابسته از `*variants.prices` و `*images` استفاده کنید

---

## ۱۰. نکات مهم درباره پنل فارسی RTL

### وضعیت فعلی
- **direction:** تمام HTML در پنل admin به صورت `rtl` تنظیم شده
- **فونت:** Vazirmatn (فونت وزیرمتن) برای کل پنل
- **اسکرول‌بار:** استایل اختصاصی برای راست‌چین
- **منوها:** Sidebar در سمت راست (با mobile drawer)
- **اعداد:** از اعداد فارسی استفاده می‌شود (`persian-nums` کلاس)

### استایل‌های خاص RTL
- جداول: `direction: rtl` و `text-align: right`
- نمودارهای Recharts: با `direction: ltr` wrapper شده‌اند (چون کتابخانه LTR است)
- اینپوت‌های عددی: `direction: ltr` (برای تایپ اعداد انگلیسی در فرم‌ها)
- سایه منو: `sidebar-shadow` با `box-shadow: -4px 0 24px` (سایه در سمت چپ برای RTL)

### کامپوننت‌های مهم
- **AdminLayout:** چیدمان اصلی با Sidebar + Topbar + Content
- **Sidebar:** منوی کناری با آیکون‌ها و متن فارسی
- **MobileSidebar:** منوی کشویی برای موبایل
- **Topbar:** نوار بالایی با دکمه منوی همبرگری و اطلاعات کاربر
- **DataTable:** جدول داده با صفحه‌بندی
- **Form:** فرم‌ها با react-hook-form + zod validation

### ترجمه‌ها
- تمام متن‌های UI در کامپوننت‌ها به صورت مستقیم به فارسی نوشته شده (بدون i18n)
- نام ماهای شمسی (فروردین تا اسفند) به صورت دستی در `getRevenueChartData` تعریف شده
- پیام‌های خطا و موفقیت به فارسی هستند
- پنل i18n داخلی مدوسا (`src/admin/i18n/`) خالی است و فعلاً استفاده نمی‌شود

---

## ۱۱. کارهایی که نباید بدون اجازه انجام شوند

### ❌ ممنوعیت‌های مطلق
1. **تغییر ساختار دیتابیس (Schema):** بدون هماهنگی، اسکیما عوض نشود
2. **حذف دیتا:** هیچ دیتایی از دیتابیس حذف نشود
3. **تغییر .env:** مقادیر فایل‌های `.env` تغییر داده نشود مگر با تأیید صریح
4. **تغییر وابستگی‌ها:** هیچ پکیجی نصب/حذف/آپدیت نشود مگر با اجازه
5. **تغییر پورت‌ها:** پورت‌های پیش‌فرض (backend:9000، storefront:8000، admin:3001) تغییر نکنند
6. **تغییر root package.json:** اسکریپت‌ها و workspaces در ریشه تغییر نکنند
7. **حذف فایل‌های استاتیک:** فایل‌های داخل `static/` حذف نشوند

### ⚠️ موارد نیازمند تأیید
1. **تغییر در `medusa-config.ts`:** هر تغییری در کانفیگ backend نیاز به تأیید دارد
2. **تغییر routing:** مسیرهای جدید یا تغییر مسیرهای موجود نیاز به تأیید دارد
3. **API جدید:** اضافه کردن API Route سفارشی نیاز به بررسی دارد
4. **کامپوننت‌های جدید در Admin:** اضافه کردن صفحه جدید نیاز به تأیید Layout دارد
5. **تغییر فونت یا استایل‌های全局:** فقط با هماهنگی
6. **تغییر کلاینت مدوسا (`medusa-client.ts`):** این فایل حیاتی است، تغییرات باید دقیق بررسی شوند
7. **تغییر `turborepo.json`:** تنظیمات pipeline تغییر نکند
8. **تغییر متغیرهای محیطی:** افزودن/حذف متغیرهای محیطی نیاز به تأیید دارد
9. **تغییر محتوای دیتابیس:** عملیات bulk روی دیتا نیاز به تأیید دارد

### ✅ کارهای بدون نیاز به تأیید
1. رفع باگ‌های UI در کامپوننت‌های admin
2. بهبود نمایش داده‌ها در جداول و فرم‌ها
3. اضافه کردن کامپوننت‌های shared جدید
4. بهبود accessibility و تجربه کاربری
5. رفع خطاهای TypeScript
6. بهینه‌سازی عملکرد (غیر از تغییرات ساختاری)