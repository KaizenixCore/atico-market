import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../../modules/content"
import { notifyStoreContentInvalidation } from "../../../../../../modules/content/revalidate"

/**
 * POST /admin/content/pages/bulk/delete — soft-delete many pages.
 * Slug tags are captured BEFORE deletion so the storefront cache is
 * invalidated even though the rows disappear.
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

  // Capture slugs while the rows still exist (invalidation needs them).
  const tags: string[] = []
  for (const id of ids) {
    const page = await content.getPage(id)
    if (page?.slug) tags.push(`page:${page.slug}`)
  }

  const result = await content.bulkDeletePages(ids)
  await notifyStoreContentInvalidation(tags)

  res.json(result)
}