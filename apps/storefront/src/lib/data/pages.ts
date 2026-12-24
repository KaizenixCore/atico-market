import { sdk } from "@lib/config"

/**
 * One typed, whitelisted content block. The body of a CMS page is STRUCTURED
 * DATA (never code) — the storefront renders it through a fixed component map
 * (`PageBlockRenderer`), so nothing from the admin can execute on the site.
 */
export type CmsPageBlock = {
  id: string
  type: string
  data: Record<string, unknown>
  /**
   * Shared block options from the CMS block schema (`packages/content-core`),
   * forwarded verbatim by the admin API. Only the layout-relevant pair is typed
   * here: `PageBlockRenderer` honours `padding: "none"` to give a
   * `react_component` block a true full-bleed render with ZERO CMS padding.
   */
  padding?: "none" | "sm" | "md" | "lg"
  width?: "narrow" | "normal" | "wide" | "full"
}

/** Per-page SEO fields — mirrors the backend `sanitizeSeo` allowlist exactly. */
export type CmsPageSeo = {
  metaTitle?: string
  metaDescription?: string
  ogTitle?: string
  ogDescription?: string
  ogImage?: string
  canonicalUrl?: string
  noIndex?: boolean
  jsonLdSchemaType?: string
}

/** A published CMS page as returned by GET /store/content/pages/:slug. */
export type CmsPage = {
  id: string
  title: string
  slug: string
  data: CmsPageBlock[]
  show_header: boolean
  show_footer: boolean
  seo: CmsPageSeo | null
  published_at: string | null
}

/** Cache tag for a single CMS page — invalidated on admin publish/delete. */
export const pageTag = (slug: string) => `page:${slug}`

/**
 * Server-side fetch of a PUBLISHED CMS page by slug (ISR-cached 60s).
 *
 * Contract (security/privacy, mirrors the backend route):
 *   - the store API only ever returns `published_data`, and answers 404 for a
 *     missing page OR a draft/unpublished one — the two are indistinguishable;
 *   - any 404/network error degrades to `null` so the caller can call
 *     `notFound()` → branded 404 with a real HTTP 404 status (never a crash).
 *
 * Invalidation strategy (same as the homepage content pipeline):
 *   1. on-demand — an admin Publish/Delete calls the backend
 *      `notifyStoreContentInvalidation(["page:<slug>"])`, which POSTs to
 *      /api/revalidate-content → `revalidateTag("page:<slug>")` → the next
 *      request re-fetches immediately;
 *   2. TTL fallback — `revalidate: 60` (stale-while-revalidate) covers the case
 *      where the revalidate secret/URL is not configured.
 */
export async function getPublishedPageBySlug(
  slug: string
): Promise<CmsPage | null> {
  const clean = (slug || "").replace(/^\/+|\/+$/g, "")
  if (!clean) return null

  try {
    const data = await sdk.client.fetch<CmsPage>(
      `/store/content/pages/${encodeURIComponent(clean)}`,
      { next: { tags: [pageTag(clean)], revalidate: 60 } }
    )

    if (!data || typeof data !== "object" || !data.slug) return null

    return {
      ...data,
      data: Array.isArray(data.data) ? data.data : [],
      show_header: data.show_header !== false,
      show_footer: data.show_footer !== false,
      seo: data.seo && typeof data.seo === "object" ? data.seo : null,
    }
  } catch {
    return null
  }
}
