import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * G25 — افزودن ستون footer_trust_badges_json (ردیف نمادهای اعتماد و روش‌های
 * پرداخت فوتر، کاملاً قابل‌مدیریت).
 *
 * اسکیما: { version: 2, items: [{ id, type: "image"|"html", title,
 *   image_url, alt, invert, click: "none"|"url"|"page"|"modal",
 *   href, page_handle, modal_image_url, modal_caption, html }] }
 * غیرمخرب: فقط ADD COLUMN اگر وجود ندارد (nullable، بدون default).
 * ۵ فیلد کد قدیمی (footer_*_code) حذف نمی‌شوند — به‌عنوان fallback سطح ۲.
 */
export class Migration20260921100000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" add column if not exists "footer_trust_badges_json" jsonb null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" drop column if exists "footer_trust_badges_json";`);
  }

}