import { sdk } from "@lib/config"

/**
 * A brand as returned by the public /store/brands endpoints (G34).
 *
 * `slug` is a latin-kebab string — NULL means the brand has no dedicated
 * /brands/:slug page (its name is Persian-only and no latin slug was set in
 * the admin). `is_active` is guaranteed TRUE here (the store API filters it);
 * deactivated brands simply 404 on the slug route and never appear in the
 * public index — same "don't leak that it exists" rule as CMS drafts.
 */
export type StorefrontBrand = {
  id: string
  name: string
  logo_url: string | null
  description: string | null
  slug: string | null
}

/**
 * Cache tag — kept so an explicit revalidateTag("brand:…") from the revalidate
 * endpoint still has a target.
 *
 * IMPORTANT (same rationale as lib/data/categories.ts, PROD-HOTFIX-1): the
 * fetches below use `revalidate: 0` (never serve stale). A cached/ISR fetch
 * (`revalidate: 60`) makes Next mark the statically-generated
 * /[countryCode]/brands/[slug] route as static-with-ISR, and an on-demand
 * render for a slug that is not in generateStaticParams then fails with
 * «Page changed from static to dynamic at runtime … reason: cookies» (the
 * Medusa SDK client reads cookies) → HTTP 500 instead of a clean 404.
 * With `revalidate: 0` the route renders on demand: an unknown/deactivated
 * brand returns null → notFound() → real 404, and a brand whose slug was set
 * AFTER the last build works immediately without a redeploy.
 */
export const brandTag = (slug: string) => `brand:${slug}`

/**
 * Server-side fetch of one ACTIVE brand by slug (always fresh).
 * `product.metadata.brand` stores the brand NAME (not the id), so the caller
 * scopes the listing/facets through the existing `brand=NAME` filter.
 * Any 404/network error → null (caller calls notFound() → branded 404).
 */
export async function getBrandBySlug(slug: string): Promise<StorefrontBrand | null> {
  const clean = (slug || "").replace(/^\/+|\/+$/g, "")
  if (!clean) return null

  try {
    const data = await sdk.client.fetch<{ brand: StorefrontBrand }>(
      `/store/brands/${encodeURIComponent(clean)}`,
      { next: { tags: [brandTag(clean)], revalidate: 0 } }
    )
    const brand = data?.brand
    if (!brand || typeof brand.name !== "string" || !brand.slug) return null
    return brand
  } catch {
    return null
  }
}

/** Server-side fetch of every ACTIVE brand (for /brands index cards). */
export async function listActiveBrands(): Promise<StorefrontBrand[]> {
  try {
    const data = await sdk.client.fetch<{ brands: StorefrontBrand[] }>(
      `/store/brands`,
      { next: { tags: ["brands"], revalidate: 0 } }
    )
    return (data?.brands || []).filter(
      (b) => typeof b.name === "string" && !!b.slug
    )
  } catch {
    return []
  }
}