import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20260827213200 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `insert into "module" ("id", "key", "name", "description", "icon", "is_active") select 'modl_content_engine', 'content_engine', 'موتور محتوا', 'مدیریت صفحات، برگه‌ها و بخش‌های صفحهٔ اصلی', 'layout-widget', false where not exists (select 1 from "module" where "key" = 'content_engine');`
    )
  }

  override async down(): Promise<void> {
    this.addSql(`delete from "module" where "key" = 'content_engine';`)
  }
}