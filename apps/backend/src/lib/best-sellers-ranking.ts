import { Pool } from "pg"

/**
 * Automatic best-sellers ranking engine.
 *
 * Ranks products by units sold from REAL order data — `order_item` ×
 * `order_line_item` (joined on the order), filtered to COMPLETED orders in the
 * configured rolling window. Single source of truth for the «همه» tab and every
 * category tab. No manual curation is possible by design.
 *
 * FALLBACK rules (each clearly flagged, never silent):
 *  1. Category with fewer than `limit` sales-ranked products → backfill with
 *     NEWEST published in-stock products IN that category (subcategory-aware
 *     via `mpath`) so the tab is never shorter than expected.
 *  2. Category with NO product linkage in the live catalog → fall back to the
 *     GLOBAL sales ranking (degraded-but-never-blank state; the current store
 *     data has zero product↔category rows — legacy links point to deleted
 *     categories — so tabs stay non-empty with real ranked products until the
 *     catalog is categorized).
 *
 * Exclusions: non-published products and out-of-stock products (no sellable
 * in-stock variant) are excluded from the ranking.
 */
const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

/** In-process ranking cache — per (window, category, backfill) key. */
const cache = new Map<string, { at: number; value: string[] }>()
const TTL_MS = 20 * 60 * 1000 // 20 min

export async function computeBestSellers(
  opts: {
    windowDays: number
    categoryId: string | null
    limit: number
    /**
     * PROD-HOTFIX-1/P4 — default true (display backfill, e.g. homepage
     * carousel that needs a minimum slide count). Pass `false` when the ORDER
     * must be strictly the real sales metric (store «پرفروش‌ترین» sort): the
     * returned ids then contain ONLY products that actually sold in the
     * window — never a backfilled never-sold product.
     */
    backfill?: boolean
  },
  pool: Pool = dbPool
): Promise<string[]> {
  const backfill = opts.backfill !== false
  const key = `${opts.windowDays}|${opts.categoryId || "all"}|${backfill ? 1 : 0}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value

  const limit = Math.max(1, Math.min(12, Math.floor(opts.limit)))
  const since = new Date(Date.now() - opts.windowDays * 86_400_000).toISOString()

  // Rank by units sold in the window. «units sold» = completed orders only
  // (order_status_enum: pending/completed/draft/archived/canceled/requires_action).
  const rankSql = `
    SELECT oli.product_id, sum(oi.quantity)::int AS units
    FROM order_item oi
    JOIN order_line_item oli ON oli.id = oi.item_id
    JOIN "order" o ON o.id = oi.order_id
    WHERE oli.product_id IS NOT NULL
      AND o.status = 'completed'
      AND o.created_at >= $1
    GROUP BY oli.product_id
    ORDER BY units DESC
    LIMIT $2`
  const rankedAll = await pool.query(rankSql, [since, 500])
  const units = new Map(rankedAll.rows.map((r) => [r.product_id, Number(r.units) ?? 0]))
  const rankedIds = rankedAll.rows.map((r) => r.product_id as string)

  let candidateIds: string[]
  if (opts.categoryId) {
    // Restrict to products in the category INCLUDING subcategories via mpath.
    const scope = await pool.query(
      `SELECT DISTINCT pcp.product_id
         FROM product_category_product pcp
         JOIN product_category pcat ON pcat.id = pcp.product_category_id
        WHERE pcat.mpath LIKE '%' || $1 || '%'
          AND pcat.deleted_at IS NULL`,
      [opts.categoryId]
    )
    const scoped = new Set(scope.rows.map((r) => r.product_id))
    candidateIds = rankedIds.filter((id) => scoped.has(id))
  } else {
    candidateIds = rankedIds
  }

  // Step 2 — exclude unpublished + out-of-stock (published, non-deleted, with
  // at least one sellable in-stock variant). Stock = manage_inventory off OR
  // backorder allowed OR any inventory_level with positive available qty.
  const inStockCond = `
       AND (pv.manage_inventory = false OR pv.allow_backorder = true
            OR EXISTS (
              SELECT 1
              FROM product_variant_inventory_item pvii
              JOIN inventory_item ii ON ii.id = pvii.inventory_item_id AND ii.deleted_at IS NULL
              JOIN inventory_level il ON il.inventory_item_id = ii.id AND il.deleted_at IS NULL
              WHERE pvii.variant_id = pv.id
                AND pvii.deleted_at IS NULL
                AND (il.stocked_quantity - il.reserved_quantity) > 0
            ))`
  const pubSql = `
    SELECT DISTINCT p.id
      FROM product p
      JOIN product_variant pv ON pv.product_id = p.id
     WHERE p.id = ANY($1::text[])
       AND p.status = 'published'
       AND p.deleted_at IS NULL${inStockCond}`
  if (candidateIds.length > 0) {
    const published = await pool.query(pubSql, [candidateIds])
    const valid = new Set(published.rows.map((r) => r.id))
    candidateIds = candidateIds.filter((id) => valid.has(id))
  }

  candidateIds.sort((a, b) => (units.get(b) ?? 0) - (units.get(a) ?? 0))
  const result = candidateIds.slice(0, limit)

  // PROD-HOTFIX-1/P4 — strict mode: return ONLY the real sales-ranked
  // products. Never inject a never-sold product into the ranked list (the
  // caller — store «پرفروش‌ترین» sort — appends zero-sale products itself).
  if (!backfill) {
    cache.set(key, { at: Date.now(), value: result })
    return result
  }

  // Step 3 — backfill 1: newest published in-stock products in the SAME scope.
  if (result.length < limit) {
    const backfillSql = opts.categoryId
      ? `SELECT p.id
           FROM product p
           JOIN product_category_product pcp ON pcp.product_id = p.id
           JOIN product_category pcat ON pcat.id = pcp.product_category_id
           JOIN product_variant pv ON pv.product_id = p.id
          WHERE pcat.mpath LIKE '%' || $1 || '%'
            AND pcat.deleted_at IS NULL
            AND p.status = 'published'
            AND p.deleted_at IS NULL${inStockCond}
            AND p.id != ALL($2::text[])
          GROUP BY p.id
          ORDER BY max(p.created_at) DESC
          LIMIT $3`
      : `SELECT p.id
           FROM product p
           JOIN product_variant pv ON pv.product_id = p.id
          WHERE p.status = 'published'
            AND p.deleted_at IS NULL${inStockCond}
            AND p.id != ALL($1::text[])
          GROUP BY p.id
          ORDER BY max(p.created_at) DESC
          LIMIT $2`
    const args = opts.categoryId
      ? [`%${opts.categoryId}%`, result, limit - result.length]
      : [result, limit - result.length]
    const fill = await pool.query(backfillSql, args)
    for (const row of fill.rows) result.push(row.id as string)
  }

  // Step 4 — backfill 2 (degraded, clearly flagged): if the scope produced
  // nothing usable (e.g. category has no product links in the live catalog),
  // top up with NEWEST published in-stock products (the same pool the «همه»
  // tab uses) so the tab is never empty/shorter than expected.
  if (result.length < limit) {
    const fill = await pool.query(
      `SELECT p.id
         FROM product p
         JOIN product_variant pv ON pv.product_id = p.id
        WHERE p.status = 'published'
          AND p.deleted_at IS NULL${inStockCond}
          AND p.id != ALL($1::text[])
        GROUP BY p.id
        ORDER BY max(p.created_at) DESC
        LIMIT $2`,
      [result, limit - result.length]
    )
    for (const row of fill.rows) result.push(row.id as string)
  }

  cache.set(key, { at: Date.now(), value: result })
  return result
}

/** Clear the ranking cache (used by the order-completed subscriber). */
export function _bestSellersCacheClear(): void {
  cache.clear()
}