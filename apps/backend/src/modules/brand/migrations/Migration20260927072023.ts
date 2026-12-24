import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260927072023 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "brand" add column if not exists "sort_order" integer not null default 0;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_brand_sort_order" ON "brand" ("sort_order") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "IDX_brand_sort_order";`);
    this.addSql(`alter table if exists "brand" drop column if exists "sort_order";`);
  }

}
