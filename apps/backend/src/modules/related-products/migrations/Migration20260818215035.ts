import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260818215035 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "related_product_link" ("id" text not null, "source_product_id" text not null, "target_product_id" text not null, "position" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "related_product_link_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_related_product_link_deleted_at" ON "related_product_link" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_related_product_link_source_position" ON "related_product_link" ("source_product_id", "position") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_related_product_link_source_target_uq" ON "related_product_link" ("source_product_id", "target_product_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "related_product_setting" ("id" text not null, "source_product_id" text not null, "mode" text check ("mode" in ('automatic', 'manual', 'hybrid')) not null default 'automatic', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "related_product_setting_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_related_product_setting_deleted_at" ON "related_product_setting" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_related_product_setting_source_uq" ON "related_product_setting" ("source_product_id") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "related_product_link" cascade;`);

    this.addSql(`drop table if exists "related_product_setting" cascade;`);
  }

}
