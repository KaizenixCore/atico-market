import { Metadata } from "next"

export const metadata: Metadata = {
  title: "صفحه یافت نشد | آتیکو مارکت",
  description: "صفحه‌ای که دنبالش بودید پیدا نشد.",
  robots: { index: false, follow: true },
}

const COUNTRY = (
  process.env.NEXT_PUBLIC_DEFAULT_REGION || "ir"
).toLowerCase()

const QUICK = [
  { label: "فروشگاه", href: `/${COUNTRY}/store` },
  { label: "سوالات متداول", href: `/${COUNTRY}/faq` },
  { label: "قوانین و مقررات", href: `/${COUNTRY}/rules` },
]

/**
 * 404 برند — برای مسیرهای ناشناخته زیر /{country}/* (و بدون پیشوند کشور).
 *
 * نکتهٔ فنی: Next.js برای URLهای بدون route از همین boundary ریشه استفاده
 * می‌کند و پارامترهای مسیر (countryCode) اینجا در دسترس نیستند؛ پس لینک‌ها
 * با پیشوند ثابت کشور ساخته می‌شوند تا هرگز /undefined/… تولید نشود.
 *
 * app/[countryCode]/not-found.tsx نسخهٔ کامل‌تر (با هدر/فوتر واقعی سایت) است
 * و وقتی routeها notFound() صدا بزنند فعال می‌شود — مثل catch-all صفحات CMS.
 */
export default function NotFound() {
  return (
    <main
      dir="rtl"
      className="flex min-h-screen flex-col items-center justify-center bg-[#faf8f5] px-6 py-16"
    >
      <div className="w-full max-w-xl text-center">
        <p className="text-7xl font-black leading-none text-orange-500/90">۴۰۴</p>
        <h1 className="mt-4 text-2xl font-black text-slate-900">
          صفحه‌ای پیدا نشد
        </h1>
        <p className="mt-2 text-sm leading-7 text-slate-500">
          آدرس واردشده وجود ندارد یا حذف شده است. از جستجو استفاده کنید یا به
          صفحهٔ اصلی برگردید.
        </p>

        {/* جستجوی واقعی → لیست فروشگاه با پارامتر q */}
        <form
          action={`/${COUNTRY}/store`}
          method="get"
          data-testid="notfound-search"
          className="mx-auto mt-7 flex max-w-md items-center gap-2"
        >
          <input
            name="q"
            type="text"
            placeholder="جستجو بین هزاران کالا..."
            className="h-11 min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-4 text-sm text-slate-800 placeholder:text-slate-400 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
          />
          <button
            type="submit"
            className="h-11 shrink-0 rounded-full bg-slate-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-orange-500"
          >
            جستجو
          </button>
        </form>

        {/* لینک‌های سریع */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 text-sm">
          {QUICK.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-slate-700 transition hover:border-orange-300 hover:text-orange-600"
            >
              {l.label}
            </a>
          ))}
        </div>

        {/* CTA بازگشت به خانه */}
        <div className="mt-8">
          <a
            href={`/${COUNTRY}`}
            className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/20 transition-colors hover:bg-orange-600"
          >
            بازگشت به خانه
          </a>
        </div>
      </div>
    </main>
  )
}