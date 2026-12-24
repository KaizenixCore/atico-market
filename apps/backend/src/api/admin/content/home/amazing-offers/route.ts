import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import {
  resolveAmazingOffers,
  type AmazingOffersBlock,
} from "@atico/content-core"
import { normalizeContentMedia } from "../../../../../modules/content/media-normalizer"

const KEY = "amazing_offers"

/**
 * GET  /admin/content/home/amazing-offers   → current draft + published
 * PUT  /admin/content/home/amazing-offers   → save draft OR publish
 *
 * S4 — Amazing Offers via the reusable section template. Same draft/publish
 * gating as hero/categories: publishing copies draft_data → published_data,
 * saving only touches draft.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const section = await content.getSection(KEY)

  res.json({
    key: KEY,
    status: section?.status || "draft",
    published_at: section?.published_at || null,
    draft: section?.draft_data
      ? normalizeContentMedia(resolveAmazingOffers(section.draft_data))
      : section?.published_data
        ? normalizeContentMedia(resolveAmazingOffers(section.published_data))
        : normalizeContentMedia(resolveAmazingOffers(null)),
    published: section?.published_data ? normalizeContentMedia(resolveAmazingOffers(section.published_data)) : null,
  })
}

export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as {
    draft?: unknown
    publish?: boolean
  }

  const finalDraft = resolveAmazingOffers(body.draft as AmazingOffersBlock | undefined) as unknown as AmazingOffersBlock

  if (body.publish) {
    const updated = await content.upsertSection(KEY, {
      title: "پیشنهادهای شگفت‌انگیز",
      status: "published",
      draft_data: finalDraft as unknown as Record<string, unknown>,
      published_data: finalDraft as unknown as Record<string, unknown>,
      published_at: new Date(),
    })
    await notifyStoreContentInvalidation()
    return res.json({ key: KEY, status: updated.status, published_at: updated.published_at })
  }

  // Save draft only
  const updated = await content.upsertSection(KEY, {
    title: "پیشنهادهای شگفت‌انگیز",
    status: "draft",
    draft_data: finalDraft as unknown as Record<string, unknown>,
  })

  return res.json({ key: KEY, status: updated.status, draft: finalDraft })
}

/** E4 — best-effort invalidation of the storefront cache (same as hero). */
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