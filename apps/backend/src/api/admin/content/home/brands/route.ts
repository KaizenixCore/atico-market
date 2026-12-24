import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import { resolveBrands, type BrandsBlock } from "@atico/content-core"

const KEY = "brands"
const DEFAULT_TITLE = "برندهایی که به آن‌ها اعتماد داریم"

/**
 * GET /admin/content/home/brands → current draft + published settings
 * PUT /admin/content/home/brands → save draft OR publish (auth required)
 *
 * G45 — settings-only EXACTLY like new-arrivals: { title, mode, brand_ids,
 * max_items, is_enabled }. Nothing about individual brands is snapshotted here
 * (a stored copy would go stale as soon as a brand is renamed/deactivated);
 * the live join happens in GET /store/content/home. Publish is therefore always
 * allowed — the storefront hides the whole section when the resolved list is
 * empty, so there is no validation gate like the card-based sections have.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const section = await content.getSection(KEY)

  const draft = section?.draft_data
    ? resolveBrands(section.draft_data)
    : section?.published_data
      ? resolveBrands(section.published_data)
      : resolveBrands(null)
  const published = section?.published_data ? resolveBrands(section.published_data) : null

  res.json({
    key: KEY,
    status: section?.status || "draft",
    published_at: section?.published_at || null,
    draft,
    published,
  })
}

export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as { draft?: unknown; publish?: boolean }
  const finalDraft: BrandsBlock = resolveBrands(body.draft as BrandsBlock | undefined)

  if (body.publish) {
    const updated = await content.upsertSection(KEY, {
      title: DEFAULT_TITLE,
      status: "published",
      draft_data: finalDraft as unknown as Record<string, unknown>,
      published_data: finalDraft as unknown as Record<string, unknown>,
      published_at: new Date(),
    })
    await notifyStoreContentInvalidation()
    return res.json({
      key: KEY,
      status: updated.status,
      published_at: updated.published_at,
      draft: finalDraft,
      published: finalDraft,
    })
  }

  const updated = await content.upsertSection(KEY, {
    title: DEFAULT_TITLE,
    status: "draft",
    draft_data: finalDraft as unknown as Record<string, unknown>,
  })

  return res.json({ key: KEY, status: updated.status, draft: finalDraft, published: null })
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
