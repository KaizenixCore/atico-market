import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260822083000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "module" ("id" text not null, "key" text not null, "name" text not null, "description" text null, "icon" text null, "is_active" boolean not null default false, "config" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "module_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_module_deleted_at" ON "module" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_module_key_uq" ON "module" ("key") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "module" cascade;`);
  }

}