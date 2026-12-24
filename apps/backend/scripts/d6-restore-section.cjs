/**
 * R6 Priority-0 — restore the amazing_offers section to a VISIBLE state.
 *
 * Root cause of the outage: the published sale window expired
 * (sale_ends_at = 2026-09-03T17:06:32.938Z, now = 2026-09-04), and
 * die storefront hides the section by design once the window passes.
 *
 * This script ONLY extends sale_ends_at (draft + published) into the future;
 * every other field (including the live editor's current promo image) is preserved byte-for-byte.
 */
const fs = require("fs")

const envTxt = fs.readFileSync("/opt/atico/my-medusa-store/apps/backend/.env", "utf8")
let db = ""
for (const line of envTxt.split("\n")) {
  if (line.startsWith("DATABASE_URL=")) db = line.slice(13).trim()
}

const { Client } = require("/opt/atico/my-medusa-store/node_modules/pg")

;(async () => {
  const c = new Client({ connectionString: db })
  await c.connect()

  const r = await c.query(
    "SELECT key, status, draft_data, published_data FROM homepage_section " +
    "WHERE key = $1",
    ["amazing_offers"]
  )
  if (r.rows.length === 0) { console.error("NO_ROW amazing_offers"); await c.end(); process.exit(1) }

  const row = r.rows[0]
  const newEndsAt = new Date(Date.now() + 21 * 86400 * 1000).toISOString()  // now + 21 days

  const mkSettings = (blob) => {
    const obj = blob && typeof blob === "object" ? blob : {}
    const settings = obj.settings && typeof obj.settings === "object" ? obj.settings : {}
    return JSON.parse(JSON.stringify({ ...obj, settings: { ...settings, sale_ends_at: newEndsAt } }))
  }

  const newDraft = mkSettings(row.draft_data)
  const newPublished = mkSettings(row.published_data)

  await c.query(
    "UPDATE homepage_section SET draft_data = $1, published_data = $2 WHERE key = $3",
    [JSON.stringify(newDraft), JSON.stringify(newPublished), "amazing_offers"]
  )

  console.log("EXTENDED sale_ends_at ->", newEndsAt)
  console.log("OLD published.sale_ends_at ->", row.published_data?.settings?.sale_ends_at)
  await c.end()
})().catch((e) => { console.error("ERR", e.message); process.exit(1) })