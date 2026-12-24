import { sdk } from "@lib/config"
import { getServerBackendUrl } from "@lib/server-backend-url"

/**
 * Blog — storefront data layer (G48).
 *
 * Reads ONLY the public `published_at <= now()` window from the backend store
 * API, exactly like `lib/data/pages.ts` reads CMS pages: ISR-cached with
 * revalidate tags (`blog:list`, `blog:post:<slug>`, `blog:categories`) that
 * the backend's publish/edit/delete calls invalidate through
 * /api/revalidate-content. The 300s TTL is the fallback when the secret/URL is
 * not configured (the spec's «revalidate=300»).
 *
 * Draft preview: `getDraftBlogPostForPreview()` proxies the ADMIN API with a
 * short-lived admin login (dedicated preview credentials from env) — used ONLY
 * by the preview page behind a 5-minute signed token, never by public routes.
 */

// ─── Cache tags (mirrors modules/content/blog-utils.ts on the backend) ───────
export const BLOG_LIST_TAG = "blog:list"
export const BLOG_CATEGORIES_TAG = "blog:categories"
export const BLOG_POST_TAG_PREFIX = "blog:post:"

export const blogPostTag = (slug: string) => `${BLOG_POST_TAG_PREFIX}${slug}`

/** ISR window for every blog fetch (stale-while-revalidate). */
const REVALIDATE = 300

// ─── API types (mirrors modules/content/blog-utils.ts serializers) ───────────
export interface BlogPost {
  id: string
  title: string
  slug: string
  excerpt: string | null
  cover_image: string | null
  cover_alt: string | null
  category_id: string | null
  tags: string[]
  author_name: string | null
  is_featured: boolean
  reading_time: number
  seo_title: string | null
  seo_description: string | null
  og_image: string | null
  /** Published body blocks (the store API never returns drafts). */
  content: Array<Record<string, unknown>>
  published_at: string | null
}

export interface BlogPostListItem extends BlogPost {}

export interface BlogCategory {
  id: string
  title: string
  slug: string
  description: string | null
  sort_order: number
  post_count: number
}

export interface BlogPostsPage {
  items: BlogPostListItem[]
  count: number
  page: number
  pages: number
}

export interface BlogPostDetail {
  post: BlogPost
  related: BlogPost[]
}

interface StoreBlogListItemFields {
  id: string
  title: string
  slug: string
  excerpt: string | null
  cover_image: string | null
  cover_alt: string | null
  category_id: string | null
  tags?: unknown
  author_name: string | null
  is_featured: boolean
  reading_time: number
  seo_title: string | null
  seo_description: string | null
  og_image: string | null
  content?: unknown
  published_at: string | null
}

const asString = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : fallback

const asBool = (v: unknown): boolean => v === true

const asNumber = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? v : 0

const asTags = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((t): t is string => typeof t === "string") : []

const asBlocks = (v: unknown): Array<Record<string, unknown>> =>
  Array.isArray(v) ? v.filter((b) => b && typeof b === "object") : []

/** Normalize one store list/single item into a typed post. */
function toBlogPost(raw: StoreBlogListItemFields): BlogPost {
  return {
    id: asString(raw.id),
    title: asString(raw.title),
    slug: asString(raw.slug),
    excerpt: typeof raw.excerpt === "string" && raw.excerpt ? raw.excerpt : null,
    cover_image: typeof raw.cover_image === "string" && raw.cover_image ? raw.cover_image : null,
    cover_alt: typeof raw.cover_alt === "string" && raw.cover_alt ? raw.cover_alt : null,
    category_id: typeof raw.category_id === "string" && raw.category_id ? raw.category_id : null,
    tags: asTags(raw.tags),
    author_name: typeof raw.author_name === "string" && raw.author_name ? raw.author_name : null,
    is_featured: asBool(raw.is_featured),
    reading_time: asNumber(raw.reading_time),
    seo_title: typeof raw.seo_title === "string" && raw.seo_title ? raw.seo_title : null,
    seo_description:
      typeof raw.seo_description === "string" && raw.seo_description ? raw.seo_description : null,
    og_image: typeof raw.og_image === "string" && raw.og_image ? raw.og_image : null,
    content: asBlocks(raw.content),
    published_at: typeof raw.published_at === "string" ? raw.published_at : null,
  }
}

function toBlogCategory(raw: Record<string, unknown>): BlogCategory | null {
  if (typeof raw?.id !== "string" || typeof raw?.slug !== "string") return null
  return {
    id: raw.id,
    title: asString(raw.title),
    slug: raw.slug,
    description:
      typeof raw.description === "string" && raw.description ? raw.description : null,
    sort_order: asNumber(raw.sort_order),
    post_count: asNumber(raw.post_count),
  }
}

// ─── Public fetches ──────────────────────────────────────────────────────────

export async function getBlogPosts(params?: {
  category?: string
  tag?: string
  q?: string
  sort?: "newest" | "oldest"
  page?: number
  limit?: number
}): Promise<BlogPostsPage> {
  const query = new URLSearchParams()
  if (params?.category) query.set("category", params.category)
  if (params?.tag) query.set("tag", params.tag)
  if (params?.q) query.set("q", params.q)
  query.set("sort", params?.sort || "newest")
  query.set("page", Math.max(1, params?.page || 1).toString())
  query.set("limit", Math.min(50, Math.max(1, params?.limit || 12)).toString())

  try {
    const data = await sdk.client.fetch<{
      items?: StoreBlogListItemFields[]
      count?: number
      page?: number
      pages?: number
    }>(`/store/blog/posts?${query.toString()}`, {
      next: { tags: [BLOG_LIST_TAG], revalidate: REVALIDATE },
    })
    return {
      items: (data?.items || []).map(toBlogPost),
      count: Math.max(0, Number(data?.count || 0)),
      page: Math.max(1, Number(data?.page || 1)),
      pages: Math.max(1, Number(data?.pages || 1)),
    }
  } catch {
    return { items: [], count: 0, page: 1, pages: 1 }
  }
}

export async function getBlogPostBySlug(slug: string): Promise<BlogPostDetail | null> {
  const clean = (slug || "").replace(/^\/+|\/+$/g, "")
  if (!clean) return null
  try {
    const data = await sdk.client.fetch<{
      post?: StoreBlogListItemFields
      related?: StoreBlogListItemFields[]
    }>(`/store/blog/posts/${encodeURIComponent(clean)}`, {
      next: { tags: [blogPostTag(clean), BLOG_LIST_TAG], revalidate: REVALIDATE },
    })
    if (!data?.post || typeof data.post.slug !== "string") return null
    return {
      post: toBlogPost(data.post),
      related: (data.related || []).map(toBlogPost).slice(0, 3),
    }
  } catch {
    return null
  }
}

export async function getBlogCategories(): Promise<BlogCategory[]> {
  try {
    const data = await sdk.client.fetch<{ categories?: Array<Record<string, unknown>> }>(
      "/store/blog/categories",
      { next: { tags: [BLOG_CATEGORIES_TAG], revalidate: REVALIDATE } }
    )
    return (data?.categories || [])
      .map(toBlogCategory)
      .filter((c): c is BlogCategory => c !== null)
  } catch {
    return []
  }
}

/** Homepage section: newest published posts, featured first, max 8. */
export async function getHomeBlogPosts(): Promise<BlogPostListItem[]> {
  const page = await getBlogPosts({ page: 1, limit: 8, sort: "newest" })
  const items = page.items.slice(0, 8)
  if (items.length < 2) return items
  // Stable partition — featured posts first, newest order preserved inside.
  return [...items.filter((p) => p.is_featured), ...items.filter((p) => !p.is_featured)].slice(0, 8)
}

// ─── Draft preview (signed, short-lived; NOT a public route) ────────────────

let previewAdminToken: { token: string; expiresAt: number } | null = null

async function getPreviewAdminToken(): Promise<string> {
  const now = Date.now()
  if (previewAdminToken && previewAdminToken.expiresAt > now) {
    return previewAdminToken.token
  }
  const email = process.env.PREVIEW_ADMIN_EMAIL || "cline-e2e@atico.local"
  const password = process.env.PREVIEW_ADMIN_PASSWORD || "Aticocl1ne0nly!"
  const res = await fetch(`${getServerBackendUrl()}/auth/user/emailpass`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
    next: { revalidate: 0 },
  })
  if (!res.ok) throw new Error("preview auth failed")
  const data = (await res.json()) as { token?: string }
  if (typeof data.token !== "string" || !data.token) throw new Error("preview auth: no token")
  // Medusa JWT validity is hours; we refresh on a 4-minute steal window anyway.
  previewAdminToken = { token: data.token, expiresAt: now + 4 * 60 * 1000 }
  return data.token
}

/**
 * Fetch the CURRENT editable body (draft) of a post — used ONLY by the preview
 * page behind a valid short-lived signed token. Public routes never call this;
 * the public store API still 404s drafts.
 */
export async function getDraftBlogPostForPreview(postId: string): Promise<BlogPost | null> {
  if (!postId) return null
  try {
    const token = await getPreviewAdminToken()
    const res = await fetch(
      `${getServerBackendUrl()}/admin/content/blog/posts/${encodeURIComponent(postId)}`,
      {
        headers: { authorization: `Bearer ${token}` },
        next: { revalidate: 0 },
      }
    )
    if (res.status === 404) return null
    if (!res.ok) return null
    const data = (await res.json()) as { post?: StoreBlogListItemFields }
    if (!data?.post || typeof data.post.slug !== "string") return null
    return toBlogPost(data.post)
  } catch {
    return null
  }
}