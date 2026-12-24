// ──────────────────────────────────────────────────────────────────────────
// Server-only fetch of a product's spec sheet for the storefront.
// Returns display-ready groups; NEVER throws — resilient fallback to [].
// (Called from a server component; keep "use client" away from this file.)
// ──────────────────────────────────────────────────────────────────────────

import { sdk } from "@lib/config"
import { toDisplayGroups, type SpecGroupDTO, type SpecDisplayGroup } from "@lib/util/spec-display"

const TIMEOUT_MS = 4000

/**
 * Fetch display groups for a product's spec attributes.
 *
 * On ANY failure (empty/invalid id, non-2xx, bad JSON, timeout, backend down)
 * it returns [] so the product page never breaks — worst case the spec tab is
 * empty (front-end then falls back to legacy metadata).
 */
export async function getProductSpecGroups(
  productId: string | null | undefined
): Promise<SpecDisplayGroup[]> {
  if (typeof productId !== "string" || productId.trim() === "") {
    return []
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const res = await sdk.client.fetch<{ groups?: unknown }>(
      `/store/products/${encodeURIComponent(productId.trim())}/spec-attribute-values`,
      {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      }
    )

    // shape-guard: only hand a clean array to the pure resolver
    if (!res || !Array.isArray(res.groups)) {
      return []
    }
    return toDisplayGroups(res.groups as SpecGroupDTO[])
  } catch (err) {
    // short warn; never leak the publishable key
    const reason = err instanceof Error ? err.message : String(err)
    console.warn(`[spec-attributes] fetch failed for product ${productId}: ${reason}`)
    return []
  } finally {
    clearTimeout(timer)
  }
}