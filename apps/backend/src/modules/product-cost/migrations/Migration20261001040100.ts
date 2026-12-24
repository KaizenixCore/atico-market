import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * G60-A — add the NULLABLE supplier_id reference to product_cost.
 * ADDITIVE ONLY. The legacy free-text `supplier_name` column is left untouched
 * (read-only fallback for one release; no backfill here — that is G60-C).
 * Reversible via down() (drops the index + column).
 */
export class Migration20261001040100 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "product_cost" add column if not exists "supplier_id" text null;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_cost_supplier_id" ON "product_cost" ("supplier_id") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "IDX_product_cost_supplier_id";`);
    this.addSql(`alter table if exists "product_cost" drop column if exists "supplier_id";`);
  }

}
