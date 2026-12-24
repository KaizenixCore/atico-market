import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/**
 * G48 — Blog/Magazine additive migration.
 *
 * SCOPE (non-negotiable): CREATE TABLE + INDEXES only. NO data seed — the two
 * categories and the three sample draft posts are created in Phase 2 through
 * the Admin API (idempotent by slug). No existing table is touched, so this
 * migration cannot affect the Pages/Homepage/Brand modules.
 *
 * Indexes mirror the models exactly:
 *   - partial UNIQUE slug (WHERE deleted_at IS NULL) → one live URL per post
 *   - (status, published_at) → the store routes' published-window query
 *   - category_id → the archive's category filter
 *
 * Rollback: `down()` drops both tables. The manual rollback command (documented
 * in the G48 report) additionally removes this row from `mikro_orm_migrations`
 * so a later `medusa db:migrate` can re-apply it cleanly.
 */
export class Migration20260928120000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "blog_category" ("id" text not null, "title" text not null, "slug" text not null, "description" text null, "sort_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "blog_category_pkey" primary key ("id"));`
    )
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_category_slug_uq" ON "blog_category" ("slug") WHERE deleted_at IS NULL;`
    )

    this.addSql(
      `create table if not exists "blog_post" ("id" text not null, "title" text not null, "slug" text not null, "excerpt" text null, "cover_image" text null, "cover_alt" text null, "category_id" text null, "tags" jsonb null, "author_name" text null, "status" text not null default 'draft', "published_at" timestamptz null, "is_featured" boolean not null default false, "reading_time" integer not null default 0, "seo_title" text null, "seo_description" text null, "og_image" text null, "draft_data" jsonb null, "published_data" jsonb null, "created_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "blog_post_pkey" primary key ("id"));`
    )
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_post_slug_uq" ON "blog_post" ("slug") WHERE deleted_at IS NULL;`
    )
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_blog_post_status_published_at" ON "blog_post" ("status", "published_at");`
    )
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_blog_post_category_id" ON "blog_post" ("category_id") WHERE deleted_at IS NULL;`
    )
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "blog_post" cascade;`)
    this.addSql(`drop table if exists "blog_category" cascade;`)
  }
}
