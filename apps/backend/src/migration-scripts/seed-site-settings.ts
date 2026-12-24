import { MedusaContainer } from "@medusajs/framework/types"
import { SITE_SETTINGS_MODULE } from "../modules/site-settings"

export default async function seedSiteSettings({ container }: { container: MedusaContainer }) {
  const siteSettingsService = container.resolve(SITE_SETTINGS_MODULE)
  
  const existing = await siteSettingsService.getSettings()
  if (existing) {
    return
  }

  await siteSettingsService.createSiteSettings({
    site_title: "آتیکو مارکت",
    site_tagline: "آتیکو مارکت | خریدی آسان و مطمئن",
    logo_desktop_url: "/images/logo/logo-desktop-default.webp",
    logo_mobile_url: "/images/logo/logo-mobile-default.webp",
    favicon_url: "/images/logo/favicon-32.png",
  })
}