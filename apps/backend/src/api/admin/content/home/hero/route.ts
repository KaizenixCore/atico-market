import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import {
  resolveHero,
  type HeroBlock,
} from "@atico/content-core"
import { normalizeContentMedia } from "../../../../../modules/content/media-normalizer"

const KEY = "hero"

/**
 * GET  /admin/content/home/hero   → current draft + published hero (auth required)
 * PUT  /admin/content/home/hero   → save draft OR publish (auth required)
 *
 * D1: Publishing copies draft_data → published_data. Saving only touches draft,
 * so the live site never changes until Publish.
 * F8.5: empty/invalid data resolves to the canonical default (shared resolver),
 * so the admin editing form is never blanked/empty on first open.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const section = await content.getSection(KEY)

  res.json({
    key: KEY,
    status: section?.status || "draft",
    published_at: section?.published_at || null,
    // Always a usable hero; never an empty-slices object.
    draft: section?.draft_data ? normalizeContentMedia(resolveHero(section.draft_data)) : section?.published_data ? normalizeContentMedia(resolveHero(section.published_data)) : normalizeContentMedia(resolveHero(null)),
    published: section?.published_data ? normalizeContentMedia(resolveHero(section.published_data)) : null,
  })
}

export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as {
    draft?: unknown
    publish?: boolean
  }

  const rawDraft = (body.draft as HeroBlock | undefined) ?? resolveHero(null)

  // F8.2 — server-side anti-disaster guard: never allow publishing an empty hero.
  // Check the RAW slides (before resolveHero normalization) so an explicit
  // empty array is rejected rather than silently replaced by the default.
  const rawSlides = Array.isArray((body.draft as any)?.slides)
    ? (body.draft as any).slides.length
    : null
  if (body.publish && rawSlides === 0) {
    return res.status(400).json({
      message: "انتشار با صفر اسلاید مجاز نیست؛ حداقل یک اسلاید لازم است.",
    })
  }

  const parsedDraft = resolveHero(rawDraft)

  // ۹-الف-۳ — normalize-on-write: هرگز URL localhost/نسبی در DB ذخیره نشود.
  // شرایط: فقط localhost/127.0.0.0/نسبی → public · idempotent · بدون throw (UTR بازگردد)
  const finalDraft = normalizeContentMedia(parsedDraft) as unknown as HeroBlock

  if (body.publish) {
    const updated = await content.upsertSection(KEY, {
      title: "اسلایدر Hero",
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
    title: "اسلایدر Hero",
    status: "draft",
    draft_data: finalDraft as unknown as Record<string, unknown>,
  })

  return res.json({ key: KEY, status: updated.status, draft: finalDraft })
}

/**
 * E4 — best-effort invalidation of the storefront cache. Uses the on-demand
 * revalidate route on the storefront if STOREFRONT_REVALIDATE_URL is configured;
 * otherwise relies on the TTL (revalidate: 60) and no error is thrown.
 */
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