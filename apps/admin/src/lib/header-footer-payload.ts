/**
 * G27b — خواندن/ساختن payload تب «مدیریت هدر و فوتر».
 *
 * چرا استخراج شد: کارت‌های قدیمی «نمادهای اعتماد» و «روش پیشرفته» از UI حذف
 * شدند، ولی ۵ کلید کد قدیمی (footer_enamad_code / zarinpal / samandehi /
 * aqayepardakht / trust_badges_html) «سطح ۲» رندر استورفرانت هستند و باید
 * دست‌نخورده و بایت‌به‌بایت عبور کنند. این تابع خالص است تا تست واحد بتواند
 * دقیقاً همین را ثابت کند (بدون رندر React).
 *
 * قانون مالکیت (G22): هر تب فقط کلیدهای مالکیت خودش را در
 * POST /admin/site-settings می‌فرستد — بک‌اند فقط فیلدهای body[field]!==undefined
 * را می‌نویسد؛ ارسال کل فرم، فیلدهای تب‌های دیگر را پاک می‌کند.
 */

/**
 * ۱۵ کلید متنی این تب — ترتیب دقیقاً همان OWNED_KEYS پیش از G27b است
 * (عمداً بدون تغییر تا دیف رفتار صفر بماند).
 */
export const HEADER_FOOTER_OWNED_KEYS = [
  'footer_phone',
  'footer_email',
  'footer_address',
  'footer_hours',
  'footer_about_text',
  'footer_copyright_text',
  'footer_instagram',
  'footer_telegram',
  'footer_whatsapp',
  'footer_enamad_code',
  'footer_zarinpal_code',
  'footer_samandehi_code',
  'footer_aqayepardakht_code',
  'footer_trust_badges_html',
  'footer_linkedin',
] as const

export type HeaderFooterOwnedKey = (typeof HEADER_FOOTER_OWNED_KEYS)[number]

export type HeaderFooterFormData = Record<HeaderFooterOwnedKey, string>

/**
 * ۵ کلید «کد قدیمی» — کارت‌هایشان از UI حذف شد (G27b) ولی مالکیت و
 * عبور بایت‌به‌بایت باقی است؛ این ۵ کلید سطح ۲ رندر فوترند.
 */
export const HEADER_FOOTER_LEGACY_TRUST_KEYS = [
  'footer_enamad_code',
  'footer_zarinpal_code',
  'footer_samandehi_code',
  'footer_aqayepardakht_code',
  'footer_trust_badges_html',
] as const satisfies readonly HeaderFooterOwnedKey[]

/** مقادیر خالی همهٔ کلیدها (حالت اولیهٔ فرم). */
export function emptyHeaderFooterFormData(): HeaderFooterFormData {
  const out = {} as HeaderFooterFormData
  for (const key of HEADER_FOOTER_OWNED_KEYS) out[key] = ''
  return out
}

/**
 * خواندن فیلدهای متنی از ردیف site_settings.
 * فقط رشته‌ها عبور می‌کنند (null/undefined/غیررشته ⇒ '') — همانند منطق قبلی
 * `value || ''` تا هیچ کلیدی با مقدار نامعتبر بازنویسی نشود.
 */
export function readHeaderFooterFormData(raw: unknown): HeaderFooterFormData {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out = {} as HeaderFooterFormData
  for (const key of HEADER_FOOTER_OWNED_KEYS) {
    const value = src[key]
    out[key] = typeof value === 'string' ? value : ''
  }
  return out
}

export interface HeaderFooterPayloadInput {
  form: HeaderFooterFormData
  linkLists: Record<string, unknown>
  headerNav: Record<string, unknown>
  headerTrustBar: unknown[]
  trustBadges: unknown[]
}

/**
 * payload نهایی POST /admin/site-settings برای این تب.
 * کلیدهای JSON ساخت‌یافته همیشه (حتی با آرایهٔ خالی) ارسال می‌شوند تا ستون
 * jsonb هرگز null نماند؛ آرایهٔ خالی ⇒ استورفرانت به سطح پایین‌تر می‌رود.
 */
export function buildHeaderFooterPayload(
  input: HeaderFooterPayloadInput
): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  for (const key of HEADER_FOOTER_OWNED_KEYS) {
    payload[key] = input.form[key]
  }
  payload['footer_links_json'] = { version: 1, ...input.linkLists }
  payload['header_nav_json'] = { version: 1, ...input.headerNav }
  payload['header_trust_bar_json'] = { version: 1, items: input.headerTrustBar }
  payload['footer_trust_badges_json'] = { version: 1, items: input.trustBadges }
  return payload
}
