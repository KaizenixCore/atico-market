import { model } from "@medusajs/framework/utils"
import SpecAttributeGroup from "./spec-attribute-group"
import SpecAttributeValue from "./spec-attribute-value"

export default model.define("spec_attribute", {
  id: model.id({ prefix: "sattr" }).primaryKey(),
  group: model.belongsTo(() => SpecAttributeGroup, {
    mappedBy: "attributes",
    nullable: true,
  }),
  name: model.text().searchable(),
  slug: model.text().searchable(),
  type: model.enum(["select", "multiselect", "text", "number", "boolean"]).default("text"),
  unit: model.text().nullable(),
  is_filterable: model.boolean().default(false),
  is_visible: model.boolean().default(true),
  sort_order: model.number().default(0),
  metadata: model.json().nullable(),
  values: model.hasMany(() => SpecAttributeValue, {
    mappedBy: "attribute",
  }),
}).indexes([
  {
    name: "IDX_spec_attribute_slug_uq",
    on: ["slug"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])
