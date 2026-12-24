import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../../modules/content"
import {
  POST_STATUSES,
  serializeBlogPost,
  readPostColumns,
  computeReadingTime,
  isValidSlug,
  isReservedSlug,
  isUniqueViolation,
  isValidPostStatus,
  parseDateInput,
  blogInvalidationTags,
} from "../../../../../../modules/content/blog-utils"
import { assertDraftBlocks } from "../../../../../../modules/content/pages-utils"
import { notifyStoreContentInvalidation } from "../../../../../../modules/content/revalidate"
import {
  compileReactComponentBlocks,
  ReactBlockCompileError,
} from "../../../../../../modules/content/react-block-compiler"

const NOT_FOUND_MSG = "پست یافت نشد."
const POST_EXISTS_MSG = "پستی با این slug قبلاً ساخته شده است."
const POST_RESERVED_MSG = "این slug رزرو شده است؛ از نام دیگری استفاده کنید."
const INVALID_SLUG_MSG = "slug فقط می‌تواند شامل حروف انگلیسی کوچک و خط تیره (-) باشد."

/** GET /admin/content/blog/posts/:id → single post (auth). 404 when missing. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const post = await content.getBlogPost(req.params.id as string)
  if (!post) {
    return res.status(404).json({ message: NOT_FOUND_MSG })
  }
  res.json({ post: serializeBlogPost(post) })
}

/**
 * PUT /admin/content/blog/posts/:id → update (auth)
 *
 * Body: any subset of the create payload + { publish?, publishAt? }
 *
 * Security rule (identical to Pages): `published_data` is NEVER writable by
 * callers. Publishing happens ONLY through publishBlogPost(), so a published
 * post keeps serving its old body on the live site until an explicit publish.
 */
export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const id = req.params.id as string
  const body = (req.body || {}) as Record<string, any>

  const existing = await content.getBlogPost(id)
  if (!existing) {
    return res.status(404).json({ message: NOT_FOUND_MSG })
  }

  // ── title (optional, validated if present) ──────────────────────────────
  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return res.status(400).json({ message: "عنوان پست الزامی است." })
    }
  }

  // ── slug (optional; format + reserved + uniqueness excl. self) ──────────
  let nextSlug: string | undefined
  if (body.slug !== undefined) {
    const slug = typeof body.slug === "string" ? body.slug.trim() : ""
    if (!isValidSlug(slug)) {
      return res.status(400).json({ message: INVALID_SLUG_MSG })
    }
    if (isReservedSlug(slug)) {
      return res.status(409).json({ message: POST_RESERVED_MSG })
    }
    if (slug !== existing.slug) {
      const clash = await content.getBlogPostBySlug(slug)
      if (clash) {
        return res.status(409).json({ message: POST_EXISTS_MSG })
      }
    }
    nextSlug = slug
  }

  // ── content (optional; same block whitelist + compile as Pages) ─────────
  let nextDraft: Array<Record<string, unknown>> | undefined
  if (body.content !== undefined) {
    try {
      nextDraft = assertDraftBlocks(body.content)
      nextDraft = await compileReactComponentBlocks(nextDraft)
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

  const columns = readPostColumns(body)
  const scheduledAt = parseDateInput(body.publishAt)
  const wantPublish = body.publish === true || body.status === "published"

  // ── publish path (D1: only via publishBlogPost) ──────────────────────────
  if (wantPublish) {
    const patch: Record<string, unknown> = { ...columns }
    if (nextSlug !== undefined) patch.slug = nextSlug
    if (nextDraft !== undefined) {
      patch.draft_data = nextDraft
      patch.reading_time = computeReadingTime(nextDraft)
    }

    try {
      if (Object.keys(patch).length > 0) {
        await content.updateBlogPost(id, patch)
      }
    } catch (err) {
      if (isUniqueViolation(err)) {
        return res.status(409).json({ message: POST_EXISTS_MSG })
      }
      throw err
    }

    const published = await content.publishBlogPost(id, scheduledAt)
    if (!published) {
      return res.status(404).json({ message: NOT_FOUND_MSG })
    }
    // A rename must clear the OLD slug's tag as well — that URL was cached too.
    await notifyStoreContentInvalidation(
      blogInvalidationTags([existing.slug, published.slug])
    )
    return res.json({ post: serializeBlogPost(published) })
  }

  // ── status (non-publish transitions only) ───────────────────────────────
  if (body.status !== undefined && !isValidPostStatus(body.status)) {
    return res
      .status(400)
      .json({ message: `وضعیت باید یکی از مقادیر ${POST_STATUSES.join("، ")} باشد.` })
  }

  const patch: Record<string, unknown> = { ...columns }
  if (nextSlug !== undefined) patch.slug = nextSlug
  if (nextDraft !== undefined) {
    patch.draft_data = nextDraft
    patch.reading_time = computeReadingTime(nextDraft)
  }
  if (body.status !== undefined) patch.status = body.status

  let updated
  try {
    updated = await content.updateBlogPost(id, patch)
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: POST_EXISTS_MSG })
    }
    throw err
  }

  // ── invalidate: unpublish transition AND any slug rename ────────────────
  const slugs: string[] = []
  if (body.status !== undefined && body.status !== "published") {
    slugs.push((updated as any)?.slug || existing.slug)
  }
  if (nextSlug !== undefined && nextSlug !== existing.slug) {
    slugs.push(existing.slug, nextSlug)
  }
  if (slugs.length > 0) {
    await notifyStoreContentInvalidation(blogInvalidationTags(slugs))
  }

  res.json({ post: serializeBlogPost(updated) })
}

/** DELETE /admin/content/blog/posts/:id → soft delete (auth) */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const id = req.params.id as string

  const post = await content.getBlogPost(id)
  if (!post) {
    return res.status(404).json({ message: NOT_FOUND_MSG })
  }

  await content.deleteBlogPost(id)
  await notifyStoreContentInvalidation(blogInvalidationTags([post.slug]))
  res.json({ id, deleted: true })
}

