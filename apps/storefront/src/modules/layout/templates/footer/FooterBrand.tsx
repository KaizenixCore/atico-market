"use client"

import { BadgeCheck } from "lucide-react"
import { ABOUT_TEXT, SOCIALS_DESKTOP, SOCIALS_MOBILE } from "./footer-data"

/**
 * بخش ۲ — لوگو، توضیحات، بج «برند معتبر» و شبکه‌های اجتماعی.
 * موبایل: متن وسط‌چین، سوشیال با ترتیب Instagram/Send/MessageCircle/Linkedin.
 * دسکتاپ: متن راست‌چین، بج نمایش داده می‌شود، سوشیال آینه‌ای (Linkedin/.../Instagram).
 *
 * `socialOverrides` یک Record<string,string> ساده (label→href واقعی از CMS) است؛
 * آیکون‌ها مستقیماً در این فایل ایمپورت می‌شوند (client component).
 */
export default function FooterBrand({
  logoUrl,
  logoVersion,
  socialOverrides,
  aboutText,
}: {
  logoUrl: string | null
  logoVersion: string
  socialOverrides: Record<string, string>
  aboutText?: string | null // G21 — از footer_about_text؛ خالی = fallback ABOUT_TEXT
}) {
  // آرایه‌های ثابت از footer-data.ts + جایگزینی href از CMS
  // G23 — هر شبکهٔ اجتماعی که لینک واقعی ندارد (خالی یا "#") کلاً رندر نمی‌شود؛
  // مثلاً لینکدین تا وقتی footer_linkedin پر نشده، آیکونی در فوتر ندارد.
  const withHref = (list: typeof SOCIALS_MOBILE) =>
    list
      .map((s) => ({ ...s, href: (socialOverrides[s.label] ?? s.href).trim() }))
      .filter((s) => s.href.length > 0 && s.href !== "#")
  const mobileSocials = withHref(SOCIALS_MOBILE)
  const desktopSocials = withHref(SOCIALS_DESKTOP)

  return (
    <div className="md:text-right">
      {/* ─── لوگو ─── */}
      {/* G47 — در دسکتاپ فاصلهٔ زیر لوگو ۴px کم شد (md: فقط؛ موبایل دست‌نخورده) */}
      <div className="mb-5 flex justify-center md:mb-4 md:block">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`${logoUrl}?v=${logoVersion}`}
            alt="آتیکو مارکت"
            className="h-11 w-auto md:h-12"
          />
        ) : (
          <div className="inline-flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 via-red-500 to-rose-600 shadow-lg shadow-orange-500/25 md:h-12 md:w-12">
              <span className="text-xl font-black text-white">A</span>
            </div>
            <span className="text-base font-black leading-tight text-white md:text-lg">
              آتیکو <span className="text-[#f47b20]">مارکت</span>
            </span>
          </div>
        )}
      </div>

      {/* ─── توضیحات (G21 — از footer_about_text؛ fallback: ABOUT_TEXT) ─── */}
      {/* G47 — فاصلهٔ زیر متن توضیحات در دسکتاپ ۲۰→۸px (md: فقط) */}
      <p className="mb-5 text-center text-[13px] leading-7 text-gray-400 md:mb-2 md:text-right">
        {aboutText && aboutText.length > 0 ? aboutText : ABOUT_TEXT}
      </p>

      {/* ─── بج «برند معتبر و تاییدشده» فقط دسکتاپ ─── */}
      {/* G47 — فاصلهٔ زیر بج «برند معتبر» در دسکتاپ ۲۴→۸px (md: فقط) */}
      <div className="mb-6 hidden md:mb-2 md:flex">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f47b20]/40 bg-[#f47b20]/10 px-3 py-1 text-[11px] font-medium text-[#f47b20]">
          <BadgeCheck className="h-3.5 w-3.5" />
          برند معتبر و تاییدشده
        </span>
      </div>

      {/* ─── شبکه‌های اجتماعی ─── */}
      <div className="flex justify-center gap-2.5 md:justify-start" dir="ltr">
        {/* موبایل: Instagram, Send, MessageCircle, Linkedin */}
        {mobileSocials.map((s) => (
          <SocialIcon key={`m-${s.label}`} item={s} className="md:hidden" />
        ))}
        {/* دسکتاپ: Linkedin, MessageCircle, Send, Instagram */}
        {desktopSocials.map((s) => (
          <SocialIcon key={`d-${s.label}`} item={s} className="hidden md:flex" />
        ))}
      </div>
    </div>
  )
}

/* ─── آیکون شبکه اجتماعی: دایره با هاور نارنجی ─── */
function SocialIcon({
  item,
  className,
}: {
  item: (typeof SOCIALS_MOBILE)[number]
  className?: string
}) {
  return (
    <a
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={item.label}
      className={`${className} flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.06] text-gray-400 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#f47b20]/40 hover:bg-[#f47b20]/15 hover:text-[#f47b20] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47b20]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d1326]`}
    >
      <item.icon className="h-4 w-4" />
    </a>
  )
}
