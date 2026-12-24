import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { notifyStoreContentInvalidation } from "../modules/content/revalidate"

/**
 * G36-E (section 0) — product changes must reach the live storefront within
 * seconds, the same discipline the content/pages and the category routes
 * already follow (`notifyStoreContentInvalidation` → POST to
 * STOREFRONT_REVALIDATE_URL → the storefront's /api/revalidate-content).
 *
 * What actually made D2 stale was the nginx api_cache on /store/products
 * (60s TTL — measured 61.8s of staleness); the backend middleware in
 * api/middlewares.ts now declares product responses `Cache-Control: no-store`
 * so nginx never caches them. This subscriber covers the OTHER layers the
 * storefront owns (Next fetch-cache tags, ISR/route segments that tag their
 * product fetches with `products` / `product:<id>`): on every product
 * create/update/delete/restore the storefront revalidates those tags, so any
 * cached product payload is re-fetched immediately.
 *
 * Non-fatal by construction: if STOREFRONT_REVALIDATE_URL is not configured
 * the storefront falls back to its revalidate TTL (bounded staleness).
 */
export default async function productUpdatedHandler({
  event,
}: SubscriberArgs<{ id: string }>) {
  try {
    const id = event?.data?.id
    console.log(
      `[product-updated] event=${event.name} product_id=${id ?? "?"} → notifying storefront revalidation`
    )
    await notifyStoreContentInvalidation(["products", `product:${id ?? "unknown"}`])
  } catch (err: any) {
    // Non-fatal: the storefront revalidate TTL is the fallback.
    console.warn("[product-updated] storefront revalidation failed:", err?.message || err)
  }
}

export const config: SubscriberConfig = {
  event: [
    "product.created",
    "product.updated",
    "product.deleted",
    "product.restored",
  ],
}