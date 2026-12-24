import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * G45 — «برندها» homepage carousel: explicit display order.
 *
 * Adds `brand.sort_order` (int, NOT NULL, default 0) plus a partial index for
 * the storefront auto-mode query (live rows ordered by sort_order ASC, name).
 * Existing rows all get 0, which keeps the previous name-ASC ordering intact
 * until an admin sets real values in the brand form.
 *
 * NOTE: this supersedes Migration20260927120000, whose name was already
 * recorded in `mikro_orm_migrations` while its column/index were absent from
 * the database (a dev-mode schema sync had dropped them). A recorded name can
 * never run twice, so the fix is a NEW migration name — the DDL below is
 * fully idempotent (`if not exists`) and safe to apply on any state.
 */
export class Migration20260927130000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "brand" add column if not exists "sort_order" integer not null default 0;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_brand_sort_order" ON "brand" ("sort_order") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "IDX_brand_sort_order";`);
    this.addSql(`alter table if exists "brand" drop column if exists "sort_order";`);
  }

}
