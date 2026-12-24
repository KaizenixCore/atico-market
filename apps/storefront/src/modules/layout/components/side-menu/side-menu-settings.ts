/**
 * G25 — زیرمجموعهٔ حداقلی و تایپ‌شدهٔ site-settings برای منوی موبایل (SideMenu).
 *
 * مشکل قبلی: nav/index.tsx کل آبجکت `siteSettings` را به SideMenu (کامپوننت
 * کلاینت) پاس می‌داد. نتیجه: کدهای HTML خام نمادهای اعتماد
 * (footer_enamad_code / footer_zarinpal_code / footer_samandehi_code /
 * footer_aqayepardakht_code / footer_trust_badges_html) — که کد رسمی
 * ساماندهی مثلاً `onclick="window.open(...)"` دارد — به‌صورت رشتهٔ خام داخل
 * payload سریالایز سرور→کلاینت می‌نشستند:
 *   • نشتی HTML سانیتایزنشده به گراف کلاینت (سطح حملهٔ XSS اگر روزی رندر شود)
 *   • حجیم‌شدن payload هر صفحه (چند کیلوبایت HTML تکراری)
 *
 * راه‌حل: یک allow-list صریح از فیلدهایی که SideMenu واقعاً مصرف می‌کند.
 * هیچ فیلد HTML خامی عبور نمی‌کند؛ فقط رشته‌های ساده + دو JSON ساختاری
 * (header_nav_json / header_trust_bar_json) که خودشان سانیتایز می‌شوند.
 *
 * این ماژول «آبجکت خالص» است (بدون "use server"/"use client" و بدون import
 * از ماژول‌های سرور) تا هم در Server Component (nav) و هم در Client Component
 * (side-menu) قابل import باشد بدون کشیدن وابستگی سروری به باندل کلاینت.
 */

/** JSON ساختاری هدر (top_links/main_links/banner یا items نوار اعتماد). */
export type SideMenuJson = Record<string, unknown> | null

export interface SideMenuSettings {
  site_title: string | null
  logo_desktop_url: string | null
  logo_mobile_url: string | null
  updated_at: string | null
  footer_phone: string | null
  footer_instagram: string | null
  footer_telegram: string | null
  footer_whatsapp: string | null
  footer_linkedin: string | null
  header_nav_json: SideMenuJson
  header_trust_bar_json: SideMenuJson
}

/**
 * ورودی ساختاری (نه import نوع SiteSettings از ماژول "use server") تا گراف
 * کلاینت هیچ وابستگی سروری نگیرد.
 */
export interface SideMenuSettingsSource {
  site_title?: unknown
  logo_desktop_url?: unknown
  logo_mobile_url?: unknown
  updated_at?: unknown
  footer_phone?: unknown
  footer_instagram?: unknown
  footer_telegram?: unknown
  footer_whatsapp?: unknown
  footer_linkedin?: unknown
  header_nav_json?: unknown
  header_trust_bar_json?: unknown
}

const asString = (v: unknown): string | null => (typeof v === "string" ? v : null)

const asJsonObject = (v: unknown): SideMenuJson =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null

/**
 * href امن برای لینک‌های منوی موبایل:
 *   "/path" (نسبی، نه "//") | https:// | tel: | mailto: | "#"
 * هر چیز دیگر (javascript:, data:, http:// ناامن، …) ⇒ null.
 */
export function safeMenuHref(v: unknown): string | null {
  const raw = asString(v)?.trim() || ""
  if (!raw) return null
  if (raw === "#") return "#"
  if (raw.startsWith("/")) return raw.startsWith("//") ? null : raw
  return /^(https:\/\/|tel:|mailto:)/i.test(raw) ? raw : null
}

/**
 * ساخت آبجکت حداقلی از تنظیمات کامل سایت.
 * - فقط فیلدهای allow-list؛ هیچ HTML خامی (کدهای نماد اعتماد) عبور نمی‌کند.
 * - لینک‌های تماس/شبکه‌های اجتماعی از فیلتر safeMenuHref می‌گذرند.
 * - src خالی/نامعتبر (خالی است ⇒ null تا fallback متنی/لوگوی پیش‌فرض بیاید).
 */
export function pickSideMenuSettings(
  src: SideMenuSettingsSource | null | undefined
): SideMenuSettings | null {
  if (!src) return null
  return {
    site_title: asString(src.site_title),
    logo_desktop_url: asString(src.logo_desktop_url),
    logo_mobile_url: asString(src.logo_mobile_url),
    updated_at: asString(src.updated_at),
    footer_phone: asString(src.footer_phone),
    footer_instagram: safeMenuHref(src.footer_instagram),
    footer_telegram: safeMenuHref(src.footer_telegram),
    footer_whatsapp: safeMenuHref(src.footer_whatsapp),
    footer_linkedin: safeMenuHref(src.footer_linkedin),
    header_nav_json: asJsonObject(src.header_nav_json),
    header_trust_bar_json: asJsonObject(src.header_trust_bar_json),
  }
}
