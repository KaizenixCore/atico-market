import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/**
 * Faz ۴ — افزودن ستون‌های تنظیمات هوش مصنوعی به جدول chat_setting.
 *
 * دلایلAdd:
 *   - ai_enabled / ai_model / ai_base_url / ai_system_prompt:
 *     پیکربندی پاسخ AI از طریق پنل ادمین.
 *   - ai_max_tokens / ai_temperature: کنترل تولید پاسخ.
 *   - ai_cap_type / ai_cap_daily / ai_cap_monthly: سقف مصرف روزانه/ماهانه.
 *   - ai_reply_delay_seconds: تأخیر پاسخ خودکار وقتی اپراتور پاسخ نمی‌دهد.
 *
 * Idempotent (ADD COLUMN IF NOT EXISTS) تا اجرا مجدد ایمن باشد.
 * فقط در dev اجرا شود.
 */
export class Migration20261026093000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `alter table "chat_setting" add column if not exists "ai_enabled" boolean not null default true;`
    )
    this.addSql(
      `alter table "chat_setting" add column if not exists "ai_model" text null;`
    )
    this.addSql(
      `alter table "chat_setting" add column if not exists "ai_base_url" text null;`
    )
    this.addSql(
      `alter table "chat_setting" add column if not exists "ai_system_prompt" text null;`
    )
    this.addSql(
      `alter table "chat_setting" add column if not exists "ai_max_tokens" integer null;`
    )
    this.addSql(
      `alter table "chat_setting" add column if not exists "ai_temperature" double precision null;`
    )
    this.addSql(
      `alter table "chat_setting" add column if not exists "ai_cap_type" text null;`
    )
    this.addSql(
      `alter table "chat_setting" add column if not exists "ai_cap_daily" integer null;`
    )
    this.addSql(
      `alter table "chat_setting" add column if not exists "ai_cap_monthly" integer null;`
    )
    this.addSql(
      `alter table "chat_setting" add column if not exists "ai_reply_delay_seconds" integer null;`
    )
  }

  override async down(): Promise<void> {
    this.addSql(`alter table "chat_setting" drop column if exists "ai_enabled";`)
    this.addSql(`alter table "chat_setting" drop column if exists "ai_model";`)
    this.addSql(`alter table "chat_setting" drop column if exists "ai_base_url";`)
    this.addSql(`alter table "chat_setting" drop column if exists "ai_system_prompt";`)
    this.addSql(`alter table "chat_setting" drop column if exists "ai_max_tokens";`)
    this.addSql(`alter table "chat_setting" drop column if exists "ai_temperature";`)
    this.addSql(`alter table "chat_setting" drop column if exists "ai_cap_type";`)
    this.addSql(`alter table "chat_setting" drop column if exists "ai_cap_daily";`)
    this.addSql(`alter table "chat_setting" drop column if exists "ai_cap_monthly";`)
    this.addSql(
      `alter table "chat_setting" drop column if exists "ai_reply_delay_seconds";`
    )
  }
}