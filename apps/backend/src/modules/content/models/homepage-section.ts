import { model } from "@medusajs/framework/utils"

/**
 * A single section of the homepage (S1..S11).
 *
 * D1 — unified draft/publish model: `published_data` is what the live site reads,
 * `draft_data` is what the admin edits. Publishing copies draft → published.
 * D2 — `key` is a plain text column; the zod enum lives only in @atico/content-core
 * so adding a 12th section later needs no DB enum migration.
 * D3 — unique index on `key` so only one row exists per section.
 */
export default model.define("homepage_section", {
  id: model.id({ prefix: "hsec" }).primaryKey(),
  key: model.text().searchable(),
  title: model.text().nullable(),
  status: model.text().default("draft"),
  draft_data: model.json().nullable(),
  published_data: model.json().nullable(),
  published_at: model.dateTime().nullable(),
  scheduled_at: model.dateTime().nullable(),
}).indexes([
  {
    name: "IDX_homepage_section_key_uq",
    on: ["key"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])