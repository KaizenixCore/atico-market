import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import { resolveNewArrivals, type NewArrivalsBlock } from "@atico/content-core"

const KEY = "new_arrivals"
const DEFAULT_TITLE = "تازه‌های آتیکو"

/**
 * GET  /admin/content/home/new-arrivals  → current draft + published settings
 * PUT  /admin/content/home/new-arrivals  → save draft OR publish (auth required)
 *
 * CM3-4 — settings-only (title/CTA/count/enabled) with the same draft/publish
 * state machine as best-sellers/shop-by-room. No product picker: the section
 * is fully automatic (newest products by created_at DESC). Publish is always
 * allowed even with 0 products (the storefront degrades gracefully to an
 * empty state — nothing to validate here, unlike room/category cards).
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const section = await content.getSection(KEY)

  res.json({
    key: KEY,
    status: section?.status || "draft",
    published_at: section?.published_at || null,
    draft: section?.draft_data
      ? resolveNewArrivals(section.draft_data)
      : section?.published_data
        ? resolveNewArrivals(section.published_data)
        : resolveNewArrivals(null),
    published: section?.published_data ? resolveNewArrivals(section.published_data) : null,
  })
}

export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as { draft?: unknown; publish?: boolean }
  const finalDraft = resolveNewArrivals(body.draft as NewArrivalsBlock | undefined)

  if (body.publish) {
    const updated = await content.upsertSection(KEY, {
      title: DEFAULT_TITLE,
      status: "published",
      draft_data: finalDraft as unknown as Record<string, unknown>,
      published_data: finalDraft as unknown as Record<string, unknown>,
      published_at: new Date(),
    })
    await notifyStoreContentInvalidation()
    return res.json({ key: KEY, status: updated.status, published_at: updated.published_at })
  }

  const updated = await content.upsertSection(KEY, {
    title: DEFAULT_TITLE,
    status: "draft",
    draft_data: finalDraft as unknown as Record<string, unknown>,
  })

  return res.json({ key: KEY, status: updated.status, draft: finalDraft })
}

/** E4 — best-effort invalidation of the storefront cache (same as other sections). */
async function notifyStoreContentInvalidation(): Promise<void> {
  const url = process.env.STOREFRONT_REVALIDATE_URL
  if (!url) return
  try {
    const headers: Record<string, string> = {}
    const secret = process.env.CONTENT_REVALIDATE_SECRET
    if (secret) headers["x-revalidate-token"] = secret

    const controller = new AbortController()
    const t = setTimeout(() => controller.abort(), 3000)
    await fetch(url, { method: "POST", headers, signal: controller.signal })
    clearTimeout(t)
  } catch {
    // Non-fatal: TTL cache will refresh shortly.
  }
}