import { model } from "@medusajs/framework/utils"

export default model.define("site_setting", {
  id: model.id({ prefix: "stng" }).primaryKey(),
  site_title: model.text().default("آتیکو مارکت"),
  site_tagline: model.text().default("آتیکو مارکت | خریدی آسان و مطمئن"),
  logo_desktop_url: model.text().nullable(),
  logo_mobile_url: model.text().nullable(),
  favicon_url: model.text().nullable(),
  // Footer fields
  footer_banner_image: model.text().nullable(),
  footer_about_text: model.text().nullable(),
  footer_copyright_text: model.text().nullable(),
  footer_phone: model.text().nullable(),
  footer_email: model.text().nullable(),
  footer_address: model.text().nullable(),
  // G20 — ساعات پاسخگویی فوتر (متن آزاد؛ خالی = ردیف رندر نمی‌شود)
  footer_hours: model.text().nullable(),
  footer_instagram: model.text().nullable(),
  footer_telegram: model.text().nullable(),
  footer_whatsapp: model.text().nullable(),
  // G23 — لینکدین (خالی = آیکون در فوتر/منوی موبایل رندر نمی‌شود)
  footer_linkedin: model.text().nullable(),
  footer_enamad_code: model.text().nullable(),
  footer_zarinpal_code: model.text().nullable(),
  footer_samandehi_code: model.text().nullable(),
  footer_aqayepardakht_code: model.text().nullable(),
  footer_trust_badges_html: model.text().nullable(),
  footer_links_json: model.json().nullable(),
  // G25 — ردیف نمادهای اعتماد و روش‌های پرداخت فوتر (کاملاً قابل‌مدیریت).
  // اسکیما: { version, items[] }؛ آرایهٔ خالی ⇒ ۵ فیلد کد قدیمی (سطح ۲) استفاده شود،
  // و اگر آن‌ها هم خالی بودند ⇒ fallback هاردکد footer-data (سطح ۳).
  footer_trust_badges_json: model.json().nullable(),
  // G24 — هدر داینامیک: ناوبری (top_links/main_links/banner) و نوار اعتماد هدر
  header_nav_json: model.json().nullable(),
  header_trust_bar_json: model.json().nullable(),
})