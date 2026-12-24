import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260708143222 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" add column if not exists "footer_samandehi_code" text null, add column if not exists "footer_aqayepardakht_code" text null;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "site_setting" drop column if exists "footer_samandehi_code", drop column if exists "footer_aqayepardakht_code";`);
  }

}
