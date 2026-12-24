import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * F13.5 PHASE 1 — ستون‌های CHANNEL TRUTH برای telegram_post_map.
 * فقط افزاینده؛ هیچ ستون/داده‌ای حذف نمی‌شود. به استثنای عنوان، این ستون‌ها
 * وضعیت واقعی پست در کانال (حذف/بیگانه/بدون‌دسترسی/نامشخص) را ذخیره می‌کنند.
 */
export class Migration20260827120000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`alter table "telegram_post_map" add column if not exists "channel_state" text not null default 'unknown';`);
    this.addSql(`alter table "telegram_post_map" add column if not exists "verified_at" timestamptz null;`);
    this.addSql(`alter table "telegram_post_map" add column if not exists "verify_error" text null;`);
    this.addSql(`alter table "telegram_post_map" add column if not exists "previous_message_ids" jsonb null;`);
    this.addSql(`create index if not exists "IDX_telegram_post_map_channel_state" on "telegram_post_map" ("channel_state") where deleted_at is null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "IDX_telegram_post_map_channel_state";`);
  }
}