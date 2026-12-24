import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { computeSaleEligibility } from "../../../lib/sale-eligibility"
import {
  dbPool,
  normaliseSalePercent,
  readSalePercents,
  upsertSalePrice,
  deactivateSalePrice,
} from "../../../lib/sale-price-writer"

/**
 * G59-B1 — the sale-price WRITE logic (create/update/deactivate) and its pure
 * helpers now live in lib/sale-price-writer.ts so that
 * POST /admin/product-pricing/:product_id/apply writes special prices through
 * EXACTLY the same code path. This route is now only the HTTP contract:
 * body/query parsing, status codes, response bodies and the 500 shape are
 * unchanged.
 */

/**
 * GET /admin/sale-prices?product_id=xxx
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.query.product_id as string | undefined
  if (!productId) {
    return res.status(400).json({ message: "product_id query parameter is required" })
  }

  try {
    const pricingModuleService = req.scope.resolve(Modules.PRICING) as any
    const productModuleService = req.scope.resolve(Modules.PRODUCT) as any
    const priceLists = await pricingModuleService.listPriceLists(
      { type: "sale" as const, status: "active" as const },
      { relations: ["prices"] }
    )

    // Read persisted per-variant percents so hydration can map variant_id -> percent.
    let salePercents: Record<string, number> = {}
    try {
      const product = await productModuleService.retrieveProduct(productId, {})
      salePercents = readSalePercents((product.metadata as Record<string, unknown>) || {})
    } catch {
      salePercents = {}
    }

    // Scope the response to THIS product's variant price-sets so the Admin
    // never sees — or later mutates — a sale list belonging to another product.
    // Guard: if the scope query fails/returns empty we deliberately fall back
    // to the unfiltered result (better to over-report than to hide a real sale
    // and have a later save delete it).
    let productPriceSetIds = new Set<string>()
    try {
      const scopeRes = await dbPool.query(
        `SELECT pvps.price_set_id
         FROM product_variant pv
         JOIN product_variant_price_set pvps ON pvps.variant_id = pv.id AND pvps.deleted_at IS NULL
         WHERE pv.product_id = $1 AND pv.deleted_at IS NULL`,
        [productId]
      )
      productPriceSetIds = new Set((scopeRes.rows || []).map((r: any) => r.price_set_id))
    } catch {
      productPriceSetIds = new Set()
    }

    // Single "now" for the whole request so eligibility flags are consistent.
    const now = new Date()
    const salePrefix = "sale:"
    const relevantPriceLists = priceLists
      .filter(
        (pl: any) =>
          pl.title?.startsWith(salePrefix) &&
          // Only apply the scope filter when we actually resolved a price-set
          // set; otherwise keep legacy behaviour (return all sale: lists).
          (productPriceSetIds.size === 0 ||
            (pl.prices || []).some((p: any) => productPriceSetIds.has(p.price_set_id)))
      )
      .map((pl: any) => {
        const variantId = pl.title.slice(salePrefix.length)
        const flags = computeSaleEligibility({
          status: pl.status,
          starts_at: pl.starts_at,
          ends_at: pl.ends_at,
          now,
        })
        return {
          id: pl.id,
          title: pl.title,
          type: pl.type,
          status: pl.status,
          starts_at: pl.starts_at,
          ends_at: pl.ends_at,
          created_at: pl.created_at,
          updated_at: pl.updated_at,
          sale_percent: salePercents[variantId] ?? null,
          configured: flags.configured,
          effective: flags.effective,
          scheduled: flags.scheduled,
          expired: flags.expired,
          prices: (pl.prices || []).map((p: any) => ({
            id: p.id,
            price_set_id: p.price_set_id,
            currency_code: p.currency_code,
            amount: p.amount,
          })),
        }
      })

    res.json({ price_lists: relevantPriceLists })
  } catch (error: any) {
    console.error("[sale-prices GET error]", error?.stack || error)
    res.status(500).json({ message: error?.message || "Unknown error" })
  }
}

/**
 * POST /admin/sale-prices
 *
 * Create or update a SALE price list for a variant.
 * Body:
 * {
 *   variant_id: string          // REQUIRED — resolves price_set_id internally
 *   product_id: string          // REQUIRED
 *   starts_at?: string
 *   ends_at?: string
 *   sale_amount_rial: number    // Sale price in Rial. 0 = delete
 *   description?: string
 * }
 *
 * G59-B1: the write itself is delegated to lib/sale-price-writer.upsertSalePrice
 * (shared with POST /admin/product-pricing/:product_id/apply). The HTTP
 * contract — validation order, status codes and response bodies — is unchanged.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = req.body as Record<string, unknown>

  const variantId = typeof body.variant_id === "string" ? body.variant_id : ""
  const productId = typeof body.product_id === "string" ? body.product_id : ""
  const startsAt = typeof body.starts_at === "string" ? body.starts_at : undefined
  const endsAt = typeof body.ends_at === "string" ? body.ends_at : undefined
  const description = typeof body.description === "string" ? body.description : ""
  const saleAmountRial =
    typeof body.sale_amount_rial === "number"
      ? Math.round(body.sale_amount_rial)
      : typeof body.sale_amount_rial === "string"
      ? Math.round(parseFloat(body.sale_amount_rial))
      : 0
  // Sentinel to distinguish "field truly missing from body" from an
  // explicit null/0/out-of-range (both of which DELETE the key).
  const ABSENT: unique symbol = Symbol("absent")
  // Optional explicit percent from the admin. If absent, derived below from
  // base price + sale amount (backward compatible with existing clients).
  const explicitPercentRaw: number | "absent" | typeof ABSENT =
    "sale_percent" in body ? normaliseSalePercent(body.sale_percent) : ABSENT
  const explicitPercent: number | "delete" | null =
    explicitPercentRaw === ABSENT
      ? null
      : explicitPercentRaw === "absent"
      ? "delete"
      : explicitPercentRaw

  if (!variantId || !productId) {
    return res.status(400).json({ message: "variant_id and product_id are required" })
  }

  try {
    const result = await upsertSalePrice(req.scope, {
      variantId,
      productId,
      saleAmountRial,
      startsAt,
      endsAt,
      description,
      percentAction: explicitPercent,
    })

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message })
    }
    return res.status(result.status).json(result.body)
  } catch (error: any) {
    console.error("[sale-prices POST error]", error?.stack || error)
    res.status(500).json({
      message: error?.message || "Unknown error",
      error: error?.stack,
    })
  }
}

/**
 * DELETE /admin/sale-prices?variant_id=xxx&product_id=xxx
 *
 * G59-B1: delegated to lib/sale-price-writer.deactivateSalePrice.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const variantId = req.query.variant_id as string | undefined
  const productId = req.query.product_id as string | undefined

  if (!variantId || !productId) {
    return res.status(400).json({ message: "variant_id and product_id query parameters are required" })
  }

  try {
    const result = await deactivateSalePrice(req.scope, { variantId, productId })

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message })
    }
    return res.status(result.status).json(result.body)
  } catch (error: any) {
    console.error("[sale-prices DELETE error]", error?.stack || error)
    res.status(500).json({ message: error?.message || "Unknown error" })
  }
}


