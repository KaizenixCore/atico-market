import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Pool } from "pg"
import { computeBestSellers } from "../../../../lib/best-sellers-ranking"

/**
 * GET /store/best-sellers/tabs?window_days=30&limit=5&category_ids=a,b,c
 *
 * BS11 — AUTO-mode tab gating + per-tab "own products" list.
 *
 * In AUTO mode the storefront only renders a category as a tab when that
 * category ACTUALLY contains qualifying best-selling products (the ranking
 * engine per category MUST intersect the category's own product links). This
 * endpoint reuses computeBestSellers (the single ranking engine — no second
 * implementation) and intersects each ranked list with the live
 * product↔category links:
 *
 *   - has_ranked  = the category has ≥1 ranked product linked to it
 *   - product_ids = the RANKED ids that are genuinely linked to this category
 *                   (category + descendants, same `mpath` scoping as the
 *                   engine), so a tab never shows the degraded global fallback
 *                   pool as if it were that category's products.
 *
 * When the catalog has zero product↔category links (current live data) every
 * category yields has_ranked=false → the storefront shows only the «همه» tab.
 * Once the catalog is categorized, tabs appear automatically — no code change.
 *
 * Public (publishable key), same cache behavior as /store/best-sellers.
 */
const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 1,
})

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const categoryIds = String(req.query.category_ids || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
    const windowRaw = Number(req.query.window_days ?? 30)
    const limitRaw = Number(req.query.limit ?? 5)
    const window = Number.isFinite(windowRaw) && [7, 30, 90].includes(windowRaw) ? windowRaw : 30
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(12, Math.floor(limitRaw)) : 5

    const tabs: Array<{ category_id: string; has_ranked: boolean; product_ids: string[] }> = []
    for (const categoryId of categoryIds) {
      const ranked = await computeBestSellers({ windowDays: window, categoryId, limit }, dbPool)

      // Live product↔category links for this category (self + descendants via
      // mpath — idempotent with the engine's scope condition).
      // Note: product_category_product is a PURE join table (no deleted_at).
      const link = await dbPool.query(
        `SELECT DISTINCT pcp.product_id
           FROM product_category_product pcp
           JOIN product_category pcat ON pcat.id = pcp.product_category_id
          WHERE pcat.mpath LIKE '%' || $1 || '%'
            AND pcat.deleted_at IS NULL
            AND pcat.is_active = true
            AND pcat.is_internal = false`,
        [categoryId]
      )
      const linked = new Set(link.rows.map((r: any) => r.product_id as string))
      const product_ids = ranked.filter((id) => linked.has(id))

      tabs.push({
        category_id: categoryId,
        has_ranked: product_ids.length > 0,
        product_ids,
      })
    }

    res.setHeader("Cache-Control", "public, s-maxage=1200, stale-while-revalidate=300")
    res.json({ window_days: window, limit, tabs })
  } catch (e: any) {
    res.status(500).json({ message: "خطا در محاسبهٔ تب‌های پرفروش‌ترین‌ها", error: e?.message })
  }
}