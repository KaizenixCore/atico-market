import { model } from "@medusajs/framework/utils"

/**
 * G60-A — supplier master data for cost-based pricing.
 *
 * ADMIN-ONLY: there is no /store route that imports this module, so a supplier
 * name can never appear in a storefront payload (cost/profit stay admin-only,
 * same rationale as modules/product-cost/models/product-cost.ts:6-11).
 *
 * Soft delete: `deleted_at` (implicit Medusa DML column) powers the
 * «بایگانیشده» tab — rows are archived with softDelete/restore and are only
 * physically removed by the guarded hard-delete route (409 while referenced).
 * `is_active` is the business on/off flag (inactive suppliers stay archived out
 * of the pricing combobox but are not deleted).
 */
export default model.define("supplier", {
  id: model.id({ prefix: "sup" }).primaryKey(),
  name: model.text(),
  phone: model.text().nullable(),
  address: model.text().nullable(),
  notes: model.text().nullable(),
  is_active: model.boolean().default(true),
}).indexes([
  // Unique among NON-deleted suppliers — a soft-deleted name may be reused.
  // Same partial-index convention as product_cost (models/product-cost.ts:40-53).
  {
    on: ["name"],
    unique: true,
    where: "deleted_at IS NULL",
  },
  {
    on: ["is_active"],
    where: "deleted_at IS NULL",
  },
])
