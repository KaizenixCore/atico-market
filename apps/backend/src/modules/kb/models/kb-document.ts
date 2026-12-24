import { model } from "@medusajs/framework/utils"

/**
 * K1 — `kb_document` — the single table of the Atico intelligent knowledge base.
 *
 * TWO SOURCES, ONE TABLE:
 *   1) manual   → FAQ / policies / hand-written articles (source_id = NULL)
 *   2) product  → auto-synced Medusa products (source_id = product id)
 *
 * D1 — `source` + `source_id` identify the origin. A PARTIAL UNIQUE index on
 *   (source, source_id) WHERE deleted_at IS NULL guarantees "one live document
 *   per source row" at the DB level, so a re-sync can never create duplicates.
 *
 * D2 — `content_hash` (sha256 of the normalized payload) is the idempotency
 *   key for re-processing: if the hash did not change, the document is
 *   untouched (no write, no re-embedding). It is NOT unique — two different
 *   sources may legitimately hold identical text.
 *
 * D3 — `search_text` holds the NORMALIZED (see lib/kb/pure.ts normalizeFa)
 *   concatenation of every searchable field, so search is a single ILIKE on
 *   one column. A trigram index can be added later WITHOUT touching the model
 *   (pg_trgm is available but intentionally NOT installed in K1).
 *
 * D4 — `embedding` is a plain jsonb column (nullable). pgvector is NOT a
 *   dependency of K1: when the vector column becomes real, the payload shape
 *   does not change, only the column type does.
 *
 * D5 — money columns use model.bigNumber() → Postgres `numeric`, exactly like
 *   the supplier module's `unit_cost_toman`. Values are filled in K2 from the
 *   pricing module; in K1 the columns exist but stay NULL.
 */
export default model.define("kb_document", {
  id: model.id({ prefix: "kbd" }).primaryKey(),

  /**
   * Source discriminator: "manual" (FAQ / policy / article) or "product"
   * (auto-synced from the Medusa product module).
   */
  source: model.text().default("manual"),

  /**
   * The id of the source row (the Medusa product id for source = "product").
   * NULL for manual documents.
   */
  source_id: model.text().nullable(),

  /**
   * sha256 (hex) of the normalized source payload. Used to skip re-processing
   * when nothing meaningful changed.
   */
  content_hash: model.text(),

  /** Human title — also the primary label in the admin list. */
  title: model.text().searchable(),

  /** Optional stable URL segment. Unique per live document. */
  slug: model.text().nullable(),

  /**
   * The main body text. For products it is the assembled description /
   * short_description / metadata prose; for manual documents the article text.
   */
  body: model.text().nullable(),

  /**
   * Normalized, concatenated searchable text (title + body + tags + categories
   * + brand + fa + attributes). This is the ONLY column ILIKE touches.
   */
  search_text: model.text().default(""),

  /**
   * Structured FAQ entries: [{ question, answer }]. Kept as jsonb so the
   * storefront can render an accordion without parsing the body.
   */
  fa: model.json().nullable(),

  /** Tag values (product tags, or manual topic tags). */
  tags: model.json().nullable(),

  /** Category path values (product categories, or manual categories). */
  categories: model.json().nullable(),

  /** Brand name — from the brand module for products, free text for manual. */
  brand: model.text().nullable(),

  /** Product SKU / variant SKU. NULL for manual documents. */
  sku: model.text().nullable(),

  /** Medusa product handle (stable storefront URL segment). */
  handle: model.text().nullable(),

  /** Absolute storefront URL of the source product. */
  product_url: model.text().nullable(),

  /** Thumbnail URL. */
  thumbnail: model.text().nullable(),

  /** Price amount in the smallest unit of `currency_code`. Filled in K2. */
  price_amount: model.bigNumber().nullable(),

  /** ISO currency code of `price_amount`. Filled in K2. */
  currency_code: model.text().nullable(),

  /** Available stock quantity. Filled in K2 from the inventory module. */
  stock_quantity: model.number().nullable(),

  /**
   * Editorial status: "draft" | "published" | "archived".
   * Only "published" rows are exposed to the storefront and to search.
   */
  status: model.text().default("draft"),

  /**
   * Domain-specific attributes (K1 amendment):
   *   hair_type, skin_type, concerns, key_ingredients, usage, warnings
   * All optional; the shape is a flat object of string | string[] values.
   */
  attributes: model.json().nullable(),

  /**
   * Embedding vector payload (jsonb, nullable). Kept extension-agnostic on
   * purpose: pgvector is NOT installed in K1, so no vector extension is
   * required to create, migrate or query this table.
   */
  embedding: model.json().nullable(),

  /** Free-form extra data. */
  metadata: model.json().nullable(),

  published_at: model.dateTime().nullable(),
}).indexes([
  {
    // One live document per source row — the DB-level duplicate guard for
    // the product sync (a re-sync UPDATEs the existing row, never inserts).
    name: "IDX_kb_document_source_uq",
    on: ["source", "source_id"],
    unique: true,
    where: "deleted_at IS NULL",
  },
  {
    // Idempotency lookup: "has this source payload changed?".
    name: "IDX_kb_document_content_hash",
    on: ["content_hash"],
  },
  {
    // The search entrypoint filters live + published rows.
    name: "IDX_kb_document_status",
    on: ["status"],
  },
  {
    // One live URL per document.
    name: "IDX_kb_document_slug_uq",
    on: ["slug"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])
