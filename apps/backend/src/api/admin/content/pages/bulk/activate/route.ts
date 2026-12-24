import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../../modules/content"
import { notifyStoreContentInvalidation } from "../../../../../../modules/content/revalidate"

/**
 * POST /admin/content/pages/bulk/activate — promote the CURRENT draft of
 * each id to published (copy draft→published, stamp published_at). Mirrors
 * the admin Categories bulk pattern: loop over ids, per-id failure capture,
 * returns { success, failed:[{id,error}] }.
 */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as { ids?: unknown }

  if (
    !Array.isArray(body.ids) ||
    body.ids.length === 0 ||
    !body.ids.every((x) => typeof x === "string")
  ) {
    return res.status(400).json({ message: "آرایه‌ی ids (از رشته‌ها) الزامی است." })
  }
  const ids: string[] = body.ids

  const result = await content.bulkActivatePages(ids)

  // Invalidate the storefront cache for every page that now has a live URL.
  const tags: string[] = []
  for (const id of ids) {
    const page = await content.getPage(id)
    if (page?.slug) tags.push(`page:${page.slug}`)
  }
  await notifyStoreContentInvalidation(tags)

  res.json(result)
}