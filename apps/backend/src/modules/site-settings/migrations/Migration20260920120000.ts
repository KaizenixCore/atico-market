import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * G23 — افزودن ستون footer_linkedin (لینک لینکدین فوتر/منوی موبایل).
 * غیرمخرب: فقط ADD COLUMN اگر وجود ندارد (nullable، بدون default).
 */
export class Migration20260920120000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" add column if not exists "footer_linkedin" text null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" drop column if exists "footer_linkedin";`);
  }

}