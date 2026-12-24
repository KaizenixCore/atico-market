import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/**
 * BS10 — favorites module storage. Idempotent CREATE for the `favorite` table
 * (customer ⇄ product wishlist, used by the Best Sellers card heart and the
 * /store/customers/me/favorites routes). Mirrors the DML model in
 * src/modules/favorites/models/favorite.ts.
 */
export class Migration20260905170000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "favorite" ("id" text not null, "customer_id" text not null, "product_id" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "favorite_pkey" primary key ("id"));`
    )
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_favorite_customer_id" ON "favorite" ("customer_id") WHERE deleted_at IS NULL;`
    )
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_favorite_product_id" ON "favorite" ("product_id") WHERE deleted_at IS NULL;`
    )
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_favorite_customer_product_uq" ON "favorite" ("customer_id", "product_id") WHERE deleted_at IS NULL;`
    )
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "favorite" cascade;`)
  }
}