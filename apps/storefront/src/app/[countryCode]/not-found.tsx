import { Metadata } from "next"
import { Suspense } from "react"

import Footer from "@modules/layout/templates/footer"
import Nav from "@modules/layout/templates/nav"
import BottomNavBar from "@modules/layout/components/bottom-nav-bar"
import { NotFoundBody } from "./not-found-body"

export const metadata: Metadata = {
  title: "صفحه یافت نشد | آتیکو مارکت",
  description: "صفحه‌ای که دنبالش بودید پیدا نشد.",
  robots: { index: false, follow: true },
}

/**
 * 404 برند برای مسیرهای ناشناخته زیر /{country}/* — مثل /ir/whatever
 *
 * نکتهٔ مهم: این فایل داخل سگمنت [countryCode] است، پس پارامتر countryCode
 * در دسترس کامپوننت‌های کلاینتی (LocalizedClientLink / فرم جستجو) هست و
 * لینک‌ها به‌صورت /ir/... ساخته می‌شوند (نه /undefined/...).
 *
 * هدر/فوتر واقعی سایت اینجا mount می‌شوند تا ۴۰۴ «بخشی از سایت» باشد.
 */
export default function NotFound() {
  return (
    <>
      <Suspense fallback={<div className="sticky top-0 h-20 border-b border-slate-200 bg-white/95" />}>
        <Nav />
      </Suspense>

      <NotFoundBody />

      <Footer />

      <Suspense fallback={null}>
        <BottomNavBar />
      </Suspense>
    </>
  )
}