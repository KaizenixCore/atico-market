import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260929010940 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "sms_log" drop constraint if exists "sms_log_event_order_unique";`);
    this.addSql(`create table if not exists "sms_log" ("id" text not null, "event_key" text not null, "to" text not null, "provider" text null, "pattern_code" text null, "params" jsonb null, "status" text check ("status" in ('queued', 'sent', 'failed', 'skipped')) not null default 'queued', "provider_message_id" text null, "error_code" text null, "error_message" text null, "order_id" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "sms_log_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_sms_log_deleted_at" ON "sms_log" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_sms_log_event_order_unique" ON "sms_log" ("event_key", "order_id") WHERE order_id IS NOT NULL AND deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_sms_log_created_at" ON "sms_log" ("created_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_sms_log_status" ON "sms_log" ("status") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_sms_log_event_key" ON "sms_log" ("event_key") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "sms_log" cascade;`);
  }

}
