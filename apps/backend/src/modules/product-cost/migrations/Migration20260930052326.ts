import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20260930052326 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "product_cost" drop constraint if exists "product_cost_product_id_variant_id_unique";`);
    this.addSql(`create table if not exists "product_cost" ("id" text not null, "product_id" text not null, "variant_id" text null, "pricing_mode" text not null default 'auto', "supplier_name" text null, "supplier_cost_toman" numeric null, "shipping_cost_toman" numeric null default 0, "profit_mode" text not null default 'percent', "profit_percent" numeric null, "profit_fixed_toman" numeric null, "special_profit_mode" text null, "special_profit_percent" numeric null, "special_profit_fixed_toman" numeric null, "rounding" integer not null default 1000, "sale_enabled" boolean not null default false, "updated_by" text null, "raw_supplier_cost_toman" jsonb null, "raw_shipping_cost_toman" jsonb null default '{"value":"0","precision":20}', "raw_profit_percent" jsonb null, "raw_profit_fixed_toman" jsonb null, "raw_special_profit_percent" jsonb null, "raw_special_profit_fixed_toman" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "product_cost_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_cost_deleted_at" ON "product_cost" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_cost_product_id" ON "product_cost" ("product_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_product_cost_product_id_variant_id_unique" ON "product_cost" ("product_id", "variant_id") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "product_cost" cascade;`);
  }

}
