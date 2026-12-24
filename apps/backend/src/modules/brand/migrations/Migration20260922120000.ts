import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260922120000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "brand" add column if not exists "slug" text null;`);
    this.addSql(`alter table if exists "brand" add column if not exists "is_active" boolean not null default true;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_brand_slug_uq" ON "brand" ("slug") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "IDX_brand_slug_uq";`);
    this.addSql(`alter table if exists "brand" drop column if exists "is_active";`);
    this.addSql(`alter table if exists "brand" drop column if exists "slug";`);
  }

}