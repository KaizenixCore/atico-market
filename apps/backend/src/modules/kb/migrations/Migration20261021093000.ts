import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/**
 * K1 — `kb_document` table (Atico intelligent knowledge base).
 *
 * SCOPE (non-negotiable): CREATE TABLE + INDEXES only. No data seed, no
 * product sync, no subscriber, no API route — those belong to K2/K3.
 * No existing table is touched, so this migration cannot affect the
 * Chat / Content / Brand / SiteSettings modules.
 *
 * Column types mirror the DML model exactly:
 *   - model.text()         → text
 *   - model.number()       → integer          (stock_quantity)
 *   - model.bigNumber()    → numeric          (price_amount — money, same as
 *                                               supplier.unit_cost_toman)
 *   - model.json()         → jsonb            (fa, tags, categories, attributes,
 *                                               embedding, metadata)
 *   - model.dateTime()     → timestamptz
 *
 * `embedding` is a plain jsonb column on purpose: pgvector is NOT installed
 * in K1 and this migration creates no extension of any kind.
 *
 * Indexes mirror the model's `.indexes([...])` exactly:
 *   - partial UNIQUE (source, source_id) WHERE deleted_at IS NULL
 *       → one live document per source row (the product sync duplicate guard)
 *   - (content_hash)   → the idempotency lookup of the sync
 *   - (status)         → the "live + published" filter of search
 *   - partial UNIQUE (slug) WHERE deleted_at IS NULL
 *       → one live URL per document
 *
 * Idempotent (IF NOT EXISTS on table + indexes) so re-running is safe, and it
 * deliberately avoids `ON CONFLICT ON CONSTRAINT <name>` (same rationale as
 * the content module's migrations).
 */
export class Migration20261021093000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "kb_document" ("id" text not null, "source" text not null default 'manual', "source_id" text null, "content_hash" text not null, "title" text not null, "slug" text null, "body" text null, "search_text" text not null default '', "fa" jsonb null, "tags" jsonb null, "categories" jsonb null, "brand" text null, "sku" text null, "handle" text null, "product_url" text null, "thumbnail" text null, "price_amount" numeric null, "currency_code" text null, "stock_quantity" integer null, "status" text not null default 'draft', "attributes" jsonb null, "embedding" jsonb null, "metadata" jsonb null, "published_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "kb_document_pkey" primary key ("id"));`
    )
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_kb_document_source_uq" ON "kb_document" ("source", "source_id") WHERE deleted_at IS NULL;`
    )
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_kb_document_content_hash" ON "kb_document" ("content_hash");`
    )
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_kb_document_status" ON "kb_document" ("status");`
    )
    this.addSql(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_kb_document_slug_uq" ON "kb_document" ("slug") WHERE deleted_at IS NULL;`
    )
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "kb_document" cascade;`)
  }
}
