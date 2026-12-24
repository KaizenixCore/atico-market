import { model } from "@medusajs/framework/utils"
import SpecAttribute from "./spec-attribute"

export default model.define("spec_attribute_group", {
  id: model.id({ prefix: "sagr" }).primaryKey(),
  name: model.text().searchable(),
  slug: model.text().searchable(),
  sort_order: model.number().default(0),
  attributes: model.hasMany(() => SpecAttribute, {
    mappedBy: "group",
  }),
}).indexes([
  {
    name: "IDX_spec_attribute_group_slug_uq",
    on: ["slug"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])
