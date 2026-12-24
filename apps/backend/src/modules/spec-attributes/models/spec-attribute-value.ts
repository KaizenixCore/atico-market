import { model } from "@medusajs/framework/utils"
import SpecAttribute from "./spec-attribute"

export default model.define("spec_attribute_value", {
  id: model.id({ prefix: "sval" }).primaryKey(),
  attribute: model.belongsTo(() => SpecAttribute, {
    mappedBy: "values",
  }),
  value: model.text().searchable(),
  slug: model.text().searchable(),
  numeric_value: model.float().nullable(),
  sort_order: model.number().default(0),
}).indexes([
  {
    name: "IDX_spec_attribute_value_attr_slug_uq",
    on: ["attribute_id", "slug"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])
