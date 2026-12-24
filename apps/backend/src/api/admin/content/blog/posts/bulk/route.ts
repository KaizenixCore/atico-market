import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../../modules/content"
import { blogInvalidationTags } from "../../../../../../modules/content/blog-utils"
import { notifyStoreContentInvalidation } from "../../../../../../modules/content/revalidate"
import { hardDeleteBlogPostRows } from "../../../../../../modules/content/blog-trash"

/**
 * POST /admin/content/blog/posts/bulk  →  { ids: string[], action }
 *
 * G48-4 — one bulk endpoint for the five list operations (mirrors the pages
 * bulk routes' per-id `{ success, failed[] }` contract):
 *   publish   → publish the current draft (draft_data → published_data)
 *   draft     → move back to draft (status only; published_data is kept)
 *   delete    → SOFT delete (deleted_at) → «حذف‌شده‌ها»
 *   restore   → deleted_at = NULL (trash only)
 *   permanent → HARD delete, ONLY for rows that already have deleted_at
 *               (server-side guard, same as the G34 brands purge)
 *
 * Every action ends by invalidating the blog tags (archive, single post,
 * categories and the homepage section) so the live site reflects it at once.
 */
type BulkAction = "publish" | "draft" | "delete" | "restore" | "permanent"

const ACTIONS: BulkAction[] = ["publish", "draft", "delete", "restore", "permanent"]

export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as Record<string, unknown>

  const ids = Array.isArray(body.ids)
    ? body.ids.filter((id): id is string => typeof id === "string" && id.length > 0)
    : []
  const action = typeof body.action === "string" ? (body.action as BulkAction) : null

  if (ids.length === 0) {
    return res.status(400).json({ message: "هیچ پستی انتخاب نشده است." })
  }
  if (!action || !ACTIONS.includes(action)) {
    return res.status(400).json({ message: `action باید یکی از ${ACTIONS.join("، ")} باشد.` })
  }

  let success = 0
  const failed: Array<{ id: string; error: string }> = []
  const slugs: string[] = []

  // Permanent delete is a single guarded statement (DB refuses live rows).
  if (action === "permanent") {
    const removed = await hardDeleteBlogPostRows(ids)
    await notifyStoreContentInvalidation(blogInvalidationTags())
    return res.json({ action, success: removed, failed: [], requested: ids.length })
  }

  for (const id of ids) {
    try {
      if (action === "restore") {
        const row = await content.getBlogPostIncludingDeleted(id)
        if (!row) throw new Error("پست یافت نشد.")
        if (row.deleted_at === null) throw new Error("این پست در حالت حذف‌شده نیست.")
        await content.restoreBlogPost(id)
        if (row.slug) slugs.push(row.slug)
      } else {
        // Live rows only for publish/draft/delete (deleted posts are invisible here).
        const row = await content.getBlogPost(id)
        if (!row) throw new Error("پست یافت نشد.")

        if (action === "publish") {
          await content.publishBlogPost(id)
        } else if (action === "draft") {
          await content.updateBlogPost(id, { status: "draft" })
        } else {
          await content.deleteBlogPost(id)
        }
        if (row.slug) slugs.push(row.slug)
      }
      success++
    } catch (err) {
      failed.push({ id, error: err instanceof Error ? err.message : "خطا در اجرای عملیات" })
    }
  }

  await notifyStoreContentInvalidation(blogInvalidationTags(slugs))
  res.json({ action, success, failed, requested: ids.length })
}