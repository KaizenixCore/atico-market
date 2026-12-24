import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import {
  serializeBlogCategory,
  readCategoryColumns,
  blogSlugify,
  isValidSlug,
  isReservedSlug,
  isUniqueViolation,
  blogInvalidationTags,
} from "../../../../../modules/content/blog-utils"
import { notifyStoreContentInvalidation } from "../../../../../modules/content/revalidate"

const CATEGORY_EXISTS_MSG = "دسته‌ای با این slug قبلاً ساخته شده است."
const CATEGORY_RESERVED_MSG = "این slug رزرو شده است؛ از نام دیگری استفاده کنید."
const INVALID_SLUG_MSG = "slug فقط می‌تواند شامل حروف انگلیسی کوچک و خط تیره (-) باشد."

/**
 * GET /admin/content/blog/categories → all categories + per-category post counts
 * (auth). Ordered by the admin-controlled `sort_order`, then creation time.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any

  const [rows] = await content.listAndCountBlogCategories(
    {},
    { take: 200, order: { sort_order: "ASC", created_at: "ASC" } }
  )

  const categories: Array<Record<string, unknown>> = []
  for (const row of rows || []) {
    const [, total] = await content.listAndCountBlogPosts({ category_id: row.id }, { take: 1 })
    const [, published] = await content.listAndCountBlogPosts(
      { category_id: row.id, status: "published", published_at: { $lte: new Date() } },
      { take: 1 }
    )
    categories.push({
      ...serializeBlogCategory(row),
      post_count: total,
      published_count: published,
    })
  }

  res.json({ categories, count: categories.length })
}

/**
 * POST /admin/content/blog/categories → create (auth)
 * Body: { title (required), slug?, description?, sortOrder? }
 */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as Record<string, any>

  const title = typeof body.title === "string" ? body.title.trim() : ""
  if (!title) {
    return res.status(400).json({ message: "عنوان دسته الزامی است." })
  }

  const explicitSlug =
    typeof body.slug === "string" && body.slug.trim() ? body.slug.trim() : ""
  const slug = explicitSlug || blogSlugify(title)
  if (!isValidSlug(slug)) {
    return res.status(400).json({ message: INVALID_SLUG_MSG })
  }
  if (isReservedSlug(slug)) {
    return res.status(409).json({ message: CATEGORY_RESERVED_MSG })
  }

  const existing = await content.getBlogCategoryBySlug(slug)
  if (existing) {
    return res.status(409).json({ message: CATEGORY_EXISTS_MSG })
  }

  try {
    const created = await content.createBlogCategory({
      ...readCategoryColumns({ ...body, title }),
      slug,
    })
    await notifyStoreContentInvalidation(blogInvalidationTags())
    return res.status(201).json({ category: serializeBlogCategory(created) })
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: CATEGORY_EXISTS_MSG })
    }
    console.error(
      "[admin/content/blog/categories POST error]",
      err instanceof Error ? (err as any).stack || err.message : err
    )
    return res.status(500).json({ message: "خطا در ایجاد دسته." })
  }
}
