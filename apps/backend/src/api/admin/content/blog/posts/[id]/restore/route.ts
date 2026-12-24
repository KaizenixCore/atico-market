import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../../../modules/content"
import { blogInvalidationTags, serializeBlogPost } from "../../../../../../../modules/content/blog-utils"
import { notifyStoreContentInvalidation } from "../../../../../../../modules/content/revalidate"

/**
 * POST /admin/content/blog/posts/:id/restore
 *
 * G48-4 — inverse of the soft delete (deleted_at = NULL), mirroring
 * POST /admin/brands/:id/restore (G34):
 *   - 404 when the id is unknown (checked WITH deleted rows),
 *   - 400 when the row is live (restoring a live post is a no-op mistake),
 *   - only `deleted_at` is touched.
 * The storefront tags are invalidated so the post comes back immediately.
 */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const id = req.params.id as string

  const row = await content.getBlogPostIncludingDeleted(id)
  if (!row) {
    return res.status(404).json({ message: "پست یافت نشد." })
  }
  if (row.deleted_at === null) {
    return res.status(400).json({ message: "این پست در حالت حذف‌شده نیست." })
  }

  await content.restoreBlogPost(id)
  await notifyStoreContentInvalidation(blogInvalidationTags([row.slug]))

  const restored = await content.getBlogPost(id)
  res.json({ id, restored: true, post: serializeBlogPost(restored || row) })
}