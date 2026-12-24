import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../../modules/content"
import {
  serializeBlogCategory,
  readCategoryColumns,
  isValidSlug,
  isReservedSlug,
  isUniqueViolation,
  blogInvalidationTags,
} from "../../../../../../modules/content/blog-utils"
import { notifyStoreContentInvalidation } from "../../../../../../modules/content/revalidate"

const NOT_FOUND_MSG = "دسته یافت نشد."
const CATEGORY_EXISTS_MSG = "دسته‌ای با این slug قبلاً ساخته شده است."
const CATEGORY_RESERVED_MSG = "این slug رزرو شده است؛ از نام دیگری استفاده کنید."
const INVALID_SLUG_MSG = "slug فقط می‌تواند شامل حروف انگلیسی کوچک و خط تیره (-) باشد."

/** GET /admin/content/blog/categories/:id → single category (auth). */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const category = await content.getBlogCategory(req.params.id as string)
  if (!category) {
    return res.status(404).json({ message: NOT_FOUND_MSG })
  }
  res.json({ category: serializeBlogCategory(category) })
}

/**
 * PUT /admin/content/blog/categories/:id → update (auth)
 * Body: any subset of { title, slug, description, sortOrder }
 */
export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const id = req.params.id as string
  const body = (req.body || {}) as Record<string, any>

  const existing = await content.getBlogCategory(id)
  if (!existing) {
    return res.status(404).json({ message: NOT_FOUND_MSG })
  }

  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return res.status(400).json({ message: "عنوان دسته الزامی است." })
    }
  }

  let nextSlug: string | undefined
  if (body.slug !== undefined) {
    const slug = typeof body.slug === "string" ? body.slug.trim() : ""
    if (!isValidSlug(slug)) {
      return res.status(400).json({ message: INVALID_SLUG_MSG })
    }
    if (isReservedSlug(slug)) {
      return res.status(409).json({ message: CATEGORY_RESERVED_MSG })
    }
    if (slug !== existing.slug) {
      const clash = await content.getBlogCategoryBySlug(slug)
      if (clash) {
        return res.status(409).json({ message: CATEGORY_EXISTS_MSG })
      }
    }
    nextSlug = slug
  }

  const patch = readCategoryColumns(body)
  if (nextSlug !== undefined) patch.slug = nextSlug

  let updated
  try {
    updated = await content.updateBlogCategory(id, patch)
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: CATEGORY_EXISTS_MSG })
    }
    throw err
  }

  await notifyStoreContentInvalidation(blogInvalidationTags())
  res.json({ category: serializeBlogCategory(updated) })
}

/**
 * DELETE /admin/content/blog/categories/:id → soft delete (auth).
 * Posts keep their (now dangling) category_id and are treated as uncategorized
 * by the storefront — no post is ever deleted by this action.
 */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const id = req.params.id as string

  const category = await content.getBlogCategory(id)
  if (!category) {
    return res.status(404).json({ message: NOT_FOUND_MSG })
  }

  await content.deleteBlogCategory(id)
  await notifyStoreContentInvalidation(blogInvalidationTags())
  res.json({ id, deleted: true })
}
