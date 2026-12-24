import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import {
  POST_STATUSES,
  serializeBlogPost,
  blogSlugify,
  readPostColumns,
  computeReadingTime,
  isValidSlug,
  isReservedSlug,
  isUniqueViolation,
  isValidPostStatus,
  parseDateInput,
  blogInvalidationTags,
} from "../../../../../modules/content/blog-utils"
import { assertDraftBlocks } from "../../../../../modules/content/pages-utils"
import { notifyStoreContentInvalidation } from "../../../../../modules/content/revalidate"
import {
  compileReactComponentBlocks,
  ReactBlockCompileError,
} from "../../../../../modules/content/react-block-compiler"

const POST_EXISTS_MSG = "پستی با این slug قبلاً ساخته شده است."
const POST_RESERVED_MSG = "این slug رزرو شده است؛ از نام دیگری استفاده کنید."
const INVALID_SLUG_MSG = "slug فقط می‌تواند شامل حروف انگلیسی کوچک و خط تیره (-) باشد."

/**
 * GET  /admin/content/blog/posts?q=&status=&category_id=&page=&limit=  → list (auth)
 *
 * Same contract as /admin/content/pages: `q` searches title + slug (both
 * `searchable()`), `status` filters draft/published/unpublished, soft-deleted
 * rows are excluded by Medusa's default filter.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const q = (req.query.q as string) || ""
  const status = (req.query.status as string) || ""
  const categoryId = (req.query.category_id as string) || ""
  // G48-4 — `?only_deleted=true` powers the «حذف‌شده‌ها» tab (withDeleted + a
  // deleted_at filter, exactly like the G34 brands list).
  const onlyDeleted = req.query.only_deleted === "true"
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  const skip = (page - 1) * limit

  const filters: Record<string, unknown> = {}
  if (status && POST_STATUSES.includes(status)) filters.status = status
  if (categoryId) filters.category_id = categoryId
  // G48-4 — explicit title/slug search. The framework's `q` free-text filter can
  // silently return zero for columns without an FTS index, so we use the plain
  // supported `$or` + `$ilike` operators instead (ILIKE across the two titles).
  if (q) {
    filters.$or = [
      { title: { $ilike: `%${q}%` } },
      { slug: { $ilike: `%${q}%` } },
    ]
  }

  const [rows, count] = onlyDeleted
    ? await content.listDeletedBlogPosts(filters, {
        take: limit,
        skip,
        order: { deleted_at: "DESC" },
      })
    : await content.listAndCountBlogPosts(filters, {
        take: limit,
        skip,
        order: { updated_at: "DESC" },
      })

  // Tab badge count — always returned so the UI can render «حذف‌شده‌ها (n)».
  const deletedCount = await content.countDeletedBlogPosts()

  res.json({
    posts: (rows || []).map(serializeBlogPost),
    count,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(count / limit)),
    deleted_count: deletedCount,
    only_deleted: onlyDeleted,
  })
}

/**
 * POST /admin/content/blog/posts  → create a post (auth)
 *
 * Body: { title (required), slug?, excerpt?, content? (editor blocks),
 *         coverImage?, coverAlt?, categoryId?, tags?, authorName?,
 *         isFeatured?, seoTitle?, seoDescription?, ogImage?, status?, publish?,
 *         publishAt? (ISO — scheduled publication) }
 *
 * Publish/draft semantics are identical to Pages: the post is ALWAYS created as
 * a draft and promoted through publishBlogPost() (D1) — callers can never write
 * published_data directly. `reading_time` is computed server-side from the
 * blocks, never trusted from the client.
 */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as Record<string, any>

  const title = typeof body.title === "string" ? body.title.trim() : ""
  if (!title) {
    return res.status(400).json({ message: "عنوان پست الزامی است." })
  }

  const rawStatus = typeof body.status === "string" ? body.status : "draft"
  if (!isValidPostStatus(rawStatus)) {
    return res
      .status(400)
      .json({ message: `وضعیت باید یکی از مقادیر ${POST_STATUSES.join("، ")} باشد.` })
  }

  const explicitSlug =
    typeof body.slug === "string" && body.slug.trim() ? body.slug.trim() : ""
  const slug = explicitSlug || blogSlugify(title)
  if (!isValidSlug(slug)) {
    return res.status(400).json({ message: INVALID_SLUG_MSG })
  }
  if (isReservedSlug(slug)) {
    return res.status(409).json({ message: POST_RESERVED_MSG })
  }

  const existing = await content.getBlogPostBySlug(slug)
  if (existing) {
    return res.status(409).json({ message: POST_EXISTS_MSG })
  }

  let blocks: Array<Record<string, unknown>> = []
  if (body.content !== undefined) {
    try {
      blocks = assertDraftBlocks(body.content)
      // Same save-time react_component compile as Pages: a compile error is a
      // 400 and the broken body never reaches the DB.
      blocks = await compileReactComponentBlocks(blocks)
    } catch (err) {
      if (err instanceof ReactBlockCompileError) {
        return res.status(400).json({
          message: err.message,
          compileError: { line: err.line, column: err.column },
        })
      }
      return res.status(400).json({
        message: err instanceof Error ? err.message : "محتوای پست نامعتبر است.",
      })
    }
  }

  const actorId =
    typeof req.auth_context?.actor_id === "string" ? req.auth_context.actor_id : null
  const wantPublish = body.publish === true || rawStatus === "published"
  const scheduledAt = parseDateInput(body.publishAt)

  try {
    const created = await content.createBlogPost({
      ...readPostColumns({ ...body, title }),
      status: "draft", // publish goes through publishBlogPost only (D1)
      draft_data: blocks,
      reading_time: computeReadingTime(blocks),
      created_by: actorId,
    })

    if (wantPublish) {
      const published = await content.publishBlogPost(created.id, scheduledAt)
      await notifyStoreContentInvalidation(blogInvalidationTags([created.slug]))
      return res.status(201).json({ post: serializeBlogPost(published) })
    }

    return res.status(201).json({ post: serializeBlogPost(created) })
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: POST_EXISTS_MSG })
    }
    console.error(
      "[admin/content/blog/posts POST error]",
      err instanceof Error ? (err as any).stack || err.message : err
    )
    return res.status(500).json({ message: "خطا در ایجاد پست." })
  }
}
