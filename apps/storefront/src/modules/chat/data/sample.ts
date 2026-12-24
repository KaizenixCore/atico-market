/**
 * ATICO-CHAT-P1 — دادهٔ نمونه برای پیش‌نمایش ویجت چت (فقط dev).
 *
 * ⚠️ آزمایشی: این داده‌ها به API وصل نیستند و چیزی ارسال یا ذخیره نمی‌شود.
 * مکالمه با messages = [] شروع می‌شود (خوشامد + مسیرهای شروع)؛ پاسخ‌ها
 * صرفاً محلی و نمونه‌اند و هیچ وضعیت واقعی (سفارش، اتصال کارشناس، AI) را
 * منعکس نمی‌کنند.
 */

import { toPersianDigits } from "@lib/util/fa-num"

export type SampleRole = "customer" | "operator" | "system"

export interface SampleStarter {
  id: string
  title: string
  description: string
  icon: "sparkles" | "package" | "headset"
}

export interface SampleMessageAction {
  /** مسیر شروعی که دکمهٔ محلیِ پیام آن را اجرا می‌کند. */
  starterId: string
  label: string
}

export interface SampleMessage {
  id: string
  role: SampleRole
  content: string
  createdAt: string
  action?: SampleMessageAction
}

export const SAMPLE_WELCOME_TITLE = "سلام، به آتیکو خوش آمدید."

export const SAMPLE_WELCOME_SUBTITLE = "برای چه کاری کمکتان کنیم؟"

export const SAMPLE_STARTER_PROMPTS: SampleStarter[] = [
  {
    id: "consult",
    title: "مشاوره زیبایی",
    description: "راهنمای انتخاب محصول و روتین مراقبت",
    icon: "sparkles",
  },
  {
    id: "order",
    title: "پیگیری سفارش",
    description: "بررسی وضعیت سفارش و مرسوله",
    icon: "package",
  },
  {
    id: "expert",
    title: "گفت‌وگو با کارشناس",
    description: "برای راهنمایی بیشتر، با تیم آتیکو در ارتباط باشید",
    icon: "headset",
  },
]

export const SAMPLE_CUSTOMER_ECHO = (text: string): SampleMessage => ({
  id: `m${Date.now()}_c`,
  role: "customer",
  content: text,
  createdAt: new Date().toISOString(),
})

/**
 * پاسخ محلیِ هر مسیر شروع. محتوای هر سه مسیر صراحتاً محدودیت این نسخه را
 * بیان می‌کند و هیچ قابلیت واقعی را ادعا نمی‌کند.
 */
export const SAMPLE_ROUTE_REPLY = (
  starterId: string
): SampleMessage | null => {
  const base = {
    role: "operator" as const,
    createdAt: new Date().toISOString(),
  }

  switch (starterId) {
    case "consult":
      return {
        ...base,
        id: `m${Date.now()}_r_consult`,
        content:
          "در این پیش‌نمایش، راهنمایی فقط دربارهٔ انتخاب محصول و ترتیب استفاده از روتین مراقبت است و جایگزین تشخیص یا درمان پزشکی نیست. برای شروع، هدف اصلی‌تان از روتین مراقبت چیست؟",
      }
    case "order":
      return {
        ...base,
        id: `m${Date.now()}_r_order`,
        content:
          "پیگیری واقعی سفارش در این نسخه فعال نیست. در نسخهٔ نهایی، وضعیت سفارش و مرسولهٔ شما اینجا نمایش داده می‌شود.",
      }
    case "expert":
      return {
        ...base,
        id: `m${Date.now()}_r_expert`,
        content:
          "اتصال به کارشناس در این نسخه فعال نیست. در نسخهٔ نهایی، تیم آتیکو به گفت‌وگوی شما پاسخ می‌دهد.",
      }
    default:
      return null
  }
}

/**
 * پیشنهاد کوتاه و غیرتکراری پس از پاسخ مسیر «مشاوره»، همراه با دکمهٔ محلی
 * همان مسیر («گفت‌وگو با کارشناس»).
 */
export const SAMPLE_CONSULT_FOLLOWUP = (): SampleMessage => ({
  id: `m${Date.now()}_r_followup`,
  role: "operator",
  content: "اگر راهنمایی بیشتری نیاز دارید، گفت‌وگو با کارشناس را انتخاب کنید.",
  createdAt: new Date().toISOString(),
  action: { starterId: "expert", label: "گفت‌وگو با کارشناس" },
})

/**
 * تبدیل timestamp به ساعت فارسی (نمایشی).
 * از ابزار مشترک پروژه برای اعداد فارسی استفاده می‌کند.
 */
export function formatSampleTime(iso: string): string {
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ""
    const hh = d.getHours().toString().padStart(2, "0")
    const mm = d.getMinutes().toString().padStart(2, "0")
    return `${toPersianDigits(hh)}:${toPersianDigits(mm)}`
  } catch {
    return ""
  }
}
