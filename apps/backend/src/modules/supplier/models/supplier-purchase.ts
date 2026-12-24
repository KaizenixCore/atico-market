import { model } from "@medusajs/framework/utils"

/**
 * G60-A — purchase history per supplier (ADMIN-ONLY).
 *
 * Plain-text FKs (`supplier_id`, `variant_id`) follow the product_cost
 * convention (models/product-cost.ts:20-39) — no Medusa link is used; the API
 * resolves names explicitly. `purchased_at` is NOT NULL: the writer always
 * supplies it (no DB-side default is relied upon).
 *
 * Money column uses model.bigNumber() → Postgres `numeric`, exactly like
 * product_cost.supplier_cost_toman; values are ALWAYS integer toman.
 */
export default model.define("supplier_purchase", {
  id: model.id({ prefix: "spur" }).primaryKey(),
  supplier_id: model.text(),
  variant_id: model.text(),
  quantity: model.number().default(1),
  unit_cost_toman: model.bigNumber().nullable(),
  purchased_at: model.dateTime(),
  invoice_no: model.text().nullable(),
  notes: model.text().nullable(),
}).indexes([
  {
    on: ["supplier_id"],
    where: "deleted_at IS NULL",
  },
  {
    on: ["variant_id"],
    where: "deleted_at IS NULL",
  },
])
