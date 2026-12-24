// ─── Content Engine — Blog module types (G48) ──────────────────────────────
// Mirror of the backend API shape (snake_case) + the admin payload contract.
// Same conventions as types/pages.ts — the blog body reuses AdminPageBlock
// because the editor is the SAME block editor as Pages (parity requirement).

import type { AdminPageBlock } from './pages'

export type BlogPostStatus = 'draft' | 'published' | 'unpublished'

export interface AdminBlogPost {
  id: string
  title: string
  slug: string
  excerpt: string | null
  cover_image: string | null
  cover_alt: string | null
  category_id: string | null
  tags: string[]
  author_name: string | null
  status: BlogPostStatus
  published_at: string | null
  is_featured: boolean
  reading_time: number
  seo_title: string | null
  seo_description: string | null
  og_image: string | null
  /** Editable draft body (blocks). */
  content: AdminPageBlock[]
  /** What the live site currently serves (null until the first publish). */
  published_content: AdminPageBlock[] | null
  created_by: string | null
  created_at: string
  updated_at: string
  /** G48-4 — set while the post sits in the «حذف‌شده‌ها» tab. */
  deleted_at: string | null
}

export interface AdminBlogCategory {
  id: string
  title: string
  slug: string
  description: string | null
  sort_order: number
  created_at: string
  updated_at: string
  /** Admin list only: total posts in this category. */
  post_count?: number
  /** Admin list only: posts visible on the site (published + published_at<=now). */
  published_count?: number
}

export interface BlogPostsListResponse {
  posts: AdminBlogPost[]
  count: number
  page: number
  limit: number
  totalPages: number
  /** G48-4 — badge count for the «حذف‌شده‌ها» tab. */
  deleted_count?: number
  only_deleted?: boolean
}

export interface BlogCategoriesListResponse {
  categories: AdminBlogCategory[]
  count: number
}

export interface BlogPostPayload {
  title: string
  slug?: string
  excerpt?: string | null
  content?: AdminPageBlock[] | null
  coverImage?: string | null
  coverAlt?: string | null
  categoryId?: string | null
  tags?: string[]
  authorName?: string | null
  isFeatured?: boolean
  seoTitle?: string | null
  seoDescription?: string | null
  ogImage?: string | null
  status?: BlogPostStatus
  publish?: boolean
  /** ISO date — scheduled publication (only honored together with publish). */
  publishAt?: string | null
}

export interface BlogCategoryPayload {
  title: string
  slug?: string
  description?: string | null
  sortOrder?: number
}
