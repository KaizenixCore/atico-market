import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/**
 * CM2-P1 — `page` table for the Pages module (برگه‌ها).
 *
 * Column-for-column mirror of the `homepage_section` creation migration
 * (snake_case columns, jsonb blobs, explicit timestamps, soft delete) plus
 * the page-specific columns: show_header / show_footer (boolean, default
 * true), seo (jsonb), created_by (text).
 *
 * Slug uniqueness is enforced at the DB level with a PARTIAL unique index on
 * (slug) WHERE deleted_at IS NULL — exactly mirroring IDX_homepage_section_key_uq.
 *
 * Idempotent (IF NOT EXISTS on table + indexes) so re-running is safe, and
 * deliberately avoids `ON CONFLICT ON CONSTRAINT <name>` (same rationale as
 * Migration20260828000000 — the partial unique index name is only stable
 * when the table is created by this migration; under db:sync it may differ).
 *
 * No seed rows here: retrofitting /about, /blog, /contact into real Page
 * rows is the gated Phase 4 (data step, not code step) and is NOT done yet.
 */
export class Migration20260915000000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "page" ("id" text not null, "title" text not null, "slug" text not null, "status" text not null default 'draft', "draft_data" jsonb null, "published_data" jsonb null, "show_header" boolean not null default true, "show_footer" boolean not null default true, "seo" jsonb null, "published_at" timestamptz null, "created_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "page_pkey" primary key ("id"));`
    )
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_page_slug_uq" ON "page" ("slug") WHERE deleted_at IS NULL;`
    )
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_page_status" ON "page" ("status");`
    )
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "page" cascade;`)
  }
}