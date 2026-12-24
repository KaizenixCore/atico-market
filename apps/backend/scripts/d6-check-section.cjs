/**
 * R6 Priority-0 — read-only probe of the amazing_offers homepage_section row.
 * Verifies published_data/draft_data are valid JSON and prints the effective sale window.
 */
const fs = require("fs")

const envTxt = fs.readFileSync("/opt/atico/my-medusa-store/apps/backend/.env", "utf8")
let db = ""
for (const line of envTxt.split("\n")) {
  if (line.startsWith("DATABASE_URL=")) db = line.slice(13).trim()
}

const { Client } = require("/opt/atico/my-medusa-store/node_modules/pg")

function summarize(blob, label) {
  if (blob === null || blob === undefined) return `${label}: NULL`
  let obj = null
  try { obj = JSON.parse(typeof blob === "string" ? blob : JSON.stringify(blob)) } catch { return `${label}: INVALID JSON` }
  const s = obj && obj.settings || {}
  return `${label}: valid | status=${obj ? "<n/a>" : "?"} | sale_ends_at=${s.sale_ends_at ? s.sale_ends_at : "<absent>"} | is_enabled=${String(s.is_enabled)} | promo.img=${s.promo ? s.promo.image_url : "<absent>"}`
}

;(async () => {
  const c = new Client({ connectionString: db })
  await c.connect()
  const r = await c.query(
    "SELECT key, status, published_data, draft_data, published_at, updated_at " +
    "FROM homepage_section WHERE key = $1",
    ["amazing_offers"]
  )
  if (r.rows.length === 0) { console.log("NO_ROW amazing_offers"); await c.end(); return }
  const row = r.rows[0]
  console.log("key=", row.key, "| status=", row.status)
  console.log("published_at=", row.published_at, "| updated_at=", row.updated_at)
  console.log(summarize(row.published_data, "published_data"))
  console.log(summarize(row.draft_data, "draft_data"))
  await c.end()
})().catch(e => { console.error("ERR", e.message); process.exit(1) })