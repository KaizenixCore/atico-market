/*
 * R6 DEFECT-1 PROOF: promo image survives save -> publish -> refresh.
 *
 * Flow (real admin API, Bearer auth):
 *   1. GET  current amazing_offers draft (admin endpoint)
 *   2. Inject a DISTINCT test image URL into draft.settings.promo.image_url
 *   3. PUT  save (publish:false)  -> SQL dump of draft_data.promo
 *   4. PUT  publish (publish:true)   -> SQL dump of published_data.promo
 *   5. GET  storefront public  -> live promo must show the test URL
 *   6. RESTORE the user's original image URL (Promise), so no live clobber.
*
 * Uses the same admin creds as the R5 capture harness. Test image is an
 * already-uploaded static file (so it resolves), untouched by this proof..
 */

const fs = require("fs")

const BACKEND = "https://api.aticomarket.com"
const ADMIN_EMAIL = "superadmin@atico.com"
const ADMIN_PASS  = "Admin2024!"
const TEST_IMG = "https://api.aticomarket.com/static/1788296480847-demo-lg-oled75-photo.jpeg"
const PUBLISHABLE = "pk_49b7058fd17e30812b78a494229cec3f8168f2bed54b6802a957b807fe6438fb"

function envDbUrl() {
  const txt = fs.readFileSync("/opt/atico/my-medusa-store/apps/backend/.env", "utf8")
  for (const line of txt.split("\n")) {
    if (line.startsWith("DATABASE_URL=")) return line.slice(13).trim()
  }
  return ""
}

const { Client } = require("/opt/atico/my-medusa-store/node_modules/pg")

async function sqlDump(label, key) {
  const c = new Client({ connectionString: envDbUrl() })
  await c.connect()
  const r = await c.query(
    "SELECT draft_data, published_data FROM homepage_section WHERE key = $1",
    [key]
  )
  if (r.rows.length === 0) { console.log(label, "NO_ROW"); await c.end(); return }
  const row = r.rows[0]
  const promos = { dd: null, pd: null }
  try {
    promos.dd = row.draft_data && row.draft_data.settings ? row.draft_data.settings.promo : null
    promos.pd = row.published_data && row.published_data.settings ? row.published_data.settings.promo : null
  } catch { /* non-object blob */ }
  console.log(label, "| draft.promo.image_url  =", promos.dd && promos.dd.image_url)
  console.log(label, "| published.promo.image_url=", promos.pd && promos.pd.image_url)
  await c.end()
}

async function adminJson(path, method, body, token) {
  const res = await fetch(BACKEND + path,{
    method,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = {}
  try { json = JSON.parse(text) } catch { /* non-JSON */ }
  if (!res.ok) throw new Error(path + " -> HTTP " + res.status + ": " + text.slice(0,200))
  return json
}

async function main() {
  // admin token
  const loginRes = await fetch(BACKEND + "/auth/user/emailpass",{
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASS }),
  })
  const { token } = await loginRes.json()
  if (!token) { console.error("NO_TOKEN"); process.exit(1) }
  console.log("AUTH ok")

  // current draft
  const cur = await adminJson("/admin/content/home/amazing-offers", "GET", null, token)
  const curSettings = cur.draft && cur.draft.settings ? cur.draft.settings : {}
  const originalImage = curSettings.promo ? curSettings.promo.image_url : null
  console.log("original draft promo.image_url =", originalImage)

  // inject distinct test URL
  const draft = JSON.parse(JSON.stringify(cur.draft || {}))
  if (!draft.settings) draft.settings = {}
  if (!draft.settings.promo) draft.settings.promo = {}
  draft.settings.promo.image_url = TEST_IMG

  // save (draft
  await adminJson("/admin/content/home/amazing-offers", "PUT",{ draft, publish: false }, token)
  console.log("SAVE ok")
  await sqlDump("AFTER_SAVE", "amazing_offers")

  // publish
  await adminJson("/admin/content/home/amazing-offers", "PUT",{ draft, publish: true }, token)
  console.log("PUBLISH ok")
  await sqlDump("AFTER_PUBLISH", "amazing_offers")

  // storefront live view (public content endpoint
  const pub = await (await fetch(BACKEND + "/store/content/home",{
    headers: { "x-publishable-api-key": PUBLISHABLE },
  })).json()
  const sec = (pub.sections || []).find((s) => s.key === "amazing_offers")
  const liveImg = sec && sec.data && sec.data.settings && sec.data.settings.promo
    ? sec.data.settings.promo.image_url
    : null
  console.log("STORE_LIVE promo.image_url =", liveImg)

  // restore original (publish back the user's image
  if (draft.settings.promo.image_url !== originalImage) {
    draft.settings.promo.image_url = originalImage || ""
    await adminJson("/admin/content/home/amazing-offers", "PUT",{ draft, publish: true }, token)
    console.log("RESTORED original promo.image_url =", originalImage)
  } else {
    console.log("NO_RESTORE_NEEDED (test == original)")
  }
}

main().catch((e) => { console.error("ERR", e.message); process.exit(1) })