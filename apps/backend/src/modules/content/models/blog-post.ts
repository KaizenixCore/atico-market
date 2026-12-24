import { model } from "@medusajs/framework/utils"

/**
 * A single blog/magazine post.
 *
 * G48 — architecture parity with `page.ts` (the Pages module is the reference):
 *   - every ADMIN-QUERYABLE field is a REAL column (title, slug, status,
 *     category_id, published_at, is_featured, tags, reading_time, seo_*), so the
 *     admin list can search/filter/sort in SQL — never in memory;
 *   - ONLY the editor body follows the Pages draft/publish model:
 *     `draft_data` is what the admin edits, `published_data` is what the
 *     storefront reads. Editing a published post therefore has ZERO effect on
 *     the live site until an explicit publish copies draft → published (D1);
 *   - `status` is plain text (draft | published | unpublished) — the enum lives
 *     only in code, exactly like `page.status` (no DB enum migration needed);
 *   - unique PARTIAL index on `slug` (WHERE deleted_at IS NULL) enforces
 *     "one live URL per post" at the DB level.
 *
 * Security model (non-negotiable, same as Pages): `draft_data` /
 * `published_data` hold a JSON array of TYPED blocks — never raw code.
 */
export default model.define("blog_post", {
  id: model.id({ prefix: "bpost" }).primaryKey(),
  title: model.text().searchable(),
  slug: model.text().searchable(),
  excerpt: model.text().nullable(),
  cover_image: model.text().nullable(),
  cover_alt: model.text().nullable(),
  category_id: model.text().nullable(),
  tags: model.json().nullable(),
  author_name: model.text().nullable(),
  status: model.text().default("draft"),
  published_at: model.dateTime().nullable(),
  is_featured: model.boolean().default(false),
  reading_time: model.number().default(0),
  seo_title: model.text().nullable(),
  seo_description: model.text().nullable(),
  og_image: model.text().nullable(),
  draft_data: model.json().nullable(),
  published_data: model.json().nullable(),
  created_by: model.text().nullable(),
}).indexes([
  {
    name: "IDX_blog_post_slug_uq",
    on: ["slug"],
    unique: true,
    where: "deleted_at IS NULL",
  },
  {
    name: "IDX_blog_post_status_published_at",
    on: ["status", "published_at"],
  },
  {
    name: "IDX_blog_post_category_id",
    on: ["category_id"],
  },
])
