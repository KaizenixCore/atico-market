import { model } from "@medusajs/framework/utils"

/**
 * One effective related-products setting per source product (C5.3).
 *
 * The mode is persisted independently from the manual links — "manual with
 * zero selections" and "automatic" are different states, and mode is never
 * inferred from whether the manual list is empty. A product with no setting
 * row resolves as `automatic` (backward compatible with same-category logic).
 */
export default model.define("related_product_setting", {
  id: model.id({ prefix: "rpset" }).primaryKey(),
  source_product_id: model.text().searchable(),
  mode: model
    .enum(["automatic", "manual", "hybrid"])
    .default("automatic"),
}).indexes([
  {
    name: "IDX_related_product_setting_source_uq",
    on: ["source_product_id"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])