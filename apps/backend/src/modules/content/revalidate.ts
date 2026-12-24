/**
 * Shared storefront-cache invalidation for the Pages module.
 *
 * Same semantics as the per-route `notifyStoreContentInvalidation` helpers in
 * the homepage section routes (POST to STOREFRONT_REVALIDATE_URL guarded by
 * CONTENT_REVALIDATE_SECRET, 3s timeout, never throws), extended with an
 * optional `tags` list so a publish/delete can invalidate exactly
 * `page:<slug>` on the storefront. When tags is empty no body is sent and the
 * storefront revalidate route falls back to its default tag set.
 */
export async function notifyStoreContentInvalidation(tags: string[] = []): Promise<void> {
  const url = process.env.STOREFRONT_REVALIDATE_URL
  if (!url) return
  try {
    const headers: Record<string, string> = {}
    const secret = process.env.CONTENT_REVALIDATE_SECRET
    if (secret) headers["x-revalidate-token"] = secret

    const controller = new AbortController()
    const t = setTimeout(() => controller.abort(), 3000)
    await fetch(url, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: tags.length > 0 ? JSON.stringify({ tags }) : undefined,
    })
    clearTimeout(t)
  } catch {
    // Non-fatal: the 60s ISR TTL will refresh shortly.
  }
}