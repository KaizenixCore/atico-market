"use client"

import { formatToman } from "@lib/util/format-toman"

/** متن دسترس‌پذیرِ بازهٔ قیمت (برای aria-label و دکمه‌های حذف چیپ) — بدون رشتهٔ دستی. */
export function priceRangeAria(min: number | null, max: number | null): string {
  if (min != null && max != null) return `از ${formatToman(min)} تا ${formatToman(max)} تومان`
  if (min != null) return `از ${formatToman(min)} تومان`
  if (max != null) return `تا ${formatToman(max)} تومان`
  return ""
}

/** بازهٔ قیمت با جهت قطعی RTL (اولین فرزند = سمت راست = min) — با flexbox نه bidi.
 *  هر عدد داخل <bdi dir="ltr"> ایزوله است تا رقم‌ها/«٬» به‌هم نریزند و ترتیب DOM معنایی
 *  (min→max) برای screen reader و copy/paste حفظ شود. «تومان» همیشه آخرین آیتم (چپ). */
export function PriceRange({
  min = null,
  max = null,
  showUnit = true,
}: {
  min?: number | null
  max?: number | null
  showUnit?: boolean
}) {
  const sMin = min != null ? formatToman(min) : null
  const sMax = max != null ? formatToman(max) : null
  return (
    <span
      dir="rtl"
      className="inline-flex items-center gap-1 whitespace-nowrap"
      aria-label={priceRangeAria(min ?? null, max ?? null)}
    >
      {sMin != null && (
        <>
          <bdi dir="ltr">{sMin}</bdi>
          {sMax != null && <span aria-hidden="true">–</span>}
        </>
      )}
      {sMax != null && <bdi dir="ltr">{sMax}</bdi>}
      {showUnit && <span>تومان</span>}
    </span>
  )
}