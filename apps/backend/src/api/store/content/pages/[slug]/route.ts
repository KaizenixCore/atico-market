import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"

/**
 * GET /store/content/pages/:slug — public, publishable-api-key route.
 *
 * SECURITY/PRIVACY contract (non-negotiable):
 *   - returns ONLY `published_data` — NEVER draft_data
 *   - 404 (not 200-with-empty) when the page is missing OR its status is not
 *     exactly "published"; drafts/unpublished pages are indistinguishable
 *     from a missing page to the outside world.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const slug = (req.params as any).slug as string
  if (!slug) {
    return res.status(400).json({ message: "slug الزامی است." })
  }

  const page = await content.getPageBySlug(slug)
  if (!page || page.status !== "published") {
    return res.status(404).json({ message: "صفحه یافت نشد." })
  }

  res.json({
    id: page.id,
    title: page.title,
    slug: page.slug,
    data: Array.isArray(page.published_data) ? page.published_data : page.published_data || [],
    show_header: page.show_header ?? true,
    show_footer: page.show_footer ?? true,
    seo: page.seo || null,
    published_at: page.published_at || null,
  })
}