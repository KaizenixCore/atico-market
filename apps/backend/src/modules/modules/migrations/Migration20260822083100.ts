import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260822083100 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`insert into "module" ("id", "key", "name", "description", "icon", "is_active") select 'modl_telegram_bot', 'telegram_bot', 'ربات تلگرام', 'اتصال فروشگاه به تلگرام برای اطلاع‌رسانی و فروش', 'send', false where not exists (select 1 from "module" where "key" = 'telegram_bot');`);
    this.addSql(`insert into "module" ("id", "key", "name", "description", "icon", "is_active") select 'modl_torob', 'torob', 'ترب', 'همگام‌سازی قیمت و موجودی کالاها با ترب', 'shopping-bag', false where not exists (select 1 from "module" where "key" = 'torob');`);
  }

  override async down(): Promise<void> {
    this.addSql(`delete from "module" where "key" in ('telegram_bot', 'torob');`);
  }

}