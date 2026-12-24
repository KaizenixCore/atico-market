import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SITE_SETTINGS_MODULE } from "../../../modules/site-settings"
import { normalizeOnWrite } from "../../../modules/modules/media-utils"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const siteSettingsService = req.scope.resolve(SITE_SETTINGS_MODULE)
  const settings = await siteSettingsService.getSettings()
  res.json({ site_settings: settings })
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const siteSettingsService = req.scope.resolve(SITE_SETTINGS_MODULE)
  const body = req.body || {}
  
  const allowedFields = [
    "site_title",
    "site_tagline",
    "logo_desktop_url",
    "logo_mobile_url",
    "favicon_url",
    // Footer fields
    "footer_banner_image",
    "footer_about_text",
    "footer_copyright_text",
    "footer_phone",
    "footer_email",
    "footer_address",
    "footer_hours", // G20
    "footer_instagram",
    "footer_telegram",
    "footer_whatsapp",
    "footer_linkedin", // G23
    "footer_enamad_code",
    "footer_zarinpal_code",
    "footer_samandehi_code",
    "footer_aqayepardakht_code",
    "footer_trust_badges_html",
    "footer_links_json",
    // G25
    "footer_trust_badges_json",
    // G24
    "header_nav_json",
    "header_trust_bar_json",
  ]

  const data: Record<string, any> = {}
  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      data[field] = body[field]
    }
  }

  // ز — normalize-on-write: فیلدهای رسانه‌ای تنظیمات سایت هرگز localhost/نسبی
  // در DB ذخیره نشوند. (footer_links_json و footer_trust_badges_html عمداً
  // دست نمی‌خورند — محتوای آزاد HTML/JSON هستند.)
  normalizeOnWrite(data, {
    mediaKeys: [
      "logo_desktop_url",
      "logo_mobile_url",
      "favicon_url",
      "footer_banner_image",
    ],
  })

  const updated = await siteSettingsService.updateSettings(data)
  res.json({ site_settings: updated })
}