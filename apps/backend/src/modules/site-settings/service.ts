import { MedusaService } from "@medusajs/framework/utils"
import SiteSetting from "./models/site-setting"

class SiteSettingsService extends MedusaService({
  SiteSetting,
}) {
  async getSettings() {
    const settings = await this.listSiteSettings({}, { take: 1 })
    return settings?.[0] || null
  }

  async updateSettings(data: Record<string, any>) {
    const existing = await this.getSettings()
    if (existing) {
      // Use the correct update pattern: pass the full record with new data
      const updated = await this.updateSiteSettings({
        selector: { id: existing.id },
        data,
      })
      return updated?.[0] || null
    }
    return this.createSiteSettings(data)
  }
}

export default SiteSettingsService