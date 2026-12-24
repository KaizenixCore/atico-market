/**
 * Bounded candidate-pool helpers for the Storefront related-products route
 * (C5.3). Uses the same raw-SQL patterns as `/store/filtered-products`
 * (published products, soft-deleted filters). Read-only.
 */
import { Pool } from "pg"
import type { RankableProduct } from "./related-ranking"

export const POOL_LIMIT = 80

export interface CandidateRow {
  id: string
  created_at: string
  metadata: Record<string, unknown> | null
}

/** Source-eligibility facts derived from the real category tree (root depth = 1). */
export interface SourceEligibility {
  /** Source category ids that are deep enough to qualify others (depth > shallow). */
  qualifyingIds: string[]
  /** categoryId -> tree depth for every source category. */
  sourceCategoryDepths: Map<string, number>
  /** deepest qualifying source category depth. */
  sourceMaxDepth: number
}

/**
 * Load the full category tree once and compute each category's depth
 * (root = 1) by walking parents. Cycle-safe. The 37-category dataset is two
 * levels deep, so roots are depth 1 and leaves depth 2.
 */
export async function loadCategoryTreeDepths(pool: Pool): Promise<Map<string, number>> {
  const res = await pool.query(
    `SELECT id, parent_category_id FROM product_category WHERE deleted_at IS NULL`
  )
  const parentOf = new Map<string, string | null>()
  for (const r of res.rows as any[]) {
    parentOf.set(r.id, r.parent_category_id ?? null)
  }
  const memo = new Map<string, number>()
  const visiting = new Set<string>()
  const depthOf = (id: string): number => {
    const known = memo.get(id)
    if (known !== undefined) return known
    if (visiting.has(id)) return 1 // cycle guard: treat as root depth
    visiting.add(id)
    const parent = parentOf.get(id)
    const depth = parent ? depthOf(parent) + 1 : 1
    visiting.delete(id)
    memo.set(id, depth)
    return depth
  }
  for (const id of parentOf.keys()) depthOf(id)
  return memo
}

/**
 * Resolve the source product's ELIGIBILITY: the meaningful (deep) categories it
 * belongs to, their depths, and the deepest such depth. Only depth > shallowDepth
 * (default 1, i.e. root-level nodes) can qualify another product.
 */
export async function resolveSourceEligibility(
  pool: Pool,
  sourceProductId: string,
  depths: Map<string, number>,
  shallowDepth = 1
): Promise<SourceEligibility> {
  const res = await pool.query(
    `SELECT pc.id AS cid
     FROM product_category pc
     JOIN product_category_product pcp ON pcp.product_category_id = pc.id
     WHERE pcp.product_id = $1 AND pc.deleted_at IS NULL`,
    [sourceProductId]
  )
  const sourceCategoryDepths = new Map<string, number>()
  for (const r of res.rows as any[]) {
    const depth = depths.get(r.cid)
    if (depth !== undefined) sourceCategoryDepths.set(r.cid, depth)
  }
  const qualifyingIds = [...sourceCategoryDepths.entries()]
    .filter(([, depth]) => depth > shallowDepth)
    .map(([id]) => id)
  const sourceMaxDepth = [...sourceCategoryDepths.values()].reduce(
    (max, d) => (d > shallowDepth && d > max ? d : max),
    shallowDepth
  )
  return { qualifyingIds, sourceCategoryDepths, sourceMaxDepth }
}

/** Bounded pool of published candidates sharing any QUALIFYING source category. */
export async function loadCandidatePool(
  pool: Pool,
  categoryIds: string[],
  excludeIds: string[],
  limit = POOL_LIMIT
): Promise<CandidateRow[]> {
  if (categoryIds.length === 0) return []
  const res = await pool.query(
    `SELECT DISTINCT p.id, p.created_at, p.metadata
     FROM product p
     JOIN product_category_product pcp ON pcp.product_id = p.id
     WHERE pcp.product_category_id = ANY($1::text[])
       AND p.deleted_at IS NULL AND p.status = 'published'
       AND p.id <> ALL($2::text[])
     ORDER BY p.created_at DESC
     LIMIT $3`,
    [categoryIds, excludeIds.length > 0 ? excludeIds : [""], limit]
  )
  return res.rows as CandidateRow[]
}

export interface CandidateEnrichment {
  categories: Map<string, string[]>
  tags: Map<string, string[]>
  inStock: Map<string, boolean>
}

/** Batch enrichment (no N+1) for a set of candidate ids. */
export async function enrichCandidates(
  pool: Pool,
  ids: string[]
): Promise<CandidateEnrichment> {
  const categories = new Map<string, string[]>()
  const tags = new Map<string, string[]>()
  const inStock = new Map<string, boolean>()

  if (ids.length === 0) {
    return { categories, tags, inStock }
  }

  const [catRes, tagRes, stockRes] = await Promise.all([
    pool.query(
      `SELECT pcp.product_id, pcp.product_category_id
       FROM product_category_product pcp
       WHERE pcp.product_id = ANY($1::text[])`,
      [ids]
    ),
    pool.query(
      `SELECT ptp.product_id, pt.value
       FROM product_tags ptp
       JOIN product_tag pt ON pt.id = ptp.product_tag_id
       WHERE ptp.product_id = ANY($1::text[])`,
      [ids]
    ),
    pool.query(
      `SELECT pv.product_id,
              bool_or(pv.manage_inventory = false) AS unmanaged,
              COALESCE(SUM(
                CASE WHEN pv.manage_inventory
                  THEN GREATEST(il.stocked_quantity - il.reserved_quantity, 0)
                  ELSE 0 END
              ), 0)::int AS total_available
       FROM product_variant pv
       LEFT JOIN product_variant_inventory_item pvii
              ON pvii.variant_id = pv.id AND pvii.deleted_at IS NULL
       LEFT JOIN inventory_level il
              ON il.inventory_item_id = pvii.inventory_item_id AND il.deleted_at IS NULL
       WHERE pv.product_id = ANY($1::text[]) AND pv.deleted_at IS NULL
       GROUP BY pv.product_id`,
      [ids]
    ),
  ])

  for (const r of catRes.rows as any[]) {
    const arr = categories.get(r.product_id) || []
    arr.push(r.product_category_id)
    categories.set(r.product_id, arr)
  }
  for (const r of tagRes.rows as any[]) {
    if (!r.value) continue
    const arr = tags.get(r.product_id) || []
    arr.push(String(r.value))
    tags.set(r.product_id, arr)
  }
  for (const r of stockRes.rows as any[]) {
    const unmanaged = Boolean(r.unmanaged)
    const available = Number(r.total_available) > 0
    // Mirrors the C4 card semantics: a product with no managed variants is
    // treated as available; otherwise it needs positive available stock.
    inStock.set(r.product_id, unmanaged || available)
  }

  return { categories, tags, inStock }
}

/** Assemble RankableProduct[] for the ranking lib. */
export function toRankableProducts(
  rows: CandidateRow[],
  enrichment: CandidateEnrichment
): RankableProduct[] {
  return rows.map((row) => ({
    id: row.id,
    created_at: row.created_at ?? null,
    categories: (enrichment.categories.get(row.id) || []).map((id) => ({ id })),
    tags: (enrichment.tags.get(row.id) || []).map((value) => ({ value })),
    metadata: row.metadata || {},
    // unknown stock → undefined (no bonus); known in-stock → true
    inStock: enrichment.inStock.has(row.id)
      ? enrichment.inStock.get(row.id) === true
      : undefined,
  }))
}

/** Single source product brand (raw string) + tag values (raw). */
export async function loadSourceSignals(
  pool: Pool,
  sourceProductId: string
): Promise<{ brand: string; tags: Set<string> }> {
  const prodRes = await pool.query(
    `SELECT metadata FROM product WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
    [sourceProductId]
  )
  const rawBrand = prodRes.rows[0]?.metadata?.brand
  const brand = typeof rawBrand === "string" ? String(rawBrand).trim() : ""

  const tagRes = await pool.query(
    `SELECT pt.value
     FROM product_tags ptp
     JOIN product_tag pt ON pt.id = ptp.product_tag_id
     WHERE ptp.product_id = $1`,
    [sourceProductId]
  )
  const tags = new Set<string>()
  for (const r of tagRes.rows as any[]) {
    if (r.value) tags.add(String(r.value).trim())
  }
  return { brand, tags }
}