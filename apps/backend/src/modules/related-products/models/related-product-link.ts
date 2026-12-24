import { model } from "@medusajs/framework/utils"

/**
 * Directional manual relation source_product_id -> target_product_id (C5.3).
 *
 * Ordering is explicit via `position` (0-based, contiguous). A target that is
 * later deleted/unpublished keeps its row so Admin history survives; the
 * Storefront simply filters it out at read time.
 *
 * Uniqueness is enforced only among ACTIVE rows so a previously removed link
 * can be re-added later (soft-delete friendly).
 */
export default model.define("related_product_link", {
  id: model.id({ prefix: "rplnk" }).primaryKey(),
  source_product_id: model.text().searchable(),
  target_product_id: model.text().searchable(),
  position: model.number().default(0),
}).indexes([
  {
    name: "IDX_related_product_link_source_position",
    on: ["source_product_id", "position"],
    where: "deleted_at IS NULL",
  },
  {
    name: "IDX_related_product_link_source_target_uq",
    on: ["source_product_id", "target_product_id"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])