import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * F13 PHASE 6 — جدول telegram_credential (اعتبارنامه‌های رمزنگاری‌شدهٔ تلگرام)
 * فقط افزاینده؛ هیچ تغییری روی اسکیمای موجود ندارد.
 */
export class Migration20260824180001 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`create table if not exists "telegram_credential" ("id" text not null, "slot" text not null, "bot_token_enc" text null, "relay_secret_enc" text null, "telegram_secrets_key_fp" text null, "api_base" text null, "channel_id" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "telegram_credential_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_credential_slot" ON "telegram_credential" ("slot") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_telegram_credential_slot_uq" ON "telegram_credential" ("slot") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "telegram_credential" cascade;`);
  }
}