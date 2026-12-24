import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260808215440 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "spec_attribute_group" ("id" text not null, "name" text not null, "slug" text not null, "sort_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "spec_attribute_group_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_spec_attribute_group_deleted_at" ON "spec_attribute_group" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_spec_attribute_group_slug_uq" ON "spec_attribute_group" ("slug") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "spec_attribute" ("id" text not null, "group_id" text not null, "name" text not null, "slug" text not null, "type" text check ("type" in ('select', 'multiselect', 'text', 'number', 'boolean')) not null default 'text', "unit" text null, "is_filterable" boolean not null default false, "is_visible" boolean not null default true, "sort_order" integer not null default 0, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "spec_attribute_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_spec_attribute_group_id" ON "spec_attribute" ("group_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_spec_attribute_deleted_at" ON "spec_attribute" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_spec_attribute_slug_uq" ON "spec_attribute" ("slug") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "spec_attribute_value" ("id" text not null, "attribute_id" text not null, "value" text not null, "slug" text not null, "numeric_value" real null, "sort_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "spec_attribute_value_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_spec_attribute_value_attribute_id" ON "spec_attribute_value" ("attribute_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_spec_attribute_value_deleted_at" ON "spec_attribute_value" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_spec_attribute_value_attr_slug_uq" ON "spec_attribute_value" ("attribute_id", "slug") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "product_spec_attribute_value" ("id" text not null, "product_id" text not null, "attribute_id" text not null, "value_id" text null, "custom_value" text null, "numeric_value" real null, "sort_order" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "product_spec_attribute_value_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_spec_attribute_value_attribute_id" ON "product_spec_attribute_value" ("attribute_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_spec_attribute_value_value_id" ON "product_spec_attribute_value" ("value_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_spec_attribute_value_deleted_at" ON "product_spec_attribute_value" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_psav_prod_attr_val_uq" ON "product_spec_attribute_value" ("product_id", "attribute_id", "value_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_psav_prod_attr_null_uq" ON "product_spec_attribute_value" ("product_id", "attribute_id") WHERE deleted_at IS NULL AND value_id IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_psav_attr_value" ON "product_spec_attribute_value" ("attribute_id", "value_id") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "spec_attribute" add constraint "spec_attribute_group_id_foreign" foreign key ("group_id") references "spec_attribute_group" ("id") on update cascade;`);

    this.addSql(`alter table if exists "spec_attribute_value" add constraint "spec_attribute_value_attribute_id_foreign" foreign key ("attribute_id") references "spec_attribute" ("id") on update cascade;`);

    this.addSql(`alter table if exists "product_spec_attribute_value" add constraint "product_spec_attribute_value_attribute_id_foreign" foreign key ("attribute_id") references "spec_attribute" ("id") on update cascade;`);
    this.addSql(`alter table if exists "product_spec_attribute_value" add constraint "product_spec_attribute_value_value_id_foreign" foreign key ("value_id") references "spec_attribute_value" ("id") on update cascade;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "spec_attribute" drop constraint if exists "spec_attribute_group_id_foreign";`);

    this.addSql(`alter table if exists "spec_attribute_value" drop constraint if exists "spec_attribute_value_attribute_id_foreign";`);

    this.addSql(`alter table if exists "product_spec_attribute_value" drop constraint if exists "product_spec_attribute_value_attribute_id_foreign";`);

    this.addSql(`alter table if exists "product_spec_attribute_value" drop constraint if exists "product_spec_attribute_value_value_id_foreign";`);

    this.addSql(`drop table if exists "spec_attribute_group" cascade;`);

    this.addSql(`drop table if exists "spec_attribute" cascade;`);

    this.addSql(`drop table if exists "spec_attribute_value" cascade;`);

    this.addSql(`drop table if exists "product_spec_attribute_value" cascade;`);
  }

}
