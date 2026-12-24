import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/**
 * S1 — ساخت جدول تنظیمات چت (singleton).
 *
 * ⚠️ دستی نوشته شده (بدون `medusa db:generate chat`): ماژول chat فایل
 * snapshot میکرو-ORM ندارد و ابزار generate ممکن است جداول موجود
 * (chat_conversation / chat_message) را دوباره تولید کند.
 *
 * ساختار با model.define در models/chat-setting.ts هماهنگ است:
 *  - is_enabled      : boolean, default true  (چت تا وقتی ردیف نباشد فعال می‌ماند)
 *  - timezone        : text, default 'Asia/Tehran'
 *  - business_hours  : jsonb (شکل { day: {enabled, from, to} } — اعتبارسنجی در S2/zod)
 *  - social_links    : jsonb (آرایه {platform, url})
 *
 * ستون‌های created_at/updated_at/deleted_at صریح ساخته می‌شوند تا migration
 * مستقل از مکانیزم اضافه‌شدهٔ بعدی اجرا شود (الگوی sms/site-settings/chat).
 */
export class Migration20261017210400 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`create table if not exists "chat_setting" ("id" text not null, "is_enabled" boolean not null default true, "welcome_message" text null, "timezone" text not null default 'Asia/Tehran', "business_hours" jsonb null, "offline_message" text null, "contact_phone" text null, "social_links" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "chat_setting_pkey" primary key ("id"));`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_chat_setting_deleted_at" ON "chat_setting" ("deleted_at") WHERE deleted_at IS NULL;`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "chat_setting" cascade;`)
  }
}
