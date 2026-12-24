"use client"

import type { FooterData } from "./footer-data"
import FooterBenefits from "./FooterBenefits"
import FooterBrand from "./FooterBrand"
import FooterLinks from "./FooterLinks"

/**
 * نمای کلاینت فوتر — چیدمان موبایل و دسکتاپ.
 *
 * G25 — این کامپوننت فقط محتوای اصلی (مزایا/لوگو/لینک‌ها) را رندر می‌کند.
 * تگ <footer>، نوار نمادهای اعتماد (سرور) و نوار پایانی توسط
 * footer/index.tsx (Server Component) کنار هم می‌شوند تا HTML خام
 * نمادها مستقیماً در SSR بنشیند.
 *
 * ساختار کلی (بالا به پایین):
 *   ۱) نوار مزایا
 *   ۲) لوگو + توضیحات + شبکه اجتماعی
 *   ۳) لینک‌های سایت (آکاردئون موبایل / ستون‌های دسکتوب)
 *   (سرور): ۴) نمادهای اعتماد — ۵) نوار پایانی
 */
export default function FooterView(data: FooterData) {
  return (
    <>
      {/* ════════════ موبایل ════════════ */}
      <div className="md:hidden">
        {/* بخش ۱: مزایا — نیمه بیرون از مرز بالایی فوتر */}
        <div className="content-container -translate-y-5">
          <FooterBenefits />
        </div>

        {/* G47 — فاصلهٔ پایین موبایل ۳۲→۱۶px (هدف: ≤16px تا دیوایدر) */}
        <div className="content-container pt-2 pb-4">
          {/* بخش ۲: لوگو + توضیحات + شبکه اجتماعی */}
          <div className="mt-7 text-center">
            <FooterBrand
              logoUrl={data.logoUrl}
              logoVersion={data.logoVersion}
              socialOverrides={data.socialOverrides}
              aboutText={data.aboutText}
            />
          </div>

          {/* بخش ۳: لینک‌ها (آکاردئون) */}
          <div className="mt-6">
            <FooterLinks
              phoneRaw={data.phoneRaw}
              email={data.email}
              address={data.address}
              hours={data.hours}
              linkOverrides={data.linkOverrides}
            />
          </div>
        </div>
      </div>

      {/* ════════════ دسکتوب ════════════ */}
      <div className="hidden md:block">
        {/* بخش ۱: مزایا — نیمه بیرون از مرز بالایی فوتر */}
        <div className="content-container -translate-y-6">
          <FooterBenefits />
        </div>

        {/* G47 — فاصلهٔ پایین دسکتاپ ۴۰→۲۴px (هدف: ≤24px تا دیوایدر) */}
        <div className="content-container pt-3 pb-6">
          {/* بخش ۲+۳: گرید ۱۲ ستونه (راست به چپ در RTL)
              لوگو/سوشیال (۴) | دسترسی سریع (۲) | خدمات مشتریان (۲)
              | اطلاعات تماس (۲) | فضای خالی (۲)
              FooterLinks سه ستون لینک را با md:contents تزریق می‌کند. */}
          <div className="mt-8 grid grid-cols-12 gap-8">
            {/* ستون ۱: لوگو + توضیحات + سوشیال */}
            <div className="col-span-4">
              <FooterBrand
                logoUrl={data.logoUrl}
                logoVersion={data.logoVersion}
                socialOverrides={data.socialOverrides}
                aboutText={data.aboutText}
              />
            </div>

            {/* ستون‌های ۲+۳+۴: لینک‌های سایت (تزریق با md:contents → ۳ × col-span-2) */}
            <FooterLinks
              phoneRaw={data.phoneRaw}
              email={data.email}
              address={data.address}
              hours={data.hours}
              linkOverrides={data.linkOverrides}
            />
          </div>
        </div>
      </div>
    </>
  )
}
