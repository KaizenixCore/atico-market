import { Migration } from "@medusajs/framework/mikro-orm/migrations"
import { defaultHeroBlock } from "@atico/content-core"

/**
 * F8.4 — idempotent backfill of the hero section with the real current-site
 * content. Single source of truth = `defaultHeroBlock` in @atico/content-core
 * (no duplicated JSON here). Only fills rows whose slides are empty, so re-running
 * never overwrites owner-edited content. Down is a no-op (additive, safe).
 */
export class Migration20260827220000 extends Migration {
  override async up(): Promise<void> {
    const json = JSON.stringify(defaultHeroBlock).replace(/'/g, "''")
    this.addSql(
      `UPDATE "homepage_section"
       SET "draft_data"='${json}'::jsonb,
           "published_data"='${json}'::jsonb,
           "status"='published',
           "published_at"=COALESCE("published_at", now())
       WHERE "key"='hero'
         AND jsonb_array_length(COALESCE("draft_data"->'slides','[]'::jsonb)) = 0;`
    )
  }

  override async down(): Promise<void> {
    // Additive seed only — nothing destructive to revert.
  }
}