import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import {
  publishedNowFilter,
  serializePublicBlogPost,
} from "../../../../../modules/content/blog-utils"

const RELATED_LIMIT = 3

/**
 * GET /store/blog/posts/:slug — public, same middleware/publishable key as
 * /store/content/pages/:slug.
 *
 * SECURITY/PRIVACY contract (identical to Pages):
 *   - returns ONLY `published_data` as `content` — never draft_data;
 *   - 404 (not 200-with-empty) when the post is missing, still a draft,
 *     unpublished, soft-deleted, or scheduled for the future. The db re-query
 *     with `publishedNowFilter()` makes the published_at <= now() check a SQL
 *     condition rather than an app-level comparison.
 *
 * Response: { post, related: [...] } — 3 related posts (same category first,
 * newest first, then the newest posts from other categories as filler).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const slug = ((req.params as any).slug as string) || ""
  if (!slug) {
    return res.status(400).json({ message: "slug الزامی است." })
  }

  const row = await content.getBlogPostBySlug(slug)
  if (!row) {
    return res.status(404).json({ message: "مقاله یافت نشد." })
  }

  // DB-side published window re-check (status + published_at <= now()).
  const [live] = await content.listBlogPosts(
    { id: row.id, ...publishedNowFilter() },
    { take: 1 }
  )
  if (!live) {
    return res.status(404).json({ message: "مقاله یافت نشد." })
  }

  const related: Array<Record<string, unknown>> = []
  const seen = new Set<string>([row.id])

  // Pass 1 — same category, newest first.
  if (live.category_id) {
    const [sameCategory] = await content.listAndCountBlogPosts(
      {
        ...publishedNowFilter(),
        category_id: live.category_id,
        id: { $ne: live.id },
      },
      { take: RELATED_LIMIT, order: { published_at: "DESC" } }
    )
    for (const item of sameCategory || []) {
      if (related.length >= RELATED_LIMIT) break
      if (seen.has(item.id)) continue
      seen.add(item.id)
      related.push(serializePublicBlogPost(item))
    }
  }

  // Pass 2 — fill the remainder with the newest posts from other categories.
  if (related.length < RELATED_LIMIT) {
    const [latest] = await content.listAndCountBlogPosts(
      { ...publishedNowFilter(), id: { $ne: live.id } },
      { take: RELATED_LIMIT + seen.size, order: { published_at: "DESC" } }
    )
    for (const item of latest || []) {
      if (related.length >= RELATED_LIMIT) break
      if (seen.has(item.id)) continue
      seen.add(item.id)
      related.push(serializePublicBlogPost(item))
    }
  }

  res.json({
    post: serializePublicBlogPost(live),
    related,
  })
}
