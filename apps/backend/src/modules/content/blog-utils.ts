/**
 * Blog — shared backend helpers (slug parity, validation, serialization, cache tags).
 *
 * G48 — the Pages module is the single reference. Everything that already
 * exists there is REUSED, never re-implemented:
 *   - `slugifyTitle` / `isValidSlug` / `isReservedSlug` → pages-utils.ts
 *   - `assertDraftBlocks` / `sanitizeSeo` semantics → pages-utils.ts (the blog
 *     editor is the SAME block editor, so the same whitelist/validation applies)
 *   - `notifyStoreContentInvalidation` → modules/content/revalidate.ts
 * Only blog-specific logic (tags, reading time, the published window filter and
 * the API projections) lives here.
 */

import {
  isValidSlug,
  isReservedSlug,
  isUniqueViolation,
  slugifyTitle,
} from "./pages-utils"

export { isValidSlug, isReservedSlug, isUniqueViolation }

/** Allowed post statuses (draft | published | unpublished) — same set as Pages. */
export const POST_STATUSES: readonly string[] = ["draft", "published", "unpublished"]

export function isValidPostStatus(status: unknown): status is string {
  return typeof status === "string" && POST_STATUSES.includes(status)
}

/**
 * Backend-side slug generator for posts. Delegates to the Pages generator
 * (byte-identical to the admin's `generateSlug()` preview), with a
 * post-specific last-resort fallback.
 */
export function blogSlugify(title: string): string {
  const slug = slugifyTitle(title)
  return slug === "page" ? "post" : slug
}

// ─── Tags (jsonb array of short strings) ────────────────────────────────────
export const MAX_TAGS = 10
export const MAX_TAG_LENGTH = 40

/** Trim, cap, dedupe and drop empty entries. Never throws (input is untrusted). */
export function sanitizeTags(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  const out: string[] = []
  for (const raw of input) {
    if (typeof raw !== "string") continue
    const tag = raw.trim().slice(0, MAX_TAG_LENGTH)
    if (!tag || out.includes(tag)) continue
    out.push(tag)
    if (out.length >= MAX_TAGS) break
  }
  return out
}

// ─── reading_time (computed server-side, never trusted from the client) ─────
const WORDS_PER_MINUTE = 200

/**
 * Word count over the text-bearing blocks (rich_text / heading) divided by 200
 * wpm, floored at 1 so a post never claims "۰ دقیقه".
 */
export function computeReadingTime(blocks: unknown): number {
  if (!Array.isArray(blocks) || blocks.length === 0) return 1
  let words = 0
  for (const raw of blocks) {
    const data = (raw as Record<string, unknown> | null)?.data
    if (!data || typeof data !== "object" || Array.isArray(data)) continue
    const text = (data as Record<string, unknown>).text
    if (typeof text !== "string" || !text.trim()) continue
    words += text.trim().split(/\s+/).filter(Boolean).length
  }
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE))
}

// ─── DB-side published window ───────────────────────────────────────────────
/**
 * Filter that makes the DB (SQL, UTC timestamptz comparison) enforce both
 * "published" AND `published_at <= now()`. Drafts, unpublished posts and
 * scheduled posts are therefore invisible to every store route by construction.
 */
export function publishedNowFilter(): Record<string, unknown> {
  return { status: "published", published_at: { $lte: new Date() } }
}

// ─── Storefront cache tags (consumed by lib/data/blog.ts + revalidate route) ─
export const BLOG_LIST_TAG = "blog:list"
export const BLOG_CATEGORIES_TAG = "blog:categories"
/** Homepage tag — the home magazine section is part of the CPx home payload. */
export const CONTENT_HOME_TAG = "content-home"

export const blogPostTag = (slug: string) => `blog:post:${slug}`

/**
 * Tags invalidated after ANY write that changes what the storefront shows:
 * the archive, the single post, the category chips and the homepage section.
 */
export function blogInvalidationTags(slugs: Array<string | null | undefined> = []): string[] {
  const tags = [BLOG_LIST_TAG, BLOG_CATEGORIES_TAG, CONTENT_HOME_TAG]
  for (const slug of slugs) {
    if (slug && typeof slug === "string") tags.push(blogPostTag(slug))
  }
  return Array.from(new Set(tags))
}

// ─── Serialization ──────────────────────────────────────────────────────────

/**
 * Admin view of a post row (snake_case, like the rest of the admin API).
 * `content` is the editable draft body; `published_content` is what the live
 * site currently serves (null until the first publish).
 */
export function serializeBlogPost(row: any): Record<string, unknown> {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt || null,
    cover_image: row.cover_image || null,
    cover_alt: row.cover_alt || null,
    category_id: row.category_id || null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    author_name: row.author_name || null,
    status: row.status || "draft",
    published_at: row.published_at || null,
    is_featured: row.is_featured ?? false,
    reading_time: typeof row.reading_time === "number" ? row.reading_time : 0,
    seo_title: row.seo_title || null,
    seo_description: row.seo_description || null,
    og_image: row.og_image || null,
    content: Array.isArray(row.draft_data) ? row.draft_data : row.draft_data || [],
    published_content: Array.isArray(row.published_data)
      ? row.published_data
      : row.published_data || null,
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    // G48-4 — the trash tab needs to show WHEN a row was deleted.
    deleted_at: row.deleted_at || null,
  }
}

/**
 * Store view — ONLY the published body, never draft_data. Draft and published
 * posts are indistinguishable from missing ones to the outside world (same
 * contract as the Pages store route).
 */
export function serializePublicBlogPost(row: any): Record<string, unknown> {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt || null,
    cover_image: row.cover_image || null,
    cover_alt: row.cover_alt || null,
    category_id: row.category_id || null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    author_name: row.author_name || null,
    is_featured: row.is_featured ?? false,
    reading_time: typeof row.reading_time === "number" ? row.reading_time : 0,
    seo_title: row.seo_title || null,
    seo_description: row.seo_description || null,
    og_image: row.og_image || null,
    content: Array.isArray(row.published_data) ? row.published_data : [],
    published_at: row.published_at || null,
  }
}

/** Admin view of a category row. */
export function serializeBlogCategory(row: any): Record<string, unknown> {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    description: row.description || null,
    sort_order: typeof row.sort_order === "number" ? row.sort_order : 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

/** Normalize an optional ISO date input; returns null when absent/invalid. */
export function parseDateInput(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Optional SEO column sanitizer (trim + hard cap, drop empties). */
export function cleanSeoText(value: unknown, max = 300): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, max) : null
}


// ─── Payload → column mapping (shared by POST and PUT) ──────────────────────
/**
 * Maps the admin payload's camelCase keys to the model's real snake_case
 * columns. Only keys PRESENT in the body are returned (so PUT stays a partial
 * update). `content` (the block body) is deliberately NOT handled here — the
 * routes validate + compile it and write `draft_data` explicitly.
 */
export function readPostColumns(body: Record<string, any>): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  if (body.title !== undefined) patch.title = String(body.title).trim().slice(0, 300)
  if (body.slug !== undefined) patch.slug = String(body.slug).trim()
  if (body.excerpt !== undefined) {
    patch.excerpt =
      typeof body.excerpt === "string" ? body.excerpt.trim().slice(0, 600) || null : null
  }
  if (body.coverImage !== undefined) patch.cover_image = cleanSeoText(body.coverImage, 1000)
  if (body.coverAlt !== undefined) patch.cover_alt = cleanSeoText(body.coverAlt, 300)
  if (body.categoryId !== undefined) patch.category_id = cleanSeoText(body.categoryId, 200)
  if (body.tags !== undefined) patch.tags = sanitizeTags(body.tags)
  if (body.authorName !== undefined) patch.author_name = cleanSeoText(body.authorName, 120)
  if (body.isFeatured !== undefined) patch.is_featured = Boolean(body.isFeatured)
  if (body.seoTitle !== undefined) patch.seo_title = cleanSeoText(body.seoTitle, 200)
  if (body.seoDescription !== undefined) {
    patch.seo_description = cleanSeoText(body.seoDescription, 300)
  }
  if (body.ogImage !== undefined) patch.og_image = cleanSeoText(body.ogImage, 1000)
  return patch
}

/** Category payload → columns (partial-safe, same contract as readPostColumns). */
export function readCategoryColumns(body: Record<string, any>): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  if (body.title !== undefined) patch.title = String(body.title).trim().slice(0, 300)
  if (body.slug !== undefined) patch.slug = String(body.slug).trim()
  if (body.description !== undefined) {
    patch.description =
      typeof body.description === "string"
        ? body.description.trim().slice(0, 600) || null
        : null
  }
  if (body.sortOrder !== undefined) {
    const n = Number(body.sortOrder)
    patch.sort_order = Number.isFinite(n) ? Math.trunc(n) : 0
  }
  return patch
}

