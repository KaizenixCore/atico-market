import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { Pool } from "pg"
import { computeBestSellers } from "../../../lib/best-sellers-ranking"

/**
 * GET /store/best-sellers?category=all|pcat_xxx&window_days=30&limit=5
 *
 * Returns the auto-ranked best-seller product ids for a storefront tab.
 * Public (publishable key), no admin auth. Rankings are computed from real
 * order data and cached 20 min in-process (see best-sellers-ranking.ts).
 */
const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 1,
})

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const categoryRaw = (req.query.category as string) || "all"
    const windowRaw = Number(req.query.window_days ?? 30)
    const limitRaw = Number(req.query.limit ?? 5)
    const window = Number.isFinite(windowRaw) && [7, 30, 90].includes(windowRaw) ? windowRaw : 30
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(12, Math.floor(limitRaw)) : 5
    const categoryId = categoryRaw && categoryRaw !== "all" ? categoryRaw : null

    const ids = await computeBestSellers({ windowDays: window, categoryId, limit }, dbPool)

    res.setHeader("Cache-Control", "public, s-maxage=1200, stale-while-revalidate=300")
    res.json({
      category: categoryRaw,
      window_days: window,
      limit,
      product_ids: ids,
      generated_at: new Date().toISOString(),
    })
  } catch (e: any) {
    res.status(500).json({ message: "خطا در محاسبهٔ پرفروش‌ترین‌ها", error: e?.message })
  }
}