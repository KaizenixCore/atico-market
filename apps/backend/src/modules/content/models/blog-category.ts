import { model } from "@medusajs/framework/utils"

/**
 * A blog category (e.g. «راهنمای خرید», «مراقبت پوست»).
 *
 * G48 — mirrors the Pages module conventions: real queryable columns, plain
 * text slug with a PARTIAL unique index (WHERE deleted_at IS NULL) so the URL
 * `/blog?category=<slug>` is unique while soft-deleted rows free the slug
 * immediately. `sort_order` is the admin-controlled display order.
 */
export default model.define("blog_category", {
  id: model.id({ prefix: "bcat" }).primaryKey(),
  title: model.text().searchable(),
  slug: model.text().searchable(),
  description: model.text().nullable(),
  sort_order: model.number().default(0),
}).indexes([
  {
    name: "IDX_blog_category_slug_uq",
    on: ["slug"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])
