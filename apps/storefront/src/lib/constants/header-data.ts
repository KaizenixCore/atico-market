/**
 * G24 — داده‌های ثابت/پیش‌فرض هدر داینامیک (fallback).
 *
 * مقادیر واقعی از ستون‌های header_nav_json و header_trust_bar_json جدول
 * site_setting خوانده می‌شوند (پنل مدیریت → «ناوبری هدر» و «نوار تراست هدر»).
 * اگر ستون null/نامعتبر باشد، همین مقادیر fallback رندر می‌شوند تا هدرِ
 * استورفرانت هرگز خالی/شکسته نشود.
 *
 * اسکیما (توافق‌شده در گام ۱):
 *   header_nav_json = {
 *     version: 1,
 *     top_links:  [{ label, href }],   // نوار بالا (شماره تلفن خودکار ضمیمه می‌شود)
 *     main_links: [{ label, href }],   // منوی اصلی
 *     banner:     { text, href }       // دکمه/بنر سمت راست منوی اصلی
 *   }
 *   header_trust_bar_json = {
 *     version: 1,
 *     items: [{ label, icon }]  // icon ∈ {"shield","lock","truck"}
 *   }
 */
import { MAIN_NAV_LINKS } from "@lib/constants/main-nav-links"

export interface HeaderNavEntry {
  label: string
  href: string
}

export interface HeaderBanner {
  text: string
  href: string
}

export interface HeaderNavFallback {
  top_links: HeaderNavEntry[]
  main_links: HeaderNavEntry[]
  banner: HeaderBanner
}

/** لینک‌های نوار بالای هدر — شماره تلفن (پایان نوار) عمداً اینجا نیست؛
 *  در کامپوننت از footer_phone به‌صورت خودکار ساخته می‌شود. */
export const FALLBACK_HEADER_NAV: HeaderNavFallback = {
  top_links: [
    { label: "قوانین و مقررات", href: "/rules" },
    { label: "سوالات متداول", href: "/faq" },
    { label: "پیگیری سفارش", href: "/account/orders" },
  ],
  main_links: MAIN_NAV_LINKS.map((l) => ({ label: l.label, href: l.href })),
  banner: { text: "تخفیف‌ها و پیشنهادهای ویژه", href: "/store" },
}

export type HeaderTrustIconKey = "shield" | "lock" | "truck"

export interface HeaderTrustItem {
  label: string
  icon: HeaderTrustIconKey
}

export const FALLBACK_HEADER_TRUST_BAR: HeaderTrustItem[] = [
  { label: "ضمانت اصالت کالا", icon: "shield" },
  { label: "پرداخت امن", icon: "lock" },
  { label: "ارسال سریع به سراسر کشور", icon: "truck" },
]

const TRUST_ICONS: ReadonlySet<string> = new Set(["shield", "lock", "truck"])

/** اعتبارسنجی یک آرایه لینک از header_nav_json؛ خروجی [] ⇒ خالی (fallback). */
export function sanitizeHeaderLinkList(input: unknown): HeaderNavEntry[] {
  if (!Array.isArray(input)) return []
  const out: HeaderNavEntry[] = []
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue
    const label = typeof (raw as HeaderNavEntry).label === "string" ? (raw as HeaderNavEntry).label.trim() : ""
    const href = typeof (raw as HeaderNavEntry).href === "string" ? (raw as HeaderNavEntry).href.trim() : ""
    if (!label || !href) continue
    out.push({ label, href })
  }
  return out
}

/** اعتبارسنجی آیتم‌های نوار اعتماد؛ icon خارج از {shield,lock,truck} ⇒ "shield". */
export function sanitizeHeaderTrustItems(input: unknown): HeaderTrustItem[] {
  if (!Array.isArray(input)) return []
  const out: HeaderTrustItem[] = []
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue
    const label = typeof (raw as HeaderTrustItem).label === "string" ? (raw as HeaderTrustItem).label.trim() : ""
    if (!label) continue
    const rawIcon = typeof (raw as HeaderTrustItem).icon === "string" ? (raw as HeaderTrustItem).icon : ""
    const icon: HeaderTrustIconKey = TRUST_ICONS.has(rawIcon) ? (rawIcon as HeaderTrustIconKey) : "shield"
    out.push({ label, icon })
  }
  // سقف ایمنی: حداکثر ۶ آیتم تا نوار بالا هرگز سرریز نکند.
  return out.slice(0, 6)
}

/** خواندن بنر از header_nav_json؛ null/نامعتبر ⇒ null (fallback). */
export function sanitizeHeaderBanner(input: unknown): HeaderBanner | null {
  if (!input || typeof input !== "object") return null
  const text = typeof (input as HeaderBanner).text === "string" ? (input as HeaderBanner).text.trim() : ""
  const href = typeof (input as HeaderBanner).href === "string" ? (input as HeaderBanner).href.trim() : ""
  if (!text || !href) return null
  return { text, href }
}