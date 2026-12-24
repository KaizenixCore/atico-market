import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/**
 * K2 — add the missing `raw_price_amount` companion column to `kb_document`.
 *
 * WHY: `model.bigNumber()` (used for `price_amount`) is a *paired* type in
 * Medusa — the framework stores the value in the `numeric` column AND a
 * BigNumber payload (`{"value": "...", "precision": 20}`) in a companion
 * `raw_<column>` jsonb column. The K1 migration created only the `numeric`
 * column, so ANY insert into `kb_document` that touches `price_amount` fails
 * with: `column "raw_price_amount" of relation "kb_document" does not exist`.
 * (The same pattern is used by `product_cost` — see
 * modules/product-cost/migrations/Migration20260930052326.ts.)
 *
 * SCOPE: one column on one table. No data seed, no product sync, no route.
 * The `kb_document` table is only read/written by the kb module, so this
 * cannot affect Chat / Content / Brand / SiteSettings.
 *
 * Idempotent (`ADD COLUMN IF NOT EXISTS`), so re-running is safe.
 */
export class Migration20261021103000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table "kb_document" add column if not exists "raw_price_amount" jsonb null;`
    )
  }

  override async down(): Promise<void> {
    this.addSql(`alter table "kb_document" drop column if exists "raw_price_amount";`)
  }
}