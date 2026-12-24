import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import {
  resolveCategories,
  type CategoriesBlock,
} from "@atico/content-core"
import { normalizeContentMedia } from "../../../../../modules/content/media-normalizer"

const KEY = "categories"

/**
 * GET  /admin/content/home/categories  → current draft + published (auth required)
 * PUT  /admin/content/home/categories  → save draft OR publish (auth required)
 *
 * D1: Publish copies draft_data → published_data. Save touches only draft.
 * Owner decision (گام 8): this section publishes INDEPENDENTLY of the Hero —
 * publishing categories never alters hero, and vice versa.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const section = await content.getSection(KEY)

  res.json({
    key: KEY,
    status: section?.status || "draft",
    published_at: section?.published_at || null,
    draft: section?.draft_data
      ? normalizeContentMedia(resolveCategories(section.draft_data))
      : section?.published_data
        ? normalizeContentMedia(resolveCategories(section.published_data))
        : normalizeContentMedia(resolveCategories(null)),
    published: section?.published_data ? normalizeContentMedia(resolveCategories(section.published_data)) : null,
  })
}

export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as {
    draft?: unknown
    publish?: boolean
  }

  const rawItems = Array.isArray((body.draft as any)?.items)
    ? (body.draft as any).items
    : []

  if (body.publish) {
    // گام 8 — anti-disaster guard: never publish with zero active category items.
    const activeCount = rawItems.filter((i: any) => i?.isActive !== false).length
    if (activeCount === 0) {
      return res.status(400).json({
        message: "انتشار با صفر دستهٔ فعال مجاز نیست؛ حداقل یک دستهٔ فعال انتخاب کنید.",
      })
    }
    const parsed = normalizeContentMedia(resolveCategories(body.draft as CategoriesBlock | undefined)) as unknown as CategoriesBlock
    const updated = await content.upsertSection(KEY, {
      title: "دسته‌بندی محصولات",
      status: "published",
      draft_data: parsed as unknown as Record<string, unknown>,
      published_data: parsed as unknown as Record<string, unknown>,
      published_at: new Date(),
    })
    await notifyStoreContentInvalidation()
    return res.json({ key: KEY, status: updated.status, published_at: updated.published_at })
  }

  // Save draft only (live site unchanged)
  const parsed = normalizeContentMedia(resolveCategories(body.draft as CategoriesBlock | undefined)) as unknown as CategoriesBlock
  const updated = await content.upsertSection(KEY, {
    title: "دسته‌بندی محصولات",
    status: "draft",
    draft_data: parsed as unknown as Record<string, unknown>,
  })

  return res.json({ key: KEY, status: updated.status, draft: parsed })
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