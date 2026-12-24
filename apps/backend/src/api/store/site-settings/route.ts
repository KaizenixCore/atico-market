import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SITE_SETTINGS_MODULE } from "../../../modules/site-settings"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const siteSettingsService = req.scope.resolve(SITE_SETTINGS_MODULE)
  const settings = await siteSettingsService.getSettings()
  res.json({ site_settings: settings })
}