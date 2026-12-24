/*
 * R6 STEP-3: fix hero slide-2 title truncation in production.
 *
 * Finding: both draft_data and published_data store the string
 * "آشپزخانه‌ای برای لحظه‌های ماندگا" (final "ر" missing). Neither the DB
 * column (json), nor the admin input (no maxLength/slice), nor the zod
 * schema (.max() absent) truncates — so the truncated string was saved as-is
 * on 2026-08-30. This script corrects the stored value to the canonical
 * "آشپزخانه‌ای برای لحظه‌های ماندگار" preserving every other field.

 * Idempotent: runs only when the exact bad string is present.
*/

const fs = require("fs")

const envTxt = fs.readFileSync("/opt/atico/my-medusa-store/apps/backend/.env", "utf8")
let dbUrl = ""
for (const line of envTxt.split("\n")) {
  if (line.startsWith("DATABASE_URL=")) dbUrl = line.slice(13).trim()
}

const { Client } = require("/opt/atico/my-medusa-store/node_modules/pg")

const BAD_TITLE = "آشپزخانه‌ای برای لحظه‌های ماندگا"
const GOOD_TITLE = "آشپزخانه‌ای برای لحظه‌های ماندگار"

function fixBlob(blob) {
  if (blob === null || blob === undefined) return null
  let obj = null
  try { obj = JSON.parse(typeof blob === "string" ? blob : JSON.stringify(blob)) } catch { return blob }
  if (!Array.isArray(obj.slides)) return blob
  let changed = false
  for (const s of obj.slides) {
    if (s && s.title === BAD_TITLE) {
      s.title = GOOD_TITLE
      changed = true
    }
  }
  return changed ? JSON.stringify(obj) : blob
}

;(async () => {
  const c = new Client({ connectionString: dbUrl })
  await c.connect()
  const r = await c.query(
    "SELECT key, draft_data, published_data FROM homepage_section WHERE key = $1",
    ["hero"]
  )
  if (r.rows.length === 0) { console.log("NO_ROW hero; nothing to fix"); await c.end(); return }
  const row = r.rows[0]
  const newDraft = fixBlob(row.draft_data)
  const newPublished = fixBlob(row.published_data)

  if (newDraft === row.draft_data && newPublished === row.published_data) {
    console.log("NO_BAD_TITLE; nothing to fix")
  } else {
    await c.query(
      "UPDATE homepage_section SET draft_data = $1, published_data = $2 WHERE key = $3",
      [newDraft, newPublished, "hero"]
    )
    console.log("FIXED hero slide-2 title ->", GOOD_TITLE)
    await c.end()
  }
})().catch(e => { console.error("ERR", e.message); process.exit(1) })