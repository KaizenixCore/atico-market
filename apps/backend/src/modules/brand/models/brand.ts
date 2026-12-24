import { model } from "@medusajs/framework/utils"

export default model.define("brand", {
  id: model.id({ prefix: "brnd" }).primaryKey(),
  name: model.text().searchable(),
  logo_url: model.text().nullable(),
  description: model.text().nullable(),
  /**
   * G34 — optional latin-kebab slug for the storefront /brands/:slug page.
   * NULL means "no dedicated page" (Persian-only names cannot auto-slug).
   * A partial unique index (WHERE deleted_at IS NULL) enforces one live URL.
   */
  slug: model.text().nullable(),
  /**
   * G34 — فعال/غیرفعال. Default TRUE. Deactivating hides the brand from the
   * public /store/brands list, the brand page and the storefront brand facets;
   * products keep their metadata.brand and stay purchasable (decision default).
   */
  is_active: model.boolean().default(true),
  /**
   * G45 — explicit display order for the «برندها» homepage carousel.
   * Lower first (sort_order ASC, then name ASC as the stable tie-breaker).
   * Defaults to 0 so every existing/legacy row keeps a deterministic slot and
   * the section works before an admin ever drags a brand into place.
   */
  sort_order: model.number().default(0),
}).indexes([
  {
    name: "IDX_brand_slug_uq",
    on: ["slug"],
    unique: true,
    where: "deleted_at IS NULL",
  },
  // G45 — partial index for the storefront auto-mode ordering query
  // (is_active live rows ordered by sort_order ASC, name ASC).
  {
    name: "IDX_brand_sort_order",
    on: ["sort_order"],
    where: "deleted_at IS NULL",
  },
])