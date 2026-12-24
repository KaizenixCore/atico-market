/**
 * تبدیل اعداد انگلیسی به فارسی
 */
const persianDigits: Record<string, string> = {
  "0": "۰",
  "1": "۱",
  "2": "۲",
  "3": "۳",
  "4": "۴",
  "5": "۵",
  "6": "۶",
  "7": "۷",
  "8": "۸",
  "9": "۹",
}

export const toPersianDigits = (num: number | string): string => {
  return String(num).replace(/[0-9]/g, (d) => persianDigits[d] || d)
}

/**
 * فرمت عدد با جداکننده هزارگان (٬ فارسی) و اعداد فارسی
 * مثال: ۱۲۳۴۵۶۷ → ۱٬۲۳۴٬۵۶۷
 */
export const formatPersianNumber = (num: number | string): string => {
  const numStr = String(num)
  // جدا کردن بخش اعشاری
  const parts = numStr.split(".")
  // افزودن جداکننده هزارگان به بخش صحیح
  const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, "٬")
  // تبدیل اعداد به فارسی
  const persianInt = toPersianDigits(intPart)
  if (parts.length > 1) {
    return `${persianInt}.${toPersianDigits(parts[1])}`
  }
  return persianInt
}

/**
 * فرمت مبلغ به صورت فارسی با واحد تومان
 * مثال: ۲۰۰۰۰۰ → ۲۰٬۰۰۰ تومان
 */
export const formatPrice = (
  amount: number,
  currencyCode: string,
  options?: { noUnit?: boolean }
): string => {
  const code = currencyCode?.toLowerCase()
  let displayAmount = amount

  // تبدیل ریال به تومان
  if (code === "irr") {
    displayAmount = Math.round(amount / 10)
  }

  const formatted = formatPersianNumber(displayAmount)

  if (options?.noUnit) {
    return formatted
  }

  if (code === "irr" || code === "irt") {
    return `${formatted} تومان`
  }

  return `${formatted} ${currencyCode?.toUpperCase() || ""}`
}

/**
 * تبدیل تاریخ میلادی ISO به فرمت فارسی شمسی با استفاده از Intl API استاندارد
 * مثال: "2026-06-28T23:43:47.000Z" → "۱۴۰۵/۰۴/۰۷"
 */
export const formatJalaliDate = (isoString: string): string => {
  try {
    const d = new Date(isoString)
    if (Number.isNaN(d.getTime())) return "—"
    
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d)
  } catch {
    return "—"
  }
}

/**
 * فرمت تاریخ و ساعت به فارسی شمسی با استفاده از Intl API استاندارد
 * مثال: "2026-06-28T23:43:47.000Z" → "۱۴۰۵/۰۴/۰۷ ساعت ۲۳:۴۳"
 */
export const formatJalaliDateTime = (isoString: string): string => {
  try {
    const d = new Date(isoString)
    if (Number.isNaN(d.getTime())) return "—"

    const dateStr = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d)

    const timeStr = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d)

    return `${dateStr} ساعت ${timeStr}`
  } catch {
    return "—"
  }
}

/**
 * فرمت تاریخ شمسی کوتاه (فقط تاریخ) با Intl API استاندارد
 * مثال: "2026-06-28T23:43:47.000Z" → "۱۴۰۵/۰۴/۰۷"
 */
export const formatJalaliDateCompact = (isoString: string): string => {
  return formatJalaliDate(isoString)
}

/**
 * فرمت تاریخ شمسی به صورت شمارش معکوس برای حراجی
 * مثال: "2026-08-08T20:29:59.999Z" → "تا ۱۷ مرداد ۱۴۰۵"
 * همیشه timeZone: 'Asia/Tehran' را پین می‌کند تا از hydration mismatch جلوگیری شود
 */
export const formatJalaliSaleCountdown = (isoString: string): string => {
  try {
    const d = new Date(isoString)
    if (Number.isNaN(d.getTime())) return ""

    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(d)
  } catch {
    return ""
  }
}
