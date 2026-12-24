import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * G20 — افزودن ستون footer_hours (ساعات پاسخگویی فوتر).
 * غیرمخرب: فقط ADD COLUMN اگر وجود ندارد (nullable، بدون default)،
 * هیچ DROP/ALTER روی ستون‌های موجود انجام نمی‌شود.
 */
export class Migration20260919120000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" add column if not exists "footer_hours" text null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" drop column if exists "footer_hours";`);
  }

}