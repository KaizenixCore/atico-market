import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261010083340 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" add column if not exists "footer_banner_image" text null, add column if not exists "footer_trust_badges_json" jsonb null, add column if not exists "header_nav_json" jsonb null, add column if not exists "header_trust_bar_json" jsonb null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" drop column if exists "footer_banner_image", drop column if exists "footer_trust_badges_json", drop column if exists "header_nav_json", drop column if exists "header_trust_bar_json";`);
  }

}
