import { getSiteSettings } from "@lib/data/site-settings"
import { resolveMediaUrl } from "@lib/public-urls"
import {
  BOTTOM_LEGAL_LINKS,
  COPYRIGHT_TEXT,
  sanitizeFooterLinkList,
  type FooterLinkEntry,
  type FooterLinksJson,
  type FooterData,
} from "./footer-data"
import {
  buildFooterTrustBadges,
  pickTrustModalItems,
  type FooterTrustBadgesJson,
} from "./footer-trust-data"
import FooterView from "./footer-view"
import FooterTrustBadges from "./FooterTrustBadges"
import FooterBottomBar from "./FooterBottomBar"
import TrustBadgeModal from "./TrustBadgeModal"

/**
 * نقطه ورود فوتر (Server Component).
 * داده‌های داینامیک را از getSiteSettings() می‌گیرد و در نبود مقدار،
 * از fallbackهای ثابت در footer-data.ts استفاده می‌کند.
 *
 * G25 — اینجا مالک تگ <footer> و آرایش بخش‌هاست:
 *   [FooterView (مزایا/لوگو/لینک — کلاینت)]
 *   [FooterTrustBadges (نمادهای اعتماد — سرور؛ HTML خام در SSR)]
 *   [FooterBottomBar (نوار پایانی — کلاینت)]
 *   [TrustBadgeModal (لایت‌باکس — کلاینت، فقط click=modal)]
 */
export default async function Footer() {
  const settings = await getSiteSettings()

  // ─── تلفن خام (برای tel: و نمایش فارسی) ───
  const phoneRaw = settings?.footer_phone?.trim() || "09134967390"

  // ─── شبکه‌های اجتماعی: نگاشت label → href واقعی از CMS ───
  // G23 — لینکدین فقط وقتی مقدار دارد به نگاشت اضافه می‌شود؛ در نبود مقدار،
  // FooterBrand آیکون‌های بدون لینک واقعی را رندر نمی‌کند (بدون href="#").
  const socialOverrides: Record<string, string> = {
    اینستاگرام: settings?.footer_instagram?.trim() || "#",
    تلگرام: settings?.footer_telegram?.trim() || "#",
    واتساپ: settings?.footer_whatsapp?.trim() || "#",
  }
  const linkedinHref = settings?.footer_linkedin?.trim() || null
  if (linkedinHref) socialOverrides["لینکدین"] = linkedinHref

  // ─── G23 — لیست‌های فوتر از footer_links_json (fallback: هاردکد footer-data) ───
  const linksJson = (settings?.footer_links_json as FooterLinksJson | null) ?? null
  const quickLinks: FooterLinkEntry[] | null = sanitizeFooterLinkList(linksJson?.quick_links)
  const customerServiceLinks: FooterLinkEntry[] | null = sanitizeFooterLinkList(
    linksJson?.customer_service_links
  )
  const legalLinksFromDb: FooterLinkEntry[] | null = sanitizeFooterLinkList(
    linksJson?.footer_legal_links
  )
  // فقط گروه‌هایی که لیست معتبر دارند override می‌شوند؛ بقیه روی fallback می‌مانند.
  const linkOverrides: Record<string, FooterLinkEntry[]> = {}
  if (quickLinks) linkOverrides["quick-access"] = quickLinks
  if (customerServiceLinks) linkOverrides["customer-service"] = customerServiceLinks
  const legalLinks: FooterLinkEntry[] = legalLinksFromDb ?? BOTTOM_LEGAL_LINKS

  // ─── لوگو ───
  // G62-DEV-MEDIA — logo از site-settings نسبی (/static/...) است؛ بدون اتصال
  // به origin بک‌اند، مرورگر آن را از storefront درخواست می‌کند → 404.
  const logoUrl = resolveMediaUrl(settings?.logo_desktop_url) || null
  const logoVersion = settings?.updated_at || ""

  // ─── متن کپی‌رایت ───
  const copyrightText =
    settings?.footer_copyright_text?.trim() ||
    `© ${new Date().getFullYear()} — ${COPYRIGHT_TEXT}`

  // ─── ایمیل / آدرس / ساعات پاسخگویی / متن درباره‌ما (G21) ───
  // همه از همان فیلدهای site_setting؛ fallbackهای هاردکد فقط زمانی استفاده
  // می‌شوند که مقدار DB خالی باشد (نه به‌عنوان مقدار اصلی).
  const email = settings?.footer_email?.trim() || "info@aticomarket.com"
  const address = settings?.footer_address?.trim() || null
  const hours = settings?.footer_hours?.trim() || null
  const aboutText = settings?.footer_about_text?.trim() || null

  // ─── G25 — نمادهای اعتماد: سه سطح (managed JSON ← کد قدیمی ← fallback) ───
  const trustBadgesJson = (settings?.footer_trust_badges_json as FooterTrustBadgesJson | null) ?? null
  const trustSettings = {
    footer_trust_badges_json: trustBadgesJson,
    footer_enamad_code: settings?.footer_enamad_code,
    footer_zarinpal_code: settings?.footer_zarinpal_code,
    footer_samandehi_code: settings?.footer_samandehi_code,
    footer_aqayepardakht_code: settings?.footer_aqayepardakht_code,
    footer_trust_badges_html: settings?.footer_trust_badges_html,
  }
  const trustBadges = buildFooterTrustBadges(trustSettings)
  const trustModalItems = pickTrustModalItems(trustBadges)

  const data: FooterData = {
    phoneRaw,
    email,
    address,
    hours,
    aboutText,
    socialOverrides,
    linkOverrides,
    logoUrl,
    logoVersion,
  }

  return (
    <footer
      lang="fa"
      dir="rtl"
      className="relative z-10 mt-6 bg-[#0d1326] text-white md:mt-8 lg:mt-10"
    >
      {/* محتوای اصلی (مزایا/لوگو/لینک‌ها) — کلاینت */}
      <FooterView {...data} />

      {/* بخش ۵: نمادهای اعتماد — SERVER (HTML خام در SSR) */}
      <FooterTrustBadges items={trustBadges} />

      {/* بخش ۶: نوار پایانی — کلاینت */}
      <FooterBottomBar copyrightText={copyrightText} legalLinks={legalLinks} />

      {/* لایت‌باکس نمادهای click=modal — کلاینت */}
      <TrustBadgeModal items={trustModalItems} />
    </footer>
  )
}
