import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../modules/content"
import {
  publishedNowFilter,
  serializePublicBlogPost,
} from "../../../../modules/content/blog-utils"

/** Hard ceiling on the in-memory tag-filter window (see note below). */
const TAG_WINDOW = 200

/**
 * GET /store/blog/posts?category=&tag=&q=&sort=newest|oldest&page=&limit=
 * Public route — same publishable-api-key middleware as /store/content/pages.
 *
 * Contract:
 *   - the DB enforces the published window: status = 'published' AND
 *     published_at <= now() (UTC timestamptz comparison, SQL-side) — drafts,
 *     unpublished and scheduled posts can never leak;
 *   - `category` accepts a category SLUG (preferred) or a raw category id;
 *   - `tag` is matched case-insensitively against the jsonb `tags` array. The
 *     jsonb containment is applied over a bounded, DB-ordered window
 *     (TAG_WINDOW) because the generated service filter has no jsonb operator;
 *     pagination/count are then computed on the filtered set;
 *   - response shape: { items, count, page, pages }.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any

  const q = (req.query.q as string) || ""
  const categoryParam = ((req.query.category as string) || "").trim()
  const tag = ((req.query.tag as string) || "").trim().toLowerCase()
  const sort = req.query.sort === "oldest" ? "oldest" : "newest"
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12))

  // Resolve the category filter to an id (slug first, then raw id).
  let categoryId: string | null = null
  if (categoryParam) {
    const bySlug = await content.getBlogCategoryBySlug(categoryParam)
    const category = bySlug || (await content.getBlogCategory(categoryParam))
    if (!category) {
      return res.json({ items: [], count: 0, page, pages: 0 })
    }
    categoryId = category.id
  }

  const filters: Record<string, unknown> = { ...publishedNowFilter() }
  if (categoryId) filters.category_id = categoryId
  // Explicit title/slug match — same rationale as the admin list (the framework
  // `q` free-text filter needs an FTS index this DIY module does not install).
  if (q) {
    filters.$or = [
      { title: { $ilike: `%${q}%` } },
      { slug: { $ilike: `%${q}%` } },
    ]
  }

  const order = { published_at: sort === "oldest" ? "ASC" : "DESC" }

  try {
    const [rows, count] = await content.listAndCountBlogPosts(filters, {
      take: tag ? TAG_WINDOW : limit,
      skip: tag ? 0 : (page - 1) * limit,
      order,
    })

    if (!tag) {
      const items = (rows || []).map(serializePublicBlogPost)
      return res.json({
        items,
        count,
        page,
        pages: Math.max(1, Math.ceil(count / limit)),
      })
    }

    const filtered = (rows || []).filter(
      (row: any) =>
        Array.isArray(row.tags) &&
        row.tags.some((t: unknown) => String(t).toLowerCase() === tag)
    )
    const total = filtered.length
    const start = (page - 1) * limit
    const items = filtered.slice(start, start + limit).map(serializePublicBlogPost)

    return res.json({
      items,
      count: total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
    })
  } catch (err) {
    console.error(
      "[store/blog/posts GET error]",
      err instanceof Error ? (err as any).stack || err.message : err
    )
    return res.status(500).json({ message: "خطا در دریافت پست‌ها." })
  }
}
