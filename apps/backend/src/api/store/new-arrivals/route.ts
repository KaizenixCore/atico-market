import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"

/**
 * GET /store/new-arrivals?limit=5
 *
 * CM3-4 — REAL newest products, sorted by product `created_at DESC` (no tabs,
 * fully automatic). Returns ids only (mirrors the best-sellers ids-first
 * pattern); the storefront hydrates region-priced StoreProducts in one shot.
 *
 * Public (publishable key). Empty catalog → 200 with [] (never an error), so
 * the homepage section degrades to a graceful empty state instead of crashing.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const limitRaw = Number(req.query.limit ?? 5)
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(12, Math.floor(limitRaw)) : 5

    const productModule = req.scope.resolve(Modules.PRODUCT) as any
    const found = await productModule.listProducts(
      {},
      {
        take: Math.max(limit * 4, 48),
        select: ["id", "created_at", "status"],
        order: { created_at: "DESC" },
      }
    )

    // CM3-4 — sort IDENTICALLY to the store's /store/filtered-products?sort=newest
    // comparator (created_at DESC, id-lex tie-break), so the homepage section
    // order is provably the same as /store?sortBy=created_at.
    const idTie = (a: any, b: any) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    const pub = (found || [])
      .filter((p: any) => p.status === "published")
      .sort((a: any, b: any) => {
        const byDate = new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        return byDate !== 0 ? byDate : idTie(a, b)
      })
      .slice(0, limit)
      .map((p: any) => p.id)

    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=60")
    res.json({ limit, product_ids: pub, generated_at: new Date().toISOString() })
  } catch (e: any) {
    res.status(500).json({ message: "خطا در خواندن تازه‌ها", error: e?.message })
  }
}