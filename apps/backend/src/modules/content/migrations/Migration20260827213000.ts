import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20260827213000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "homepage_section" ("id" text not null, "key" text not null, "title" text null, "status" text not null default 'draft', "draft_data" jsonb null, "published_data" jsonb null, "published_at" timestamptz null, "scheduled_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "homepage_section_pkey" primary key ("id"));`
    )
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_homepage_section_key_uq" ON "homepage_section" ("key") WHERE deleted_at IS NULL;`
    )
    this.addSql(
      `INSERT INTO "homepage_section" ("id", "key", "title", "status", "draft_data", "published_data") VALUES ('hsec_hero_seed', 'hero', 'اسلایدر Hero', 'published', '{"slides":[],"settings":{}}', '{"slides":[],"settings":{}}') ON CONFLICT DO NOTHING;`
    )
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "homepage_section" cascade;`)
  }
}