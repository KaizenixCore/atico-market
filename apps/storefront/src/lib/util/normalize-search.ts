/**
 * G50 — نرمال‌سازی رشتهٔ جستجو (pure، بدون وابستگی، SSR-safe).
 *
 * هم سمت سرور (Route Handler) و هم کلاینت (گام ۲) از یک تابع استفاده می‌کنند تا
 * نتیجهٔ کش/لاتین همیشه یک‌شکل باشد. معادل بکاند (به‌دلیل جدا بودن پکیج‌ها آینهٔ
 * دستی است): normalizeSearchText در
 * apps/backend/src/api/store/filtered-products/route.ts
 *
 * تبدیل‌ها:
 *  - همزه‌های اول/وسط (آ أ إ) و الف وصلی (ٱ) → الف ساده «ا»
 *  - «ة» → «ه»  ؛  «ي/ى» عربی → «ی» فارسی  ؛  «ك» عربی → «ک» فارسی
 *  - حذف اعراب/حرکات (تنوین، تشدید، سکون، ...)
 *  - حذف ZWNJ/ZWJ و نشانه‌های دوجهته → فاصله
 *  - اعداد فارسی (۰-۹) و عربی (٠-٩) → لاتین
 *  - جمع‌کردن فاصله‌های اضافی + trim + lowercase (برای بخش لاتین)
 */
export function normalizeSearch(raw: string): string {
  if (!raw) return ""

  return raw
    .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
    .replace(/\u0629/g, "\u0647")
    .replace(/[\u064a\u0649]/g, "\u06cc")
    .replace(/\u0643/g, "\u06a9")
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u08d3-\u08e1]/g, "")
    .replace(/[\u200c\u200d\u200e\u200f]/g, " ")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}