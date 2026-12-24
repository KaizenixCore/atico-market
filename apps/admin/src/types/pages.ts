// ─── Content Engine — Pages module types (CM2-P1) ─────────────────────────
// Mirror of the backend API shape (snake_case) + admin payload contract.
// The `seo` keys mirror `sanitizeSeo`'s allowlist on the backend EXACTLY:
// anything not in this list is dropped server-side on save.

export type PageStatus = 'draft' | 'published' | 'unpublished'

export interface AdminPageBlock {
  id: string
  type: string
  data: Record<string, unknown>
  /** Shared presentation options (closed enums, see @atico/content-core). */
  align?: string
  background?: string
  padding?: string
  width?: string
  motion?: string
}

export interface AdminPageSeo {
  metaTitle?: string
  metaDescription?: string
  ogTitle?: string
  ogDescription?: string
  ogImage?: string
  canonicalUrl?: string
  noIndex?: boolean
  jsonLdSchemaType?: string
}

export interface AdminPage {
  id: string
  title: string
  slug: string
  status: PageStatus
  draft_data: AdminPageBlock[] | null
  published_data: AdminPageBlock[] | null
  show_header: boolean
  show_footer: boolean
  seo: AdminPageSeo | null
  published_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface ContentPagesListResponse {
  pages: AdminPage[]
  count: number
  page: number
  limit: number
  totalPages: number
}

export interface PagePayload {
  title: string
  slug?: string
  status?: PageStatus
  draft?: AdminPageBlock[] | null
  showHeader?: boolean
  showFooter?: boolean
  seo?: AdminPageSeo | null
  publish?: boolean
}

export interface BulkItemFailure {
  id: string
  error: string
}

export interface BulkOperationResult {
  success: number
  failed: BulkItemFailure[]
}