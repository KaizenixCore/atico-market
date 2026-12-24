import { Migration } from "@medusajs/framework/mikro-orm/migrations"
import { defaultNewArrivalsBlock } from "@atico/content-core"

/**
 * CM3-4 — idempotent seed of the `new_arrivals` homepage section.
 *
 * Inserts the default settings (title "تازه‌های آتیکو", CTA → /store?sortBy=created_at,
 * max 5, enabled) as a PUBLISHED row so the section appears on the live site
 * with sane defaults on the first deploy. Uses defaultNewArrivalsBlock from
 * @atico/content-core as the single source of truth (no duplicated JSON).
 *
 * Idempotent (R4): guarded by WHERE NOT EXISTS on the key so re-running never
 * overwrites owner-edited content. Avoids the ON CONFLICT ON CONSTRAINT
 * index-name form (same rationale as Migration20260828000000 — the partial
 * unique index may be absent/renamed under db:sync).
 */
export class Migration20260910000000 extends Migration {
  override async up(): Promise<void> {
    const json = JSON.stringify(defaultNewArrivalsBlock).replace(/'/g, "''")
    this.addSql(
      `INSERT INTO "homepage_section" ("id", "key", "title", "status", "draft_data", "published_data")\n` +
        `SELECT 'hsec_new_arrivals_seed', 'new_arrivals', 'تازه‌های آتیکو', 'published', '${json}'::jsonb, '${json}'::jsonb\n` +
        `WHERE NOT EXISTS (SELECT 1 FROM "homepage_section" WHERE "key" = 'new_arrivals' AND "deleted_at" IS NULL);`
    )
  }

  override async down(): Promise<void> {
    this.addSql(`DELETE FROM "homepage_section" WHERE "key" = 'new_arrivals';`)
  }
}