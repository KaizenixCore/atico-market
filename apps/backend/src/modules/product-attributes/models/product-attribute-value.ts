import { model } from "@medusajs/framework/utils"
import ProductAttribute from "./product-attribute"

export default model.define("product_attribute_value", {
  id: model.id({ prefix: "pval" }).primaryKey(),
  attribute: model.belongsTo(() => ProductAttribute, {
    mappedBy: "values",
  }),
  value: model.text().searchable(),
  slug: model.text().searchable(),
  color_hex: model.text().nullable(),
  image_url: model.text().nullable(),
  sort_order: model.number().default(0),
  is_active: model.boolean().default(true),
}).indexes([
  {
    on: ["attribute_id", "slug"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])
