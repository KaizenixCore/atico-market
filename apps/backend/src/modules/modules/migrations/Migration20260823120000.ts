import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * F13 — جداول new ماژول تلگرام (فقط افزاینده؛ هیچ تغییری روی اسکیمای موجود)
 */
export class Migration20260823120000 extends Migration {
  override async up(): Promise<void> {
    // ─── صف ارسال محصولات به کانال ──
    this.addSql(`create table if not exists "telegram_queue_item" ("id" text not null, "product_id" text not null, "title" text not null, "thumbnail" text null, "handle" text null, "status" text not null default 'pending', "send_attempts" integer not null default 0, "last_error" text null, "telegram_message_id" text null, "chat_id" text null, "sent_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "telegram_queue_item_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_queue_product_id" ON "telegram_queue_item" ("product_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_queue_status" ON "telegram_queue_item" ("status") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_queue_deleted_at" ON "telegram_queue_item" ("deleted_at") WHERE deleted_at IS NULL;`);

    // ─── لاگ سبک رویدادهای مهم ──
    this.addSql(`create table if not exists "telegram_log" ("id" text not null, "event_type" text not null, "event_name" text null, "message" text null, "detail" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "telegram_log_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_log_created_at" ON "telegram_log" ("created_at" DESC) WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_log_event_type" ON "telegram_log" ("event_type") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_log_deleted_at" ON "telegram_log" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "telegram_log" cascade;`);
    this.addSql(`drop table if exists "telegram_queue_item" cascade;`);
  }
}