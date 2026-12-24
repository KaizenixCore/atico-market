import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CONTENT_MODULE } from "../../../../../modules/content"
import {
  PAGE_STATUSES,
  serializePage,
  assertDraftBlocks,
  sanitizeSeo,
  isValidSlug,
  isReservedSlug,
  isValidPageStatus,
  isUniqueViolation,
} from "../../../../../modules/content/pages-utils"
import { notifyStoreContentInvalidation } from "../../../../../modules/content/revalidate"
import {
  compileReactComponentBlocks,
  ReactBlockCompileError,
} from "../../../../../modules/content/react-block-compiler"

const NOT_FOUND_MSG = "برگه یافت نشد."
const PAGE_EXISTS_MSG = "برگه‌ای با این slug قبلاً ساخته شده است."
const PAGE_RESERVED_MSG = "این slug برای صفحات سیستمی رزرو شده است؛ از نام دیگری استفاده کنید."
const INVALID_SLUG_MSG = "slug فقط می‌تواند شامل حروف انگلیسی کوچک و خط تیره (-) باشد."

/**
 * GET /admin/content/pages/:id → single page (auth)
 * MUST return 404 (not 200 with null) when the page does not exist.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const id = req.params.id as string

  const page = await content.getPage(id)
  if (!page) {
    return res.status(404).json({ message: NOT_FOUND_MSG })
  }
  res.json({ page: serializePage(page) })
}

/**
 * PUT /admin/content/pages/:id → update a page (auth)
 *
 * Body: any subset of { title, slug, status, draft, showHeader, showFooter,
 *        seo, publish }
 *
 * Security rule: `published_data` is NEVER writable by callers. A publish is
 * requested via `publish: true` (or `status: "published"`) and is executed
 * ONLY through publishPage() — draft edits are applied first, then the whole
 * draft is promoted atomically (D1).
 */
export async function PUT(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const id = req.params.id as string
  const body = (req.body || {}) as Record<string, any>

  const existing = await content.getPage(id)
  if (!existing) {
    return res.status(404).json({ message: NOT_FOUND_MSG })
  }

  // ── title (optional, validated if present) ──────────────────────────────
  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return res.status(400).json({ message: "عنوان برگه الزامی است." })
    }
  }

  // ── slug (optional; format + reserved + uniqueness excl. self) ─────────
  let nextSlug: string | undefined
  if (body.slug !== undefined) {
    const slug = typeof body.slug === "string" ? body.slug.trim() : ""
    if (!isValidSlug(slug)) {
      return res.status(400).json({ message: INVALID_SLUG_MSG })
    }
    if (isReservedSlug(slug)) {
      return res.status(409).json({ message: PAGE_RESERVED_MSG })
    }
    if (slug !== existing.slug) {
      const clash = await content.getPageBySlug(slug)
      if (clash) {
        return res.status(409).json({ message: PAGE_EXISTS_MSG })
      }
    }
    nextSlug = slug
  }

  // ── draft (optional, structurally validated) ────────────────────────────
  let nextDraft: Array<Record<string, unknown>> | undefined
  if (body.draft !== undefined) {
    try {
      nextDraft = assertDraftBlocks(body.draft)
      // Gate 3A / G2 — server-side react_component compile at save time
      // (compiled_* fields are ALWAYS rewritten; a compile error is a 400 and
      // the bad body never reaches draft/published_data).
      nextDraft = await compileReactComponentBlocks(nextDraft)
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
  }

  const seo = body.seo === undefined ? undefined : sanitizeSeo(body.seo)
  const showHeader =
    body.showHeader === undefined ? undefined : Boolean(body.showHeader)
  const showFooter =
    body.showFooter === undefined ? undefined : Boolean(body.showFooter)

  // ── publish path (D1: only via publishPage) ─────────────────────────────
  const wantPublish = body.publish === true || body.status === "published"
  if (wantPublish) {
    const patch: Record<string, unknown> = {}
    if (nextSlug !== undefined) patch.slug = nextSlug
    if (nextDraft !== undefined) patch.draft_data = nextDraft
    if (seo !== undefined) patch.seo = seo
    if (showHeader !== undefined) patch.show_header = showHeader
    if (showFooter !== undefined) patch.show_footer = showFooter
    if (body.title !== undefined) patch.title = body.title.trim()

    if (Object.keys(patch).length > 0) {
      await content.updatePage(id, patch)
    }

    const published = await content.publishPage(id)
    if (!published) {
      return res.status(404).json({ message: NOT_FOUND_MSG })
    }
    // A rename must also clear the OLD slug's tag — that URL was still being
    // served from cache, so leaving it would keep the stale copy alive.
    const publishTags = [`page:${published.slug}`]
    if (existing.slug && existing.slug !== published.slug) {
      publishTags.push(`page:${existing.slug}`)
    }
    await notifyStoreContentInvalidation(publishTags)
    return res.json({ page: serializePage(published) })
  }

  // ── status (non-publish transitions only) ───────────────────────────────
  if (body.status !== undefined && !isValidPageStatus(body.status)) {
    return res
      .status(400)
      .json({ message: `وضعیت باید یکی از مقادیر ${PAGE_STATUSES.join("، ")} باشد.` })
  }

  const patch: Record<string, unknown> = {}
  if (body.title !== undefined) patch.title = body.title.trim()
  if (nextSlug !== undefined) patch.slug = nextSlug
  if (nextDraft !== undefined) patch.draft_data = nextDraft
  if (seo !== undefined) patch.seo = seo
  if (showHeader !== undefined) patch.show_header = showHeader
  if (showFooter !== undefined) patch.show_footer = showFooter
  if (body.status !== undefined) patch.status = body.status

  let updated
  try {
    updated = await content.updatePage(id, patch)
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ message: PAGE_EXISTS_MSG })
    }
    throw err
  }

  // ─ invalidate: unpublish transition AND any slug rename (every path) ────
  // SECURITY/staleness: a page moved away from `published` must stop being
  // served at once, and a RENAME must clear the OLD url as well as the new one
  // (the old path would otherwise keep serving a stale copy). Both use the same
  // `page:<slug>` tag the publish path invalidates.
  const nonPublishTags: string[] = []
  if (body.status !== undefined && body.status !== "published") {
    nonPublishTags.push(`page:${(updated as any)?.slug || existing.slug}`)
  }
  if (nextSlug !== undefined && nextSlug !== existing.slug) {
    nonPublishTags.push(`page:${existing.slug}`, `page:${nextSlug}`)
  }
  if (nonPublishTags.length > 0) {
    await notifyStoreContentInvalidation(Array.from(new Set(nonPublishTags)))
  }

  res.json({ page: serializePage(updated) })
}

/**
 * DELETE /admin/content/pages/:id → soft delete (auth)
 */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const content = req.scope.resolve(CONTENT_MODULE) as any
  const id = req.params.id as string

  const page = await content.getPage(id)
  if (!page) {
    return res.status(404).json({ message: NOT_FOUND_MSG })
  }

  await content.deletePage(id)
  await notifyStoreContentInvalidation([`page:${page.slug}`])
  res.json({ id, deleted: true })
}