import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../../modules/content"
import { notifyStoreContentInvalidation } from "../../../../../../modules/content/revalidate"

/**
 * POST /admin/content/pages/bulk/deactivate — set status=unpublished for
 * each id (draft + published_data are kept; a later activate re-promotes the
 * same live body). Loop + per-id failure capture, Categories-style result.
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

  const result = await content.bulkDeactivatePages(ids)

  // A deactivated page must disappear from the live site → invalidate its tag.
  const tags: string[] = []
  for (const id of ids) {
    const page = await content.getPage(id)
    if (page?.slug) tags.push(`page:${page.slug}`)
  }
  await notifyStoreContentInvalidation(tags)

  res.json(result)
}