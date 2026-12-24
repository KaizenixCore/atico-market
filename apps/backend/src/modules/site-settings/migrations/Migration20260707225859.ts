import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260707225859 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" add column if not exists "footer_about_text" text null, add column if not exists "footer_copyright_text" text null, add column if not exists "footer_phone" text null, add column if not exists "footer_email" text null, add column if not exists "footer_address" text null, add column if not exists "footer_instagram" text null, add column if not exists "footer_telegram" text null, add column if not exists "footer_whatsapp" text null, add column if not exists "footer_enamad_code" text null, add column if not exists "footer_zarinpal_code" text null, add column if not exists "footer_trust_badges_html" text null, add column if not exists "footer_links_json" jsonb null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" drop column if exists "footer_about_text", drop column if exists "footer_copyright_text", drop column if exists "footer_phone", drop column if exists "footer_email", drop column if exists "footer_address", drop column if exists "footer_instagram", drop column if exists "footer_telegram", drop column if exists "footer_whatsapp", drop column if exists "footer_enamad_code", drop column if exists "footer_zarinpal_code", drop column if exists "footer_trust_badges_html", drop column if exists "footer_links_json";`);
  }

}
