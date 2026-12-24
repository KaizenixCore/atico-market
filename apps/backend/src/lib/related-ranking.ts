/**
 * Deterministic related-products RANKING with a hard ELIGIBILITY gate (C5 Part A).
 *
 * A candidate must first QUALIFY, then it is SCORED. Brand alone can never
 * create eligibility.
 *
 * Eligibility — category-gated tiers (tree depth: root = 1):
 *   - shallow/threshold rule: any category at depth <= `shallowDepth` (default 1,
 *     i.e. root-level nodes) does NOT qualify a candidate.
 *   - Tier 1: shares the source's deepest leaf category (depth == sourceMaxDepth).
 *   - Tier 2: shares the immediate parent level (depth == sourceMaxDepth - 1).
 *   - Tier 3: shares a deeper common ancestor (depth <= sourceMaxDepth - 2),
 *     still below the shallow threshold.
 *   - no qualifying shared category -> candidate is INELIGIBLE (excluded).
 *
 * Filling — results are returned Tier 1 -> Tier 2 -> Tier 3; a lower tier can
 * never beat a higher tier, and the list is never padded with non-qualifying
 * "global/newest" products. If fewer products qualify than the limit, fewer are
 * returned.
 *
 * Ordering inside a tier (stable, documented):
 *   1. higher category depth score (deeper shared ancestry)
 *   2. brand match (+20, normalized, non-empty, both sides)
 *   3. shared tag values (+10 each, cap 3)
 *   4. in stock (+5, unknown -> 0)
 *   5. merchandising/badge signal (+5)
 *   6. newer created_at (ISO desc)
 *   7. lexicographic product id (asc) — total determinism
 */
import { normalizeBrand } from "./price-sale-info"

export const SCORE_DIRECT_CATEGORY = 25
export const SCORE_SHARED_ANCESTOR_LEVEL = 40
export const SCORE_BRAND = 20
export const SCORE_SHARED_FEATURE = 10
export const SCORE_IN_STOCK = 5
export const SCORE_MERCHANDISED = 5

export const MAX_ANCESTOR_LEVELS = 3
export const MAX_SHARED_FEATURES = 3
export const DEFAULT_SHALLOW_DEPTH = 1

export type RelatedTier = 1 | 2 | 3

export interface RankableCategory {
  id?: string | null
}

export interface RankableTag {
  id?: string | null
  value?: string | null
}

export interface RankableProduct {
  id: string
  created_at?: string | null
  categories?: RankableCategory[] | null
  tags?: RankableTag[] | null
  metadata?: Record<string, unknown> | null
  inStock?: boolean
  isMerchandised?: boolean
}

export interface RankInput {
  sourceId: string
  /** source category id -> tree depth (root = 1). Only depth > shallowDepth qualifies. */
  sourceCategoryDepths: Map<string, number>
  /** deepest qualifying category depth of the source (>= shallowDepth + 1). */
  sourceMaxDepth: number
  shallowDepth?: number
  sourceBrand?: string
  sourceTags?: Set<string>
  /** Extra product ids to exclude (e.g. hybrid manual selections). */
  excludeIds?: string[]
  candidates: RankableProduct[]
}

export interface RankOutcome {
  productId: string
  score: number
  tier: RelatedTier
  inStock: boolean
}

export function tierOf(input: RankInput, candidate: RankableProduct): RelatedTier | null {
  const shared = sharedQualifyingDepth(input, candidate)
  if (shared === null) return null
  const tier = Math.min(3, 1 + Math.max(0, input.sourceMaxDepth - shared))
  return tier as RelatedTier
}

/** Deepest qualifying shared tree depth, or null when nothing qualifies. */
export function sharedQualifyingDepth(
  input: RankInput,
  candidate: RankableProduct
): number | null {
  const shallow = input.shallowDepth ?? DEFAULT_SHALLOW_DEPTH
  const targetIds = new Set(
    (candidate.categories || [])
      .map((c) => c?.id)
      .filter((id): id is string => Boolean(id))
  )
  let best: number | null = null
  for (const [cid, depth] of input.sourceCategoryDepths.entries()) {
    if (depth <= shallow) continue
    if (targetIds.has(cid)) best = Math.max(best ?? 0, depth)
  }
  return best
}

function normalizeTagValue(value: string | null | undefined): string {
  return (value || "").trim().toLowerCase()
}

function metadataBrand(metadata: Record<string, unknown> | null | undefined): string {
  const raw = metadata?.brand
  if (typeof raw === "string") return normalizeBrand(raw)
  if (
    raw &&
    typeof raw === "object" &&
    typeof (raw as { name?: unknown }).name === "string"
  ) {
    return normalizeBrand((raw as { name: string }).name)
  }
  return ""
}

function hasMerchandisingSignal(
  metadata: Record<string, unknown> | null | undefined
): boolean {
  const badge = metadata?.badge
  if (!badge || typeof badge !== "object") return false
  const mode = (badge as { mode?: unknown }).mode
  return mode === "auto" || mode === "manual"
}

function sharedFeatureCount(
  sourceTags: Set<string>,
  targetTags: RankableTag[] | null | undefined
): number {
  if (sourceTags.size === 0 || !targetTags) return 0
  const seen = new Set<string>()
  let count = 0
  for (const tag of targetTags) {
    const value = normalizeTagValue(tag?.value)
    if (!value || seen.has(value)) continue
    seen.add(value)
    if (sourceTags.has(value)) count++
  }
  return count
}

export function computeScore(input: RankInput, candidate: RankableProduct): number {
  const shared = sharedQualifyingDepth(input, candidate)
  const tier = tierOf(input, candidate)
  if (shared === null || tier === null) return 0

  const categoryScore =
    (shared === input.sourceMaxDepth ? SCORE_DIRECT_CATEGORY : 0) +
    SCORE_SHARED_ANCESTOR_LEVEL * Math.min(shared, MAX_ANCESTOR_LEVELS)

  const targetBrand = metadataBrand(candidate.metadata)
  const sourceBrand = normalizeBrand(input.sourceBrand || "")
  const brandScore =
    sourceBrand && targetBrand && sourceBrand === targetBrand ? SCORE_BRAND : 0

  const featureCount = sharedFeatureCount(input.sourceTags || new Set(), candidate.tags)
  const featureScore = Math.min(featureCount, MAX_SHARED_FEATURES) * SCORE_SHARED_FEATURE

  const stockScore = candidate.inStock === true ? SCORE_IN_STOCK : 0
  const merchandised =
    candidate.isMerchandised ?? hasMerchandisingSignal(candidate.metadata)
  const merchScore = merchandised ? SCORE_MERCHANDISED : 0

  return categoryScore + brandScore + featureScore + stockScore + merchScore
}

/**
 * Rank candidates best-first. The source product is always excluded; every
 * returned candidate QUALIFIES (tier 1..3); the sort is Tier asc -> score desc
 * -> in-stock desc -> created_at desc -> id asc. Never pads with non-qualifying
 * products.
 */
export function rankRelatedProducts(input: RankInput): RankOutcome[] {
  const excluded = new Set(input.excludeIds || [])
  const seen = new Set<string>()
  const outcomes = input.candidates
    .filter(
      (candidate) =>
        candidate?.id &&
        candidate.id !== input.sourceId &&
        !excluded.has(candidate.id)
    )
    .map((candidate) => {
      const tier = tierOf(input, candidate)
      if (tier === null) return null
      return {
        productId: candidate.id,
        score: computeScore(input, candidate),
        tier,
        inStock: candidate.inStock === true,
        created_at: candidate.created_at ?? null,
      }
    })
    .filter((o): o is NonNullable<typeof o> => o !== null)
    .sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier
      if (a.score !== b.score) return b.score - a.score
      if (a.inStock !== b.inStock) return a.inStock ? -1 : 1
      if ((a.created_at ?? "") !== (b.created_at ?? "")) {
        return (a.created_at ?? "") > (b.created_at ?? "") ? -1 : 1
      }
      if (a.productId === b.productId) return 0
      return a.productId < b.productId ? -1 : 1
    })
    .filter((o) => (seen.has(o.productId) ? false : (seen.add(o.productId), true)))
    .map(({ created_at: _created, ...outcome }) => outcome)
  return outcomes
}