import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260706232349 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "site_setting" ("id" text not null, "site_title" text not null default 'آتیکو مارکت', "site_tagline" text not null default 'آتیکو مارکت | خریدی آسان و مطمئن', "logo_desktop_url" text null, "logo_mobile_url" text null, "favicon_url" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "site_setting_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_site_setting_deleted_at" ON "site_setting" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "site_setting" cascade;`);
  }

}
