"use server"

import { sdk } from "@lib/config"
import { getCacheOptions } from "./cookies"

export type SiteSettings = {
  id: string
  site_title: string
  site_tagline: string
  logo_desktop_url: string | null
  logo_mobile_url: string | null
  favicon_url: string | null
  updated_at?: string
  // Footer fields
  footer_about_text: string | null
  footer_copyright_text: string | null
  footer_phone: string | null
  footer_email: string | null
  footer_address: string | null
  footer_hours: string | null // G20 — ساعات پاسخگویی (خالی = ردیف رندر نمی‌شود)
  footer_instagram: string | null
  footer_telegram: string | null
  footer_whatsapp: string | null
  footer_linkedin: string | null // G23 — خالی ⇒ آیکون لینکدین در فوتر/منوی موبایل رندر نمیشود
  footer_enamad_code: string | null
  footer_zarinpal_code: string | null
  footer_samandehi_code: string | null
  footer_aqayepardakht_code: string | null
  footer_trust_badges_html: string | null
  footer_links_json: Record<string, unknown> | null
  // G25 — ردیف نمادهای اعتماد قابل‌مدیریت
  // { version, items: [{ id, type: "image"|"html", title, image_url, alt,
  //   invert, click: "none"|"url"|"page"|"modal", href, page_handle,
  //   modal_image_url, modal_caption, html }] }
  footer_trust_badges_json: Record<string, unknown> | null
  // G24 — هدر داینامیک (نوار بالا/منوی اصلی/بنر) و نوار اعتماد هدر
  header_nav_json: Record<string, unknown> | null
  header_trust_bar_json: Record<string, unknown> | null
}

export async function getSiteSettings(): Promise<SiteSettings | null> {
  try {
    const next = {
      ...(await getCacheOptions("site-settings")),
    }

    const data = await sdk.client.fetch<{ site_settings: SiteSettings }>(
      "/store/site-settings",
      {
        next,
      }
    )

    return data?.site_settings || null
  } catch {
    return null
  }
}