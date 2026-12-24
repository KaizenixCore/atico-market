"use client"

import { useParams } from "next/navigation"

import LocalizedClientLink from "@modules/common/components/localized-client-link"

/**
 * بدنهٔ ۴۰۴ — کلاینتی تا countryCode را از پارامترهای سگمنت بداند و
 * همهٔ لینک‌ها/فرم جستجو با پیشوند درست (/ir/...) ساخته شوند.
 */
export function NotFoundBody() {
  const params = useParams()
  const countryCode =
    (params?.countryCode as string | undefined) ||
    process.env.NEXT_PUBLIC_DEFAULT_REGION ||
    "ir"

  return (
    <main dir="rtl" className="bg-[#faf8f5]">
      <div className="content-container py-16 sm:py-24">
        <div className="mx-auto max-w-xl text-center">
          <p className="text-7xl font-black leading-none text-orange-500/90">۴۰۴</p>
          <h1 className="mt-4 text-2xl font-black text-slate-900">صفحه‌ای پیدا نشد</h1>
          <p className="mt-2 text-sm leading-7 text-slate-500">
            آدرس واردشده وجود ندارد یا حذف شده است. از جستجو استفاده کنید یا به صفحهٔ اصلی برگردید.
          </p>

          <form
            action={`/${countryCode}/store`}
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

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 text-sm">
            <LocalizedClientLink href="/store" className="rounded-full border border-slate-200 bg-white px-4 py-2 text-slate-700 transition hover:border-orange-300 hover:text-orange-600">
              فروشگاه
            </LocalizedClientLink>
            <LocalizedClientLink href="/faq" className="rounded-full border border-slate-200 bg-white px-4 py-2 text-slate-700 transition hover:border-orange-300 hover:text-orange-600">
              سوالات متداول
            </LocalizedClientLink>
            <LocalizedClientLink href="/rules" className="rounded-full border border-slate-200 bg-white px-4 py-2 text-slate-700 transition hover:border-orange-300 hover:text-orange-600">
              قوانین و مقررات
            </LocalizedClientLink>
          </div>

          <div className="mt-8">
            <LocalizedClientLink
              href="/"
              className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/20 transition-colors hover:bg-orange-600"
            >
              بازگشت به خانه
            </LocalizedClientLink>
          </div>
        </div>
      </div>
    </main>
  )
}