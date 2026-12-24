/**
 * Single source of truth for sale-percent ↔ sale-price math.
 *
 * WHY this exists: previously the admin re-derived percent from a price
 * that had been rounded to the nearest 1000 at save time, and the storefront
 * derived percent again from raw rial amounts. Those two derivations could
 * disagree by ±1 (e.g. saved 30% → reopened/displayed 29%). By keeping ONE
 * rounding strategy here and (once C2 lands) a persisted per-variant percent
 * as the source of truth, admin and storefront can never drift from each
 * other.
 */

/**
 * Compute the integer discount percent between a base price and a sale price.
 * Guards: if base is missing / non-positive / NaN, or sale is missing /
 * non-positive, return 0 (never Infinity/NaN).
 */
export function computeSalePercent(base: number, sale: number): number {
  if (
    !Number.isFinite(base) || base <= 0 ||
    !Number.isFinite(sale) || sale <= 0 ||
    sale >= base
  ) {
    return 0
  }
  return Math.round((1 - sale / base) * 100)
}

/**
 * Compute the sale price for a given base price and integer percent.
 * Guards: if base/percent are missing / non-finite / out of range, return 0.
 */
export function computeSalePrice(base: number, percent: number): number {
  if (!Number.isFinite(base) || base <= 0) return 0
  if (!Number.isFinite(percent)) return 0
  const clamped = Math.max(0, Math.min(99, Math.round(percent)))
  return Math.round(base * (1 - clamped / 100))
}