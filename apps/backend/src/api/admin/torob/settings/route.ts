import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MODULES_MODULE } from "../../../../modules/modules"
import { TOROB_MODULE_KEY, normalizeTorobConfig } from "../../../../lib/torob/config"
import { bumpTorobFeedVersion } from "../../../../lib/torob/cache"

/**
 * GET /admin/torob/settings — تنظیمات ماژول ترب
 * PUT /admin/torob/settings — ذخیرهٔ تنظیمات (price_unit ، api_hostname ، ...)
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE)
  const config = normalizeTorobConfig(await service.getModuleConfig(TOROB_MODULE_KEY))
  res.json({ config })
}

export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE)
  const body = (req.body || {}) as Record<string, unknown>

  const patch: Record<string, unknown> = {}

  if (body.price_unit !== undefined) {
    if (body.price_unit !== "rial" && body.price_unit !== "toman") {
      return res.status(400).json({ error: "price_unit must be rial or toman" })
    }
    patch.price_unit = body.price_unit
  }

  if (body.api_hostname !== undefined) {
    if (typeof body.api_hostname !== "string" || !body.api_hostname.trim()) {
      return res.status(400).json({ error: "api_hostname must be a non-empty string" })
    }
    patch.api_hostname = body.api_hostname.trim()
  }

  for (const key of ["storefront_url", "product_path_prefix", "seller_name", "seller_city"]) {
    if (body[key] === undefined) continue
    if (body[key] === null) {
      patch[key] = null
    } else if (typeof body[key] === "string") {
      patch[key] = body[key].trim()
    } else {
      return res.status(400).json({ error: `${key} must be a string or null` })
    }
  }

  try {
    await service.mergeModuleConfig(TOROB_MODULE_KEY, patch)
    // G64 — تنظیمات فید تغییر کرد؛ کش درون‌پروسه‌ای فید ترب باید ابطال شود
    // (seller_name/seller_city جزو کلید کش نیستند و بدون این bump تا ۶۰ ثانیهٔ
    // قدیمی سرو می‌شدند).
    bumpTorobFeedVersion()
    const config = normalizeTorobConfig(await service.getModuleConfig(TOROB_MODULE_KEY))
    res.json({ config })
  } catch (err: any) {
    res.status(500).json({ error: String(err?.message || "خطا در ذخیره تنظیمات") })
  }
}