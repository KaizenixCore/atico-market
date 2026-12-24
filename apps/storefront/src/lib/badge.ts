import { HttpTypes } from "@medusajs/types"

/**
 * Product Badge System — Storefront copy (Phase C)
 *
 * Standalone copy of the badge logic for the storefront. The admin and
 * storefront are separate builds with no shared package, so this logic is
 * duplicated here (no cross-app imports allowed).
 *
 * The storefront version operates on a real `HttpTypes.StoreProduct`:
 *   - sale: any variant whose `calculated_price.calculated_amount` is less
 *     than its `original_amount` → dynamic discount percent label
 *   - new:  `created_at` within the last 14 days
 *   - otherwise → null (no badge)
 */

export type BadgeKey = "new" | "sale" | "bestseller" | "trending" | "custom"

export interface ProductBadgeManual {
  key: BadgeKey
  label: string
  color: string // hex, e.g. "#ef4444"
}

export interface ProductBadge {
  mode: "auto" | "manual" | "none"
  manual?: ProductBadgeManual
}

export interface AutoBadgeResult {
  key: "sale" | "new"
  label: string
  color: string
}

/** Default colors for each badge key (mirrors the admin presets). */
export const BADGE_PRESET_COLORS: Record<BadgeKey, string> = {
  new: "#22c55e",
  sale: "#ef4444",
  bestseller: "#f59e0b",
  trending: "#8b5cf6",
  custom: "#6366f1",
}

/** Number of days a product is considered "new". */
const NEW_PRODUCT_DAYS = 14

type VariantWithCalculatedPrice = HttpTypes.StoreProductVariant & {
  calculated_price?: {
    calculated_amount: number
    original_amount: number
  }
}

/**
 * Compute the auto badge for a storefront product.
 *
 * Priority (top → bottom), only ONE badge is returned:
 *   1. Sale: if any variant has calculated_amount < original_amount
 *      → { key: "sale", label: "٪{percent} تخفیف", color: "#ef4444" }
 *   2. New:  if created_at is within the last 14 days
 *      → { key: "new", label: "جدید", color: "#22c55e" }
 *   3. Otherwise → null (no badge shown)
 */
export function computeAutoBadge(
  product: HttpTypes.StoreProduct
): AutoBadgeResult | null {
  // 1. Sale — highest priority (any discounted variant)
  const variants = (product?.variants || []) as VariantWithCalculatedPrice[]
  for (const variant of variants) {
    const calc = variant.calculated_price
    if (!calc) continue
    const original = Number(calc.original_amount || 0)
    const calculated = Number(calc.calculated_amount || 0)
    if (original > 0 && calculated > 0 && calculated < original) {
      const percent = Math.round((1 - calculated / original) * 100)
      return { key: "sale", label: `٪${percent} تخفیف`, color: BADGE_PRESET_COLORS.sale }
    }
  }

  // 2. New — within the last 14 days
  if (product?.created_at) {
    const created = new Date(product.created_at)
    if (!Number.isNaN(created.getTime())) {
      const now = new Date()
      const diffMs = now.getTime() - created.getTime()
      const diffDays = diffMs / (1000 * 60 * 60 * 24)
      if (diffDays >= 0 && diffDays <= NEW_PRODUCT_DAYS) {
        return { key: "new", label: "جدید", color: BADGE_PRESET_COLORS.new }
      }
    }
  }

  // 3. No badge
  return null
}

/**
 * Resolve the badge to render for a storefront product based on
 * `product.metadata.badge`:
 *   - manual → the stored manual badge
 *   - auto   → computeAutoBadge(product)
 *   - none / absent → null
 */
export function resolveProductBadge(
  product: HttpTypes.StoreProduct | undefined
): AutoBadgeResult | { key: string; label: string; color: string } | null {
  if (!product) return null
  const metadata = (product.metadata || {}) as Record<string, unknown>
  const badge = metadata.badge as ProductBadge | undefined

  if (!badge || badge.mode === "none") return null

  if (badge.mode === "manual" && badge.manual) {
    return {
      key: badge.manual.key,
      label: badge.manual.label,
      color: badge.manual.color,
    }
  }

  if (badge.mode === "auto") {
    return computeAutoBadge(product)
  }

  return null
}