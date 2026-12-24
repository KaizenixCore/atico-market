import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/**
 * ATICO-CHAT-P1 — ساخت جداول گفتگو و پیام چت.
 *
 * ⚠️ این migration هنوز اجرا نشده است (اجازه اجرای migration روی
 * دیتابیس زنده نیاز به تأیید جداگانه دارد). ساختار دقیق آن با
 * تعاریف مدل در models/ هماهنگ است:
 *
 *  - chat_conversation: شناسه مالکیت (customer_id یا guest_token تصادفی)،
 *    وضعیت ماشین حالت، شمارنده‌های خوانده‌نشده.
 *  - chat_message: نقش/متن/وضعیت ارسال + کلید یکیت idempotency.
 *
 * نکته: ستون‌های created_at/updated_at/deleted_at توسط Medusa به‌صورت
 * خودکار مدیریت می‌شوند و اینجا صریح ساخته می‌شوند تا migration
 * مستقل از مکانیزم اضافه‌شدهٔ بعدی اجرا شود (الگوی موجود در
 * ماژول sms همین کار را می‌کند).
 *
 * پیش‌فرض status برابر 'awaiting_operator' است چون در فاز ۱ AI
 * خاموش است و هر گفتگوی جدید در انتظار اپراتور شروع می‌شود.
 */
export class Migration20261008124100 extends Migration {
  override async up(): Promise<void> {
    // ── chat_conversation ────────────────────────────────────────────────
    this.addSql(`alter table if exists "chat_conversation" drop constraint if exists "chat_conversation_pkey";`)
    this.addSql(`create table if not exists "chat_conversation" ("id" text not null, "customer_id" text null, "guest_token" text null, "guest_display_name" text null, "subject" text null, "status" text check ("status" in ('ai_active', 'awaiting_operator', 'operator_active', 'closed')) not null default 'awaiting_operator', "ai_enabled" boolean not null default false, "assigned_admin_id" text null, "last_message_at" timestamptz null, "unread_customer" integer not null default 0, "unread_admin" integer not null default 0, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "chat_conversation_pkey" primary key ("id"));`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_chat_conversation_deleted_at" ON "chat_conversation" ("deleted_at") WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_chat_conversation_guest_token_unique" ON "chat_conversation" ("guest_token") WHERE guest_token IS NOT NULL AND deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_chat_conversation_customer_id" ON "chat_conversation" ("customer_id") WHERE customer_id IS NOT NULL AND deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_chat_conversation_status" ON "chat_conversation" ("status") WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_chat_conversation_last_message_at" ON "chat_conversation" ("last_message_at") WHERE deleted_at IS NULL;`)

    // ── chat_message ─────────────────────────────────────────────────────
    // conversation_id به‌تنهایی unique نیست؛ فقط ترکیب
    // (conversation_id, client_message_id) یکیت است تا تلاش مجدد
    // مرورگر پیام تکراری ثبت نکند.
    this.addSql(`alter table if exists "chat_message" drop constraint if exists "chat_message_pkey";`)
    this.addSql(`create table if not exists "chat_message" ("id" text not null, "conversation_id" text not null, "role" text check ("role" in ('customer', 'operator', 'system')) not null, "content" text not null, "content_html" text null, "status" text check ("status" in ('sent', 'delivered', 'failed')) not null default 'sent', "client_message_id" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "chat_message_pkey" primary key ("id"));`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_chat_message_deleted_at" ON "chat_message" ("deleted_at") WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_chat_message_conv_client_unique" ON "chat_message" ("conversation_id", "client_message_id") WHERE client_message_id IS NOT NULL AND deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_chat_message_conversation_id" ON "chat_message" ("conversation_id") WHERE deleted_at IS NULL;`)
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_chat_message_created_at" ON "chat_message" ("created_at") WHERE deleted_at IS NULL;`)

    // کلید خارجی: حذف گفتگو، پیام‌هایش را هم حذف می‌کند (cascade).
    this.addSql(`alter table if exists "chat_message" drop constraint if exists "chat_message_conversation_id_foreign";`)
    this.addSql(`alter table if exists "chat_message" add constraint "chat_message_conversation_id_foreign" foreign key ("conversation_id") references "chat_conversation" ("id") on delete cascade;`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "chat_message" cascade;`)
    this.addSql(`drop table if exists "chat_conversation" cascade;`)
  }
}
