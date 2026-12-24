import { model } from "@medusajs/framework/utils"
import SpecAttribute from "./spec-attribute"
import SpecAttributeValue from "./spec-attribute-value"

export default model.define("product_spec_attribute_value", {
  id: model.id({ prefix: "psav" }).primaryKey(),
  product_id: model.text().searchable(),
  attribute: model.belongsTo(() => SpecAttribute, {
    mappedBy: undefined,
  }),
  value: model.belongsTo(() => SpecAttributeValue, { mappedBy: undefined }).nullable(),
  custom_value: model.text().nullable(),
  numeric_value: model.float().nullable(),
  sort_order: model.number().default(0),
}).indexes([
  {
    name: "IDX_psav_prod_attr_val_uq",
    on: ["product_id", "attribute_id", "value_id"],
    unique: true,
    where: "deleted_at IS NULL",
  },
  {
    name: "IDX_psav_prod_attr_null_uq",
    on: ["product_id", "attribute_id"],
    unique: true,
    where: "deleted_at IS NULL AND value_id IS NULL",
  },
  {
    name: "IDX_psav_attr_value",
    on: ["attribute_id", "value_id"],
    where: "deleted_at IS NULL",
  },
])
