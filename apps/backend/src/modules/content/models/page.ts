import { model } from "@medusajs/framework/utils"

/**
 * A single CMS-managed page (e.g. /about, /blog, /contact, /rules).
 *
 * D1 — unified draft/publish model, mirroring `homepage_section`:
 *   `published_data` is what the live storefront reads,
 *   `draft_data` is what the admin edits. Publishing copies draft → published.
 * D2 — `status` is a plain text column (draft | published | unpublished);
 *   the enum lives only in code so adding/renaming states needs no DB enum
 *   migration (same rationale as homepage_section.key).
 * D3 — unique PARTIAL index on `slug` (WHERE deleted_at IS NULL) enforces
 *   "one live URL per page" at the DB level — not just app-level validation.
 *
 * Security model (non-negotiable): body content lives in `draft_data` /
 * `published_data` as a JSON array of TYPED blocks — never raw code. The
 * storefront renders them through a fixed whitelisted block renderer.
 */
export default model.define("page", {
  id: model.id({ prefix: "page" }).primaryKey(),
  title: model.text().searchable(),
  slug: model.text().searchable(),
  status: model.text().default("draft"),
  draft_data: model.json().nullable(),
  published_data: model.json().nullable(),
  show_header: model.boolean().default(true),
  show_footer: model.boolean().default(true),
  seo: model.json().nullable(),
  published_at: model.dateTime().nullable(),
  created_by: model.text().nullable(),
}).indexes([
  {
    name: "IDX_page_slug_uq",
    on: ["slug"],
    unique: true,
    where: "deleted_at IS NULL",
  },
  {
    name: "IDX_page_status",
    on: ["status"],
  },
])