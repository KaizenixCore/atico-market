import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../modules/content"
import {
  PAGE_STATUSES,
  serializePage,
  assertDraftBlocks,
  sanitizeSeo,
  isValidSlug,
  isReservedSlug,
  isValidPageStatus,
  slugifyTitle,
  isUniqueViolation,
} from "../../../../modules/content/pages-utils"
import { notifyStoreContentInvalidation } from "../../../../modules/content/revalidate"
import {
  compileReactComponentBlocks,
  ReactBlockCompileError,
} from "../../../../modules/content/react-block-compiler"

const PAGE_EXISTS_MSG = "برگه‌ای با این slug قبلاً ساخته شده است."
const PAGE_RESERVED_MSG = "این slug برای صفحات سیستمی رزرو شده است؛ از نام دیگری استفاده کنید."

/**
 * GET  /admin/content/pages?q=&status=&page=&limit=  → paginated list (auth)
 *
 * `q` searches title + slug (both are `searchable()` columns — same
 * spec-attributes `filters.q` pattern). `status` filters draft/published/
 * unpublished. Soft-deleted rows are excluded by Medusa's default filter.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const q = (req.query.q as string) || ""
  const status = (req.query.status as string) || ""
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
  const skip = (page - 1) * limit

  const filters: Record<string, unknown> = {}
  if (status && PAGE_STATUSES.includes(status)) filters.status = status
  if (q) filters.q = q

  const [rows, count] = await content.listAndCountPages(filters, {
    take: limit,
    skip,
    order: { updated_at: "DESC" },
  })

  res.json({
    pages: (rows || []).map(serializePage),
    count,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(count / limit)),
  })
}

/**
 * POST /admin/content/pages  → create a page (auth)
 *
 * Body: { title (required), slug?, status?, draft?, showHeader?, showFooter?,
 *        seo?, publish? }
 *
 * - slug: generated from the title via the backend mirror of the admin's
 *   slug-helper when omitted; format-validated, reserved-word-checked, and
 *   pre-checked for collisions (the partial unique index is the final guard).
 * - publish: true (or status:"published") creates as draft then promotes via
 *   publishPage — callers can NEVER write published_data directly (D1).
 */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const body = (req.body || {}) as Record<string, any>

  const title = typeof body.title === "string" ? body.title.trim() : ""
  if (!title) {
    return res.status(400).json({ message: "عنوان برگه الزامی است." })
  }

  const rawStatus = typeof body.status === "string" ? body.status : "draft"
  if (!isValidPageStatus(rawStatus)) {
    return res
      .status(400)
      .json({ message: `وضعیت باید یکی از مقادیر ${PAGE_STATUSES.join("، ")} باشد.` })
  }

  // Slug resolution: explicit (validated) or generated from the title.
  const explicitSlug =
    typeof body.slug === "string" && body.slug.trim() ? body.slug.trim() : ""
  const slug = explicitSlug || slugifyTitle(title)
  if (!isValidSlug(slug)) {
    return res.status(400).json({
      message: "slug فقط می‌تواند شامل حروف انگلیسی کوچک و خط تیره (-) باشد.",
    })
  }
  if (isReservedSlug(slug)) {
    return res.status(409).json({ message: PAGE_RESERVED_MSG })
  }

  const existing = await content.getPageBySlug(slug)
  if (existing) {
    return res.status(409).json({ message: PAGE_EXISTS_MSG })
  }

  let blocks: Array<Record<string, unknown>>
  try {
    blocks = assertDraftBlocks(body.draft)
    // Gate 3A / G2 — compile every react_component block ONCE, server-side, at
    // save time. A compile error → ReactBlockCompileError → 400 below, so broken
    // code never reaches the DB; client-sent compiled_* fields are discarded.
    blocks = await compileReactComponentBlocks(blocks)
  } catch (err) {
    if (err instanceof ReactBlockCompileError) {
      return res.status(400).json({
        message: err.message,
        compileError: { line: err.line, column: err.column },
      })
    }
    return res.status(400).json({
      message: err instanceof Error ? err.message : "محتوای برگه نامعتبر است.",
    })
  }

  const showHeader = body.showHeader === undefined ? true : Boolean(body.showHeader)
  const showFooter = body.showFooter === undefined ? true : Boolean(body.showFooter)
  const seo = sanitizeSeo(body.seo)
  const actorId =
    typeof req.auth_context?.actor_id === "string" ? req.auth_context.actor_id : null
  const publish = body.publish === true || rawStatus === "published"

  try {
    const created = await content.createPage({
      title,
      slug,
      status: "draft", // publish goes through publishPage only (D1)
      draft_data: blocks,
      show_header: showHeader,
      show_footer: showFooter,
      seo,
      created_by: actorId,
    })

    if (publish) {
      const published = await content.publishPage(created.id)
      await notifyStoreContentInvalidation([`page:${created.slug}`])
      return res.status(201).json({ page: serializePage(published) })
    }

    return res.status(201).json({ page: serializePage(created) })
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: PAGE_EXISTS_MSG })
    }
    console.error(
      "[admin/content/pages POST error]",
      err instanceof Error ? (err as any).stack || err.message : err
    )
    return res.status(500).json({ message: "خطا در ایجاد برگه." })
  }
}