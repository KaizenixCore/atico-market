import { Migration } from "@medusajs/framework/mikro-orm/migrations"
import { defaultShopByRoomBlock } from "@atico/content-core"

/**
 * F4 — idempotent seed of the shop_by_room homepage section.
 *
 * Inserts the 5 room cards (the exact current static content from
 * atico-home-data.ts) as a PUBLISHED section so the first deploy renders
 * pixel-identical to today (R1). Uses defaultShopByRoomBlock from
 * @atico/content-core as the single source of truth (no duplicated JSON —
 * same pattern as the hero backfill migration Migration20260827220000).
 *
 * Idempotent (R4): guarded by WHERE NOT EXISTS on the key so re-running never
 * overwrites owner-edited content. We deliberately avoid
 * `ON CONFLICT ON CONSTRAINT "IDX_homepage_section_key_uq"` because that
 * index is a PARTIAL unique index (WHERE deleted_at IS NULL) whose name is
 * only stable when the table is created by Migration20260827213000; when the
 * schema is auto-synced by db:sync the index may be absent/renamed, which
 * makes the CONSTRAINT clause fail. The WHERE NOT EXISTS guard is robust to
 * either case.
 */
export class Migration20260828000000 extends Migration {
  override async up(): Promise<void> {
    const json = JSON.stringify(defaultShopByRoomBlock).replace(/'/g, "''")
    this.addSql(
      `INSERT INTO "homepage_section" ("id", "key", "title", "status", "draft_data", "published_data")\n` +
        `SELECT 'hsec_shop_room_seed', 'shop_by_room', 'خرید بر اساس فضای خانه', 'published', '${json}'::jsonb, '${json}'::jsonb\n` +
        `WHERE NOT EXISTS (SELECT 1 FROM "homepage_section" WHERE "key" = 'shop_by_room' AND "deleted_at" IS NULL);`
    )
  }

  override async down(): Promise<void> {
    this.addSql(`DELETE FROM "homepage_section" WHERE "key" = 'shop_by_room';`)
  }
}

