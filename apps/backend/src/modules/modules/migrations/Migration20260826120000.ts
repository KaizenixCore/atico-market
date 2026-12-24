import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * F13.3 PHASE C — نگاشت یکتای پست محصول (telegram_post_map).
 * برخلاف لاگ، یک ردیف به ازای هر (product_id, chat_id) با bot_id
 * تا ویرایش همان پست ممکن شود، نه پست تکراری. UNIQUE کلید پایگاه تضمین می‌کند.
 */
export class Migration20260826120000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`create table if not exists "telegram_post_map" (
      "id" text not null,
      "product_id" text not null,
      "chat_id" text not null,
      "bot_id" text null,
      "album_message_ids" jsonb null,
      "reply_message_id" bigint null,
      "buttons_message_id" bigint null,
      "caption_hash" text null,
      "media_hash" text null,
      "keyboard_hash" text null,
      "images_count" integer null,
      "plan" text null,
      "last_status" text null,
      "revision" integer not null default 1,
      "created_at" timestamptz not null default now(),
      "updated_at" timestamptz not null default now(),
      "deleted_at" timestamptz null,
      constraint "telegram_post_map_pkey" primary key ("id")
    );`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_telegram_post_map_product_chat"
      ON "telegram_post_map" ("product_id", "chat_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_post_map_bot"
      ON "telegram_post_map" ("bot_id") WHERE deleted_at IS NULL;`);
    // ستون‌های مهاجرت برای جدول قدیمی telegram_product_post (در صورت وجود)
    this.addSql(`alter table "telegram_product_post" add column if not exists "bot_id" text null;`);
    this.addSql(`alter table "telegram_product_post" add column if not exists "reply_message_id" bigint null;`);
    this.addSql(`alter table "telegram_product_post" add column if not exists "last_status" text null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "telegram_post_map" cascade;`);
  }
}