import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { MODULES_MODULE } from "../../../../modules/modules"
import { TOROB_MODULE_KEY, normalizeTorobConfig } from "../../../../lib/torob/config"
import { buildTorobFeed } from "../../../../lib/torob/feed"

/**
 * GET /admin/torob/preview?limit=5 — پیش‌نمایش فید ترب (همان خروجی API + هشدارها).
 * احراز هویت ادمین توسط مدوسا انجام می‌شود.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE)
  const config = normalizeTorobConfig(await service.getModuleConfig(TOROB_MODULE_KEY))

  const raw = Number(req.query.limit)
  const limit = Number.isInteger(raw) && raw >= 1 ? Math.min(raw, 50) : 5

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

  try {
    const feed = await buildTorobFeed(query, {
      config,
      mode: "page",
      sort: "date_added_desc",
      page: 1,
      pageSize: limit,
    })
    res.json({
      api_version: "torob_api_v3",
      current_page: 1,
      total: feed.total,
      max_pages: feed.max_pages,
      next_cursor: null,
      products: feed.pages,
      warnings: feed.warnings,
    })
  } catch (err: any) {
    res.status(500).json({ error: String(err?.message || "خطا در ساخت پیش‌نمایش") })
  }
}