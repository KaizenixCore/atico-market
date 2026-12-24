/**
 * G62-SHIP-1 — منطق خالص «واجد شرایط بودن» یک روش ارسال بر اساس metadata آن.
 *
 * کلیدهای واقعی (روی shipping_option.metadata):
 *   - is_active            : boolean | "true"/"false"   (پیش‌فرض: فعال)
 *   - applicable_provinces : string[]                   (خالی/ناموجود = همه استان‌ها)
 *   - min_cart_amount      : number (ریال)              (0/ناموجود = بدون حداقل)
 *
 * رفتار امن برای دادهٔ خراب/ناقص:
 *   - metadata ناموجود/undefined یا ناobject → روش فعالِ امن (همه استان‌ها، بدون حداقل).
 *   - is_active غیر از false و "false" (شامل true، "true"، missing) → فعال.
 *   - اگر province سبد نامشخص بود → فیلتر استان اعمال نمی‌شود.
 *   - اگر cartTotal معتبر (عدد) نبود → مقایسهٔ حداقل مبلغ انجام نمی‌شود (بلاک نمی‌کنیم).
 */

export interface ShippingOptionLike {
  metadata?: Record<string, unknown> | null
}

export interface ShippingEligibilityContext {
  /** استان آدرس سبد (اختیاری — پیش از ثبت آدرس نامشخص است). */
  province?: string | null
  /** جمع سبد به ریال (اختیاری — اگر هنوز محاسبه نشده null/undefined است). */
  cartTotal?: number | null
}

export interface ShippingEligibilityResult {
  ok: boolean
  reason: string
}

export const SHIPPING_NOT_ACTIVE_REASON =
  "این روش ارسال غیرفعال است"
export const SHIPPING_PROVINCE_REASON =
  "این روش ارسال برای استان انتخابی شما در دسترس نیست"
export const SHIPPING_MIN_AMOUNT_REASON =
  "حداقل مبلغ سبد خرید برای این روش ارسال برآورده نشده است"

const parseMinAmount = (value: unknown): number => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value
  }
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value)
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

export const isShippingOptionEligible = (
  option: ShippingOptionLike | undefined | null,
  ctx: ShippingEligibilityContext = {}
): ShippingEligibilityResult => {
  const metaRaw = option && (option as ShippingOptionLike).metadata
  const meta =
    metaRaw && typeof metaRaw === "object" && !Array.isArray(metaRaw)
      ? metaRaw
      : ({} as Record<string, unknown>)

  // ── ۱) وضعیت ─────────────────────────────────────────────────────────────
  const isActive = meta.is_active
  if (isActive === false || isActive === "false") {
    return { ok: false, reason: SHIPPING_NOT_ACTIVE_REASON }
  }

  // ── ۲) استان‌های مجاز ─────────────────────────────────────────────────────
  const provinces = meta.applicable_provinces
  if (Array.isArray(provinces) && provinces.length > 0) {
    const p = ctx.province
    const province =
      typeof p === "string" ? p.trim() : ""
    // province نامشخص → فیلتر استان اعمال نمی‌شود (سبد هنوز آدرس ندارد).
    if (province !== "" && !provinces.includes(province)) {
      return { ok: false, reason: SHIPPING_PROVINCE_REASON }
    }
  }

  // ── ۳) حداقل مبلغ (ریال) ──────────────────────────────────────────────────
  const minAmount = parseMinAmount(meta.min_cart_amount)
  if (minAmount > 0) {
    const total = ctx.cartTotal
    // cartTotal نامعتبر (null/undefined) → مبلغ هنوز محاسبه نشده؛ بلاک نمی‌کنیم.
    if (typeof total === "number" && Number.isFinite(total) && minAmount > total) {
      return { ok: false, reason: SHIPPING_MIN_AMOUNT_REASON }
    }
  }

  return { ok: true, reason: "ok" }
}