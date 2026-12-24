"use client"

import { useState } from "react"
import { ChevronDown, ChevronLeft } from "lucide-react"
import { toPersianDigits } from "@modules/home/data/atico-home-data"
import { CONTACT_INFO, LINK_GROUPS, type FooterLinkEntry } from "./footer-data"

// شناسه ردیف‌های CONTACT_INFO — مبنای جایگزینی مقادیر داینامیک CMS
const PHONE_ROW_INDEX = 0
const EMAIL_ROW_INDEX = 1
const ADDRESS_ROW_INDEX = 2
const HOURS_ROW_INDEX = 3

/**
 * بخش ۴ — لینک‌های سایت.
 * موبایل: سه گروه به‌صورت آکاردئون (همگی بسته پیش‌فرض، مستقل، انیمیشن smooth).
 * دسکتاپ: سه ستون مستقل باز، بدون chevron، فقط accent underline نارنجی زیر عنوان.
 *
 * اطلاعات تماس: ردیف‌های آیکون‌دار (phone/email/address/clock).
 */
export default function FooterLinks({
  phoneRaw,
  email,
  address,
  hours,
  linkOverrides,
}: {
  phoneRaw: string | null
  email: string | null
  address: string | null
  hours: string | null
  linkOverrides?: Record<string, FooterLinkEntry[]> // G23 — لیستهای داینامیک از footer_links_json
}) {
  // G23 — هر گروه، در صورت داشتن لیست معتبر از CMS، جایگزین لیست هاردکد میشود.
  // (سرور قبل از پاسدادن، لیستهای خالی را حذف کرده است ⇒ اینجا همیشه لیست غیرخالی است)
  const groups = LINK_GROUPS.map((g) => {
    const override = linkOverrides?.[g.id]
    return override && override.length > 0 ? { ...g, links: override } : g
  })
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    "quick-access": false,
    "customer-service": false,
    "contact-info": false,
  })

  const toggle = (id: string) =>
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }))

  // اطلاعات تماس (G21): هر ردیف از فیلد متناظر site_setting خوانده می‌شود و
  // فقط در نبود مقدار، fallback ثابت CONTACT_INFO می‌ماند.
  // ردیف ساعات: اگر footer_hours خالی باشد، ردیف کلاً رندر نمی‌شود.
  const contactInfo = CONTACT_INFO.map((item, idx) => {
    if (idx === PHONE_ROW_INDEX) {
      return phoneRaw ? { ...item, primary: phoneRaw } : item
    }
    if (idx === EMAIL_ROW_INDEX) {
      return email ? { ...item, primary: email, secondary: "" } : item
    }
    if (idx === ADDRESS_ROW_INDEX) {
      return address ? { ...item, primary: address } : item
    }
    if (idx === HOURS_ROW_INDEX) {
      return hours
        ? { ...item, primary: hours, secondary: "", preLine: true }
        : item
    }
    return item
  }).filter((_, idx) => !(idx === HOURS_ROW_INDEX && !hours))

  return (
    <>
      {/* ════════════ موبایل: آکاردئون ════════════ */}
      <div className="md:hidden">
        {groups.map((group) => {
          const isOpen = !!openSections[group.id]
          const panelId = `footer-panel-${group.id}`
          return (
            <div key={group.id} className="border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => toggle(group.id)}
                aria-expanded={isOpen}
                aria-controls={panelId}
                className="flex w-full items-center justify-between py-4 text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47b20]/60"
              >
                <span className="flex items-center gap-2 text-sm font-bold text-white">
                  <group.icon className="h-4 w-4 text-[#f47b20]" />
                  {group.title}
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-gray-400 transition-transform duration-300 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {/* پنل با انیمیشن smooth (grid-template-rows: 0fr → 1fr) */}
              <div
                id={panelId}
                className="grid transition-all duration-300 ease-in-out"
                style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
              >
                <div className="overflow-hidden">
                  <div className="pb-4">
                    {group.id === "contact-info" ? (
                      <ContactRowsMobile items={contactInfo} />
                    ) : (
                      <ul className="space-y-0.5">
                        {group.links.map((l, idx) => (
                          <FooterLinkRow key={idx} {...l} />
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* ════════════ دسکتاپ: سه ستون (با md:contents در گرید ۱۲ ستونه والد شرکت می‌کنند) ════════════ */}
      <div className="hidden md:contents">
        {groups.map((group) => (
          // G26 — ستون «اطلاعات تماس» یک واحد پهن‌تر (۳ از ۱۲) تا آدرس در
          // حداکثر ۲ خط بنشیند؛ سه ستون دیگر دست‌نخورده (لوگو ۴، هر لینک ۲).
          <div
            key={group.id}
            className={group.id === "contact-info" ? "col-span-3" : "col-span-2"}
          >
            <ColTitle>{group.title}</ColTitle>
            {group.id === "contact-info" ? (
              <ContactRowsDesktop items={contactInfo} phoneRaw={phoneRaw} email={email} />
            ) : (
              <ul className="space-y-0.5">
                {group.links.map((l, idx) => (
                  <FooterLinkRow key={idx} {...l} />
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </>
  )
}

/* ─── عنوان ستون با accent underline نارنجی ─── */
function ColTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-4 text-[15px] font-bold text-white">
      {children}
      <span className="mt-2 block h-0.5 w-8 rounded-full bg-[#f47b20]" />
    </h3>
  )
}

/* ─── آیتم لینک با chevron سمت چپ و هاور نارنجی ─── */
function FooterLinkRow({ label, href }: { label: string; href: string }) {
  return (
    <li>
      <a
        href={href}
        className="group flex items-center justify-between py-1.5 text-[13px] text-gray-400 transition-colors duration-200 hover:text-[#f47b20] focus-visible:outline-none focus-visible:text-[#f47b20]"
      >
        <span>{label}</span>
        <ChevronLeft className="h-3.5 w-3.5 text-gray-600 transition-colors duration-200 group-hover:text-[#f47b20]" />
      </a>
    </li>
  )
}

/* ─── ردیف اطلاعات تماس دسکتاپ ─── */
function ContactRowsDesktop({
  items,
  phoneRaw,
  email,
}: {
  items: typeof CONTACT_INFO
  phoneRaw: string | null
  email: string | null
}) {
  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const isPhoneRow = idx === PHONE_ROW_INDEX
        const isEmailRow = idx === EMAIL_ROW_INDEX
        // G21 — ردیف تلفن/ایمیل لینک‌دار می‌شوند؛ آدرس/ساعات متن ساده
        const href =
          isPhoneRow && phoneRaw
            ? `tel:${phoneRaw}`
            : isEmailRow && email
              ? `mailto:${email}`
              : undefined
        const primary = toPersianDigits(item.primary)
        return (
          <div key={idx} className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-[#f47b20]">
              <item.icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              {href ? (
                <a
                  href={href}
                  dir={item.ltr ? "ltr" : "auto"}
                  className="block text-[13px] text-gray-300 transition-colors hover:text-[#f47b20] focus-visible:outline-none focus-visible:text-[#f47b20]"
                >
                  {primary}
                </a>
              ) : (
                <span
                  dir={item.ltr ? "ltr" : "auto"}
                  className={`block text-[13px] text-gray-300 ${
                    item.ltr ? "text-left" : ""
                  } ${item.preLine ? "whitespace-pre-line leading-relaxed" : ""}`}
                >
                  {primary}
                </span>
              )}
              {item.secondary && (
                <span className="mt-0.5 block text-[11px] text-gray-500">
                  {toPersianDigits(item.secondary)}
                </span>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ─── ردیف اطلاعات تماس موبایل ─── */
function ContactRowsMobile({ items }: { items: typeof CONTACT_INFO }) {
  return (
    <div className="space-y-3">
      {items.map((item, idx) => (
        <div key={idx} className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-[#f47b20]">
            <item.icon className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <span
              dir={item.ltr ? "ltr" : "auto"}
              className={`block text-[12px] text-gray-300 ${
                item.ltr ? "text-left" : ""
              } ${item.preLine ? "whitespace-pre-line leading-relaxed" : ""}`}
            >
              {toPersianDigits(item.primary)}
            </span>
            {item.secondary && (
              <span className="mt-0.5 block text-[10px] text-gray-500">
                {toPersianDigits(item.secondary)}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
