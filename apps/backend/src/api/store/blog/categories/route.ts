import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../modules/content"
import { serializeBlogCategory } from "../../../../modules/content/blog-utils"

/**
 * GET /store/blog/categories → blog categories with their published-post count
 * (public; same middleware/publishable key as /store/content/pages).
 *
 * Ordered by the admin-controlled `sort_order`. `post_count` counts only posts
 * that are currently live (status = published AND published_at <= now()), so a
 * chip can never advertise posts the visitor cannot open.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any

  const [rows] = await content.listAndCountBlogCategories(
    {},
    { take: 200, order: { sort_order: "ASC", created_at: "ASC" } }
  )

  const categories: Array<Record<string, unknown>> = []
  for (const row of rows || []) {
    const postCount = await content.countPublishedPostsByCategory(row.id)
    categories.push({ ...serializeBlogCategory(row), post_count: postCount })
  }

  res.json({ categories, count: categories.length })
}
