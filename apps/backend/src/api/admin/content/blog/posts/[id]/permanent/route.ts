import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../../../modules/content"
import { blogInvalidationTags } from "../../../../../../../modules/content/blog-utils"
import { notifyStoreContentInvalidation } from "../../../../../../../modules/content/revalidate"
import { hardDeleteBlogPostRow } from "../../../../../../../modules/content/blog-trash"

/**
 * DELETE /admin/content/blog/posts/:id/permanent
 *
 * G48-4 — irreversible HARD delete, allowed ONLY for a post that is ALREADY
 * soft-deleted («حذف‌شده‌ها» tab), exactly like DELETE /admin/brands/:id/permanent:
 *   - 404 unknown id (checked WITH deleted rows),
 *   - 400 when the post is live — a live post can never be purged straight from
 *     the active tab,
 *   - the DELETE statement itself carries `AND deleted_at IS NOT NULL`, so the
 *     rule also holds at the DB level.
 */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const id = req.params.id as string

  const row = await content.getBlogPostIncludingDeleted(id)
  if (!row) {
    return res.status(404).json({ message: "پست یافت نشد." })
  }
  if (row.deleted_at === null) {
    return res.status(400).json({
      type: "not_soft_deleted",
      message:
        "حذف دائمی فقط برای پست‌های «حذف‌شده» ممکن است. ابتدا پست را حذف کنید تا به تب حذف‌شده‌ها برود.",
    })
  }

  const removed = await hardDeleteBlogPostRow(id)
  if (!removed) {
    return res.status(404).json({ message: "پست یافت نشد." })
  }

  await notifyStoreContentInvalidation(blogInvalidationTags([row.slug]))
  res.json({ id, title: row.title, permanent: true })
}