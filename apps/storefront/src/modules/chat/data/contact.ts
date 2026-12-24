/**
 * ATICO-CHAT-P1 — دکمه‌های ارتباطی واقعی ویجت چت (فقط dev).
 *
 * منبع مجاز: همان فیلدهای site-settings عمومی که فوتر فروشگاه استفاده
 * می‌کند (footer_phone / footer_instagram / footer_telegram /
 * footer_whatsapp / footer_linkedin). هیچ شماره یا لینکی حدس زده نمی‌شود:
 *  - تلفن فقط اگر footer_phone پر باشد رندر می‌شود (tel:).
 *  - شبکه‌های اجتماعی فقط با URL مطلق معتبر (http/https) رندر می‌شوند.
 *  - مقدار خالی یا "#" هرگز به یک لینک تبدیل نمی‌شود (آن بخش حذف می‌شود).
 */

import { toPersianDigits } from "@lib/util/fa-num"
import type { SiteSettings } from "@lib/data/site-settings"

export type ChatContactIcon =
  | "phone"
  | "instagram"
  | "telegram"
  | "whatsapp"
  | "linkedin"

export interface ChatContact {
  id: string
  icon: ChatContactIcon
  /** نام دسترس‌پذیر دکمه (aria-label) و برچست visible */
  label: string
  /** tel: برای تماس، http(s):// برای شبکه‌های اجتماعی */
  href: string
  /** لینک‌های خارجی در تب جدید باز می‌شوند */
  external: boolean
  /** متن نمایشی اختیاری (عدد تلفن فارسی) */
  display?: string
}

const isAbsoluteUrl = (v: string): boolean => /^https?:\/\//i.test(v)

/**
 * ساخت دکمه‌های ارتباطی از site-settings. در نبود مقدار معتبر، آرایهٔ
 * خالی برمی‌گردد و ویجت آن بخش را کلاً رندر نمی‌کند.
 */
export function buildChatContacts(settings: SiteSettings | null): ChatContact[] {
  const contacts: ChatContact[] = []

  const phone = settings?.footer_phone?.trim() ?? ""
  if (phone.length > 0) {
    contacts.push({
      id: "phone",
      icon: "phone",
      label: "تماس تلفنی",
      href: `tel:${phone}`,
      external: false,
      display: toPersianDigits(phone),
    })
  }

  const socials: Array<{
    id: ChatContactIcon
    label: string
    raw: string | null | undefined
  }> = [
    { id: "instagram", label: "اینستاگرام", raw: settings?.footer_instagram },
    { id: "telegram", label: "تلگرام", raw: settings?.footer_telegram },
    { id: "whatsapp", label: "واتساپ", raw: settings?.footer_whatsapp },
    { id: "linkedin", label: "لینکدین", raw: settings?.footer_linkedin },
  ]

  for (const item of socials) {
    const href = item.raw?.trim() ?? ""
    if (href.length === 0 || href === "#" || !isAbsoluteUrl(href)) continue
    contacts.push({
      id: item.id,
      icon: item.id,
      label: item.label,
      href,
      external: true,
    })
  }

  return contacts
}
