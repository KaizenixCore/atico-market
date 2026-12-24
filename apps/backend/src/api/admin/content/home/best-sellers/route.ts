import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import { resolveBestSellers, type BestSellersBlock } from "@atico/content-core"

const KEY = "best_sellers"

/**
 * GET  /admin/content/home/best-sellers  → current draft + published settings
 * PUT  /admin/content/home/best-sellers  → save draft OR publish
 *
 * Admin manages SETTINGS ONLY (title/subtitle/cta/max_items/window/category tab
 * order). No product picker — the ranking is automatic (see best-sellers-ranking).
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const section = await content.getSection(KEY)

  res.json({
    key: KEY,
    status: section?.status || "draft",
    published_at: section?.published_at || null,
    draft: section?.draft_data
      ? resolveBestSellers(section.draft_data)
      : section?.published_data
        ? resolveBestSellers(section.published_data)
        : resolveBestSellers(null),
    published: section?.published_data ? resolveBestSellers(section.published_data) : null,
  })
}

export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as { draft?: unknown; publish?: boolean }
  const finalDraft = resolveBestSellers(body.draft as BestSellersBlock | undefined)

  if (body.publish) {
    const updated = await content.upsertSection(KEY, {
      title: "پرفروش‌ترین‌های آتیکو",
      status: "published",
      draft_data: finalDraft as unknown as Record<string, unknown>,
      published_data: finalDraft as unknown as Record<string, unknown>,
      published_at: new Date(),
    })
    await notifyStoreContentInvalidation()
    return res.json({ key: KEY, status: updated.status, published_at: updated.published_at })
  }

  const updated = await content.upsertSection(KEY, {
    title: "پرفروش‌ترین‌های آتیکو",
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