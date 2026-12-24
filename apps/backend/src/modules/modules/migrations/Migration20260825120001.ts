import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * F13.2 PHASE 4 — جدول نگاشت یکتای پست محصول (telegram_product_post).
 * برخلاف telegram_post_log (تاریخچه)، این نگاشت یکتا (product_id, chat_id) است
 * تا «ویرایش همان پست» (upsert) به‌جای پست تکراری ممکن شود.
 * فقط افزاینده؛ به جداول موجود دست نمی‌زند.
 */
export class Migration20260825120001 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`create table if not exists "telegram_product_post" (
      "id" text not null,
      "product_id" text not null,
      "chat_id" text not null,
      "album_message_ids" jsonb null,
      "buttons_message_id" bigint null,
      "message_id" text null,
      "caption_hash" text null,
      "media_hash" text null,
      "keyboard_hash" text null,
      "images_count" integer null,
      "plan" text null,
      "last_published_at" timestamptz null,
      "last_edited_at" timestamptz null,
      "revision" integer not null default 1,
      "created_at" timestamptz not null default now(),
      "updated_at" timestamptz not null default now(),
      "deleted_at" timestamptz null,
      constraint "telegram_product_post_pkey" primary key ("id")
    );`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_telegram_product_post_product_chat"
      ON "telegram_product_post" ("product_id", "chat_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_product_post_deleted_at"
      ON "telegram_product_post" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "telegram_product_post" cascade;`);
  }
}