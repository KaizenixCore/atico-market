import { model } from "@medusajs/framework/utils"
import ProductAttributeValue from "./product-attribute-value"

export default model.define("product_attribute", {
  id: model.id({ prefix: "pattr" }).primaryKey(),
  name: model.text().searchable(),
  slug: model.text().searchable().unique(),
  display_type: model.text().default("text"),
  sort_order: model.number().default(0),
  is_active: model.boolean().default(true),
  values: model.hasMany(() => ProductAttributeValue, {
    mappedBy: "attribute",
  }),
}).cascades({
  delete: ["values"],
})
