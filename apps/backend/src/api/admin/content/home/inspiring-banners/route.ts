import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import {
  resolveInspiringBanners,
  validateInspiringBanners,
  type InspiringBannersBlock,
} from "@atico/content-core"
import { normalizeContentMedia } from "../../../../../modules/content/media-normalizer"

const KEY = "inspiring_banners"

/**
 * GET  /admin/content/home/inspiring-banners  → current draft + published
 * PUT  /admin/content/home/inspiring-banners  → save draft OR publish
 *
 * Same draft/publish gating as hero/categories/amazing-offers. Publishing
 * copies draft_data → published_data; saving only touches draft. The resolver
 * aligns invalid/partial payloads (including the R6-D1 nested-default trap).
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const section = await content.getSection(KEY)

  res.json({
    key: KEY,
    status: section?.status || "draft",
    published_at: section?.published_at || null,
    draft: section?.draft_data
      ? normalizeContentMedia(resolveInspiringBanners(section.draft_data))
      : section?.published_data
        ? normalizeContentMedia(resolveInspiringBanners(section.published_data))
        : normalizeContentMedia(resolveInspiringBanners(null)),
    published: section?.published_data
      ? normalizeContentMedia(resolveInspiringBanners(section.published_data))
      : null,
  })
}

export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as {
    draft?: unknown
    publish?: boolean
  }

  // G14 — STRICT validation on the write path. Previously an item that failed
  // validation (e.g. the deprecated `cta.label: ""` the admin sends for a newly
  // added banner) was dropped silently by the tolerant resolver: the request
  // answered 200 «ذخیره شد» while the DB kept the old item count, so the 3rd
  // banner vanished on refresh. Now the reasons are returned to the user.
  const validation = validateInspiringBanners(body.draft)
  if (!validation.ok) {
    return res.status(400).json({
      message: `بنر ذخیره نشد — ${validation.issues.join("؛ ")}`,
      issues: validation.issues,
    })
  }

  const finalDraft = validation.block as unknown as InspiringBannersBlock

  // G13 — count guard: 1..3 banners. Was an exact-2 guard (R8) which made a
  // third banner impossible to save or publish; the section now supports a
  // 3-up desktop grid, and the storefront degrades to 2-up/1-up when fewer
  // items are active. Zero items or more than three is still rejected with 400.
  if (finalDraft.items.length < 1 || finalDraft.items.length > 3) {
    return res.status(400).json({
      message: `تعداد بنرها باید بین ۱ تا ۳ باشد — تعداد موارد ارسالی: ${finalDraft.items.length}`,
    })
  }

  if (body.publish) {
    const updated = await content.upsertSection(KEY, {
      title: "بنرهای الهام‌بخش",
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
    title: "بنرهای الهام‌بخش",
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