import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * G60-A — supplier + supplier_purchase tables.
 * ADDITIVE ONLY. Reversible via down() (drops both tables).
 * Mirrors the raw-SQL style of
 * modules/product-cost/migrations/Migration20260930052326.ts.
 */
export class Migration20261001040000 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "supplier" ("id" text not null, "name" text not null, "phone" text null, "address" text null, "notes" text null, "is_active" boolean not null default true, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "supplier_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_supplier_name_unique" ON "supplier" ("name") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_supplier_is_active" ON "supplier" ("is_active") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_supplier_deleted_at" ON "supplier" ("deleted_at");`);

    this.addSql(`create table if not exists "supplier_purchase" ("id" text not null, "supplier_id" text not null, "variant_id" text not null, "quantity" integer not null default 1, "unit_cost_toman" numeric null, "purchased_at" timestamptz not null, "invoice_no" text null, "notes" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "supplier_purchase_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_supplier_purchase_supplier_id" ON "supplier_purchase" ("supplier_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_supplier_purchase_variant_id" ON "supplier_purchase" ("variant_id") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "supplier_purchase" cascade;`);
    this.addSql(`drop table if exists "supplier" cascade;`);
  }

}
