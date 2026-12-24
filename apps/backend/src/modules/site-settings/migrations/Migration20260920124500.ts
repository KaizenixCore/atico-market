import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * G24 — افزودن ستون header_trust_bar_json (نوار اعتماد هدر:
 * items[{ label, icon }] که icon ∈ {"shield","lock","truck"}).
 * غیرمخرب: فقط ADD COLUMN اگر وجود ندارد (nullable، بدون default).
 */
export class Migration20260920124500 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" add column if not exists "header_trust_bar_json" jsonb null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" drop column if exists "header_trust_bar_json";`);
  }

}