import { MedusaContainer } from "@medusajs/framework/types"
import { Pool } from "pg"

export interface VariantSaleInfo {
  variant_id: string
  base_amount: number | null
  sale_amount: number | null
  price_list_type: "sale" | "default"
  discount_percent: number
}

/** Stored money unit: prices are persisted as toman × 10 (i.e. a rial-ish minor
 *  unit on an irr currency). The storefront UI speaks in toman, so every API
 *  boundary must convert with this single constant. */
export const STORED_PER_TOMAN = 10

/**
 * Normalize a Persian/Latin brand string for exact matching — protects against
 * dirty admin input (half-space/ZWNJ, Arabic ي/ك, double spaces, case).
 * Applied to BOTH sides of every comparison (URL value and metadata.brand),
 * identically in filtered-products and facets, so sidebar counts always agree
 * with the grid results. Never rewrites data in the DB.
 */
export function normalizeBrand(raw: string): string {
  if (!raw) return ""
  return raw
    .replace(/\u200c/g, " ") // ZWNJ → normal space
    .replace(/\u064a/g, "\u06cc") // Arabic ye ي → Persian ی
    .replace(/\u0643/g, "\u06a9") // Arabic kaf ك → Persian ک
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}

/** Convert a toman number to the stored minor unit (×10 for irr). */
export function tomanToStored(toman: number): number {
  return toman * STORED_PER_TOMAN
}


export interface ProductSaleInfo {
  product_id: string
  is_on_sale: boolean
  max_discount_percent: number
  variants: VariantSaleInfo[]
}

/**
 * Resolve, for one product, every live variant's BASE (list) price and the
 * currently-active SALE price (from active sale price lists) in a single bulk
 * query — no N+1.
 *
 * This is the same retail-price logic the storefront `filtered-products`
 * endpoint uses (which reads real `price_list` rows created by the admin
 * `/admin/sale-prices` route), extracted here as a shared backend helper so the
 * price source stays consistent between storefront and admin.
 *
 * Semantics:
 *  - base_amount  = cheapest `irr` price whose `price_list_id IS NULL` (the list price)
 *  - sale_amount  = cheapest `irr` price from an ACTIVE `type=sale` price list in date range
 *  - price_list_type / discount_percent derive from those two.
 * Read-only; only SELECT. Returns an empty variant list for an unknown product.
 */
const dbPool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 1,
})

export async function getProductSaleInfo(
  _container: MedusaContainer,
  productId: string
): Promise<ProductSaleInfo> {
  const result = await dbPool.query(
    `SELECT pv.id AS variant_id,
            MIN(CASE WHEN pr.price_list_id IS NULL THEN pr.amount END)::int AS base_amount,
            MIN(CASE WHEN pl.type = 'sale'
                       AND pl.status = 'active'
                       AND (pl.starts_at IS NULL OR pl.starts_at <= now())
                       AND (pl.ends_at IS NULL OR pl.ends_at >= now())
                  THEN pr.amount END)::int AS sale_amount
     FROM product_variant pv
     JOIN product_variant_price_set pvps ON pvps.variant_id = pv.id AND pvps.deleted_at IS NULL
     JOIN price_set ps ON ps.id = pvps.price_set_id AND ps.deleted_at IS NULL
     JOIN price pr ON pr.price_set_id = ps.id AND pr.deleted_at IS NULL AND pr.currency_code = 'irr'
     LEFT JOIN price_list pl ON pl.id = pr.price_list_id AND pl.deleted_at IS NULL
     WHERE pv.product_id = $1 AND pv.deleted_at IS NULL
     GROUP BY pv.id
     ORDER BY pv.created_at ASC, pv.id ASC`,
    [productId]
  )

  const variants: VariantSaleInfo[] = (result.rows || []).map((r: any) => {
    const base = r.base_amount == null ? null : Number(r.base_amount)
    const sale = r.sale_amount == null ? null : Number(r.sale_amount)
    const onSale = base != null && sale != null && sale > 0 && sale < base
    const discount = onSale ? Math.round((1 - sale! / base!) * 100) : 0
    return {
      variant_id: r.variant_id,
      base_amount: base,
      sale_amount: onSale ? sale : null,
      price_list_type: onSale ? "sale" : "default",
      discount_percent: discount,
    }
  })

  const isOnSale = variants.some((v) => v.discount_percent > 0)
  const maxDiscount = isOnSale ? Math.max(...variants.map((v) => v.discount_percent)) : 0

  return {
    product_id: productId,
    is_on_sale: isOnSale,
    max_discount_percent: maxDiscount,
    variants,
  }
}

/**
 * G61-S1 — batched variant sale info for MANY products (bulk admin view).
 *
 * Same logic and SQL semantics as `getProductSaleInfo` — the storefront price
 * source — but for a whole id list in ONE query (no N+1). Returns a
 * Map<product_id, ProductSaleInfo>; a product with no live variant appears
 * only when at least one of its variants has an irr price row (identical to
 * the per-product function's behaviour).
 */
export async function getProductSaleInfoBulk(
  _container: MedusaContainer,
  productIds: string[]
): Promise<Map<string, ProductSaleInfo>> {
  const ids = Array.from(
    new Set((productIds || []).filter((v) => typeof v === "string" && v.length > 0))
  )
  const out = new Map<string, ProductSaleInfo>()
  if (ids.length === 0) return out

  const result = await dbPool.query(
    `SELECT pv.product_id,
            pv.id AS variant_id,
            MIN(CASE WHEN pr.price_list_id IS NULL THEN pr.amount END)::int AS base_amount,
            MIN(CASE WHEN pl.type = 'sale'
                       AND pl.status = 'active'
                       AND (pl.starts_at IS NULL OR pl.starts_at <= now())
                       AND (pl.ends_at IS NULL OR pl.ends_at >= now())
                  THEN pr.amount END)::int AS sale_amount
     FROM product_variant pv
     JOIN product_variant_price_set pvps ON pvps.variant_id = pv.id AND pvps.deleted_at IS NULL
     JOIN price_set ps ON ps.id = pvps.price_set_id AND ps.deleted_at IS NULL
     JOIN price pr ON pr.price_set_id = ps.id AND pr.deleted_at IS NULL AND pr.currency_code = 'irr'
     LEFT JOIN price_list pl ON pl.id = pr.price_list_id AND pl.deleted_at IS NULL
     WHERE pv.product_id = ANY($1::text[]) AND pv.deleted_at IS NULL
     GROUP BY pv.product_id, pv.id
     ORDER BY pv.created_at ASC, pv.id ASC`,
    [ids]
  )

  const byProduct = new Map<string, any[]>()
  for (const r of result.rows || []) {
    if (!byProduct.has(r.product_id)) byProduct.set(r.product_id, [])
    byProduct.get(r.product_id)!.push(r)
  }

  for (const [productId, rows] of byProduct) {
    const variants: VariantSaleInfo[] = rows.map((r: any) => {
      const base = r.base_amount == null ? null : Number(r.base_amount)
      const sale = r.sale_amount == null ? null : Number(r.sale_amount)
      const onSale = base != null && sale != null && sale > 0 && sale < base
      const discount = onSale ? Math.round((1 - sale! / base!) * 100) : 0
      return {
        variant_id: r.variant_id,
        base_amount: base,
        sale_amount: onSale ? sale : null,
        price_list_type: onSale ? "sale" : "default",
        discount_percent: discount,
      }
    })
    const isOnSale = variants.some((v) => v.discount_percent > 0)
    const maxDiscount = isOnSale ? Math.max(...variants.map((v) => v.discount_percent)) : 0
    out.set(productId, {
      product_id: productId,
      is_on_sale: isOnSale,
      max_discount_percent: maxDiscount,
      variants,
    })
  }
  return out
}

/** Close the module-level pool (call from tests/scripts if needed). */
export function closeSaleInfoPool() {
  return dbPool.end()
}
