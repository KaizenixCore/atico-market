import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * G24 — افزودن ستون header_nav_json (ناوبری داینامیک هدر:
 * top_links / main_links / banner).
 * غیرمخرب: فقط ADD COLUMN اگر وجود ندارد (nullable، بدون default).
 */
export class Migration20260920123000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" add column if not exists "header_nav_json" jsonb null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" drop column if exists "header_nav_json";`);
  }

}