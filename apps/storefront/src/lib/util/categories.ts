import { HttpTypes } from "@medusajs/types"

/**
 * G18 — ONE shared post-processing path for the category tree.
 *
 * Problem: desktop (mega-menu) and mobile (side-menu) received the SAME
 * payload but applied DIFFERENT filters and sort orders, so the two surfaces
 * could legally diverge (e.g. two top-level categories share rank=1, so "sort
 * by rank only" depends on the raw API array order → unstable across fetches).
 *
 * These helpers are pure and idempotent: any consumer that routes its tree
 * through them gets identical, deterministic ordering and visibility, no
 * matter where the API put the rows in the array.
 *
 * Determinism contract:
 *   1. visibility  → is_active !== false && is_internal !== true && !deleted_at
 *   2. sort        → rank asc (nullish rank sorts LAST), then
 *                    name via localeCompare("fa") — NOT code point order — then
 *                    id as the final tiebreaker.
 */

// The store API returns the store-facing fields; visibility flags are only
// guaranteed on nested `category_children` objects (flat rows omit them).
export type CategoryNode = HttpTypes.StoreProductCategory & {
  is_active?: boolean
  is_internal?: boolean
  deleted_at?: string | null
  category_children?: CategoryNode[]
  rank?: number | null
}

/** Visibility: a node renders unless explicitly flagged out. */
export function isVisibleCategory(c: CategoryNode | undefined | null): boolean {
  if (!c) return false
  return c.is_active !== false && c.is_internal !== true && !c.deleted_at
}

/**
 * Deterministic comparator — rank, then fa collation, then id.
 * `localeCompare("fa")` is identical across the two clients (both run in the
 * same browser engine) and independent of the API array order, which kills
 * the rank=1 instability documented in G16.
 */
export function byRankNameId(a: CategoryNode, b: CategoryNode): number {
  const rankA = a.rank ?? Number.MAX_SAFE_INTEGER
  const rankB = b.rank ?? Number.MAX_SAFE_INTEGER
  if (rankA !== rankB) return rankA - rankB
  const cmp = (a.name ?? "").localeCompare(b.name ?? "", "fa")
  if (cmp !== 0) return cmp
  return (a.id ?? "").localeCompare(b.id ?? "")
}

/**
 * The TOP-LEVEL categories of a flat tree payload: roots only
 * (parent_category_id falsy), visible, rank→name(fa)→id sorted.
 */
export function getTopLevelCategories(
  all: CategoryNode[] | undefined | null
): CategoryNode[] {
  return (all || [])
    .filter((c) => !c.parent_category_id && isVisibleCategory(c))
    .sort(byRankNameId)
}

/**
 * The visible, ordered children of a category node.
 */
export function getVisibleChildren(
  category: CategoryNode | undefined | null
): CategoryNode[] {
  return (category?.category_children || [])
    .filter((c) => isVisibleCategory(c))
    .sort(byRankNameId)
}