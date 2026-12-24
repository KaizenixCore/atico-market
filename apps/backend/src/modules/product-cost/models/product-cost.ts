import { model } from "@medusajs/framework/utils"

/**
 * G59-B1 — admin-only cost data for cost-based pricing.
 *
 * WHY a custom module table (and NOT product/variant metadata):
 *   GET /store/products returns product `metadata` in full whenever the caller
 *   passes `+metadata` (the storefront itself does, see
 *   apps/storefront/src/lib/data/products.ts), and variant `metadata` is part
 *   of the DEFAULT store variant field set. Supplier cost / shipping cost /
 *   profit would therefore be world-readable. This table has no /store route.
 *
 * `variant_id` is nullable: NULL means the cost row is product-level (simple
 * product), non-NULL means it targets one variant.
 *
 * Money columns use model.bigNumber() — the framework's large-number type,
 * which maps to Postgres `numeric` exactly like Medusa's own money columns
 * (price.amount, order_line_item.unit_price). Values are ALWAYS integer toman.
 */
export default model.define("product_cost", {
  id: model.id({ prefix: "pcost" }).primaryKey(),
  product_id: model.text(),
  variant_id: model.text().nullable(),
  /** auto = pricing engine owns the price; manual = admin owns it, engine skips */
  pricing_mode: model.text().default("auto"),
  supplier_name: model.text().nullable(),
  /**
   * G60-A — the structured reference. NULLABLE + additive: when set it wins over
   * the legacy free-text `supplier_name` (kept read-only as a one-release
   * fallback until G60-C backfills). No FK is enforced in DML, matching the
   * plain-text product_id/variant_id convention above.
   */
  supplier_id: model.text().nullable(),
  supplier_cost_toman: model.bigNumber().nullable(),
  shipping_cost_toman: model.bigNumber().default(0).nullable(),
  /** percent = % of (supplier + shipping); fixed = flat toman profit */
  profit_mode: model.text().default("percent"),
  profit_percent: model.bigNumber().nullable(),
  profit_fixed_toman: model.bigNumber().nullable(),
  special_profit_mode: model.text().nullable(),
  special_profit_percent: model.bigNumber().nullable(),
  special_profit_fixed_toman: model.bigNumber().nullable(),
  /** 0 | 100 | 500 | 1000 | 5000 | 10000 — toman rounding step */
  rounding: model.number().default(1000),
  sale_enabled: model.boolean().default(false),
  updated_by: model.text().nullable(),
}).indexes([
  {
    on: ["product_id"],
    where: "deleted_at IS NULL",
  },
  {
    // One cost row per (product, variant). NOTE: Postgres treats NULLs as
    // distinct, so this index alone does NOT dedupe product-level rows
    // (variant_id IS NULL); the admin API upsert is NULL-safe by design
    // (find-then-write) and is the only writer.
    on: ["product_id", "variant_id"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])
