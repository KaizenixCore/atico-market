/**
 * R6 STEP-3 — read-only probe of the hero homepage_section row.
 * Prints slide titles/storage to locate the «ماندگ» truncation layer.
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
    "SELECT key, status, published_data, draft_data, updated_at " +
    "FROM homepage_section WHERE key = $1",
    ["hero"]
  )
  if (r.rows.length === 0) { console.log("NO_ROW hero"); await c.end(); return }
  const row = r.rows[0]
  console.log("status=", row.status, "| updated_at=", row.updated_at)

  const show = (label, blob) => {
    let obj = null
    try { obj = JSON.parse(typeof blob === "string" ? blob : JSON.stringify(blob)) } catch { console.log(label,"INVALID JSON"); return }
    const slides = Array.isArray(obj.slides) ? obj.slides : []
    console.log(label, "slides=", slides.length)
    slides.forEach((s, i) => console.log("  [" + i + "] title=" + JSON.stringify(s.title) + " | subtitle=" + JSON.stringify(s.subtitle)))
  }
  show("published_data", row.published_data)
  show("draft_data", row.draft_data)
  await c.end()
})().catch(e => { console.error("ERR", e.message); process.exit(1) })