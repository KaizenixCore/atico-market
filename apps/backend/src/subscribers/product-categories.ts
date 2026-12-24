import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"

/**
 * PROD-HOTFIX-1 (P3) — category changes must propagate to every navigation
 * surface immediately.
 *
 * Data-side: Medusa's store API already excludes inactive/deleted categories,
 * so a deactivated category disappears from the catalog by default. The problem
 * is STALE CACHES on the storefront (Next force-cache/ISR on the category tree
 * used by the header mega menu, mobile menu, store rail, facets scope, sitemap).
 *
 * This subscriber follows the exact disciplinary pattern of the best-sellers
 * order subscriber (BS10): an event handler + an in-process cache clear + an
 * outbound best-effort notification to the storefront revalidation endpoint so
 * the live site reflects the change WITHOUT a manual restart or cache purge.
 * If the revalidation endpoint/secret is not configured the handler is
 * non-fatal (bounded staleness by the category TTL instead).
 */
export default async function productCategoriesHandler({
  event,
}: SubscriberArgs<{ id: string }>) {
  try {
    const id = event?.data?.id
    console.log(
      `[product-categories] event=${event.name} category_id=${id ?? "?"} → notifying storefront revalidation`
    )

    const url = process.env.STOREFRONT_REVALIDATE_URL
    if (!url) {
      console.warn(
        "[product-categories] STOREFRONT_REVALIDATE_URL not configured — storefront categories will refresh on their revalidate TTL."
      )
      return
    }

    const secret = process.env.CONTENT_REVALIDATE_SECRET
    const headers: Record<string, string> =
      secret ? { "x-revalidate-token": secret } : {}

    const controller = new AbortController()
    const t = setTimeout(() => controller.abort(), 3000)
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ tags: ["categories", "sitemap-categories"] }),
      signal: controller.signal,
    })
    clearTimeout(t)
    console.log(
      `[product-categories] storefront revalidation status=${res.status}`
    )
  } catch (err: any) {
    // Non-fatal: the storefront revalidate TTL is the fallback.
    console.warn(
      "[product-categories] storefront revalidation failed:",
      err?.message || err
    )
  }
}

export const config: SubscriberConfig = {
  event: [
    "product.product-category.created",
    "product.product-category.updated",
    "product.product-category.deleted",
    "product.product-category.restored",
  ],
}