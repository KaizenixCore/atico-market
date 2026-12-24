/** قالب‌بندی قیمت به تومان: ارقام فارسی + جداکنندهٔ هزارگان «٬» (تعیین‌شده، مستقل از locale). */
export function formatToman(v: number): string {
  return v
    .toLocaleString("en-US")
    .replace(/,/g, "٬")
    .replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)])
}

/** تبدیل متن واردشده (فارسی/لاتین، با یا بدون جداکننده) به عدد. اگر نامعتبر باشد NaN می‌دهد. */
export function parseToman(s: string): number {
  const ascii = s.replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d).toString())
  const n = Number(ascii.replace(/[٬,\s]/g, ""))
  return Number.isFinite(n) ? n : NaN
}