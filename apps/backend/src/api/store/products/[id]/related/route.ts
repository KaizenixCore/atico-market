import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { Pool } from "pg"
import { RELATED_PRODUCTS_MODULE } from "../../../../../modules/related-products"
import { rankRelatedProducts } from "../../../../../lib/related-ranking"
import {
  loadCategoryTreeDepths,
  resolveSourceEligibility,
  loadCandidatePool,
  enrichCandidates,
  toRankableProducts,
  loadSourceSignals,
  POOL_LIMIT,
} from "../../../../../lib/related-pool"

/**
 * GET /store/products/:id/related?limit=12
 *
 * Resolves the related product IDs for a published product according to the
 * persisted mode:
 *   - automatic → ranked automatic candidates only (deterministic score)
 *   - manual    → saved manual links only (published, in saved order)
 *   - hybrid    → valid manual links first, then automatic fill to the limit
 *
 * No setting row → effective `automatic` (backward compatible with the
 * same-category behavior). Returned ids are deduplicated and never include the
 * source product. The Storefront then re-fetches region-priced products for
 * those ids with its own `listProducts` call (avoids N+1 and keeps pricing
 * logic in one place).
 */
const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 1,
})

function clampLimit(raw: unknown): number {
  const n = Number(raw)
  if (!Number.isFinite(n)) return 10
  return Math.min(24, Math.max(1, Math.floor(n)))
}

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id as string
  if (!productId) {
    return res.status(400).json({ message: "id is required" })
  }
  const limit = clampLimit(req.query.limit)

  try {
    const productModule = req.scope.resolve(Modules.PRODUCT) as any
    const found = await productModule.listProducts(
      { id: productId },
      { take: 1, select: ["id", "status"] }
    )
    if (!found || found.length === 0) {
      return res.status(404).json({ message: "محصول یافت نشد" })
    }

    const relatedService = req.scope.resolve(RELATED_PRODUCTS_MODULE) as any
    const [settings, links] = await Promise.all([
      relatedService.listRelatedProductSettings(
        { source_product_id: productId },
        { take: 1 }
      ),
      relatedService.listRelatedProductLinks(
        { source_product_id: productId },
        { order: { position: "ASC" as const } }
      ),
    ])
    const mode: "automatic" | "manual" | "hybrid" =
      settings?.[0]?.mode ?? "automatic"

    // Valid manual targets (published, existing) in saved order.
    const manualIds: string[] = []
    const manualLinkIds = ((links as any[]) || [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((l) => l.target_product_id)
    if (manualLinkIds.length > 0) {
      const foundManual = await productModule.listProducts(
        { id: manualLinkIds, status: "published" },
        { take: manualLinkIds.length, select: ["id"] }
      )
      const published = new Set(foundManual.map((p: any) => p.id))
      for (const id of manualLinkIds) {
        if (published.has(id) && id !== productId) manualIds.push(id)
      }
    }

    const ordered: string[] = []
    const seen = new Set<string>([productId])
    const pushId = (id: string) => {
      if (!id || seen.has(id)) return
      seen.add(id)
      ordered.push(id)
    }

    if (mode === "manual") {
      manualIds.forEach(pushId)
      const result = ordered.slice(0, limit)
      return res.json({ mode, product_ids: result, count: result.length })
    }

    // automatic + hybrid share the same ELIGIBILITY-GATED ranked pipeline.
    // Brand alone can never create eligibility (Part A).
    const categoryDepths = await loadCategoryTreeDepths(dbPool)
    const eligibility = await resolveSourceEligibility(dbPool, productId, categoryDepths)
    const candidates = await loadCandidatePool(
      dbPool,
      eligibility.qualifyingIds,
      [...seen, ...manualIds],
      POOL_LIMIT
    )
    const enrichment = await enrichCandidates(
      dbPool,
      candidates.map((c) => c.id)
    )
    const rankable = toRankableProducts(candidates, enrichment)
    const { brand, tags } = await loadSourceSignals(dbPool, productId)
    const ranked = rankRelatedProducts({
      sourceId: productId,
      sourceCategoryDepths: eligibility.sourceCategoryDepths,
      sourceMaxDepth: eligibility.sourceMaxDepth,
      sourceBrand: brand,
      sourceTags: tags,
      excludeIds: [...seen], // hybrid manual selections stay first & excluded here
      candidates: rankable,
    })
    const rankedIds = ranked.map((r) => r.productId)

    if (mode === "hybrid") {
      manualIds.forEach(pushId)
    }
    rankedIds.forEach(pushId)

    const result = ordered.slice(0, limit)
    return res.json({ mode, product_ids: result, count: result.length })
  } catch (error: any) {
    console.error("[related-products store error]", error?.stack || error)
    return res.status(500).json({ message: error?.message || "Unknown error" })
  }
}