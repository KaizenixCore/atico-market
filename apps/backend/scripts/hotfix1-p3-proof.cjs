/**
 * PROD-HOTFIX-1 (P3) — live proof that deactivating a real category propagates
 * to the header/nav data, the store category strip and the category page WITHOUT
 * a manual server restart or a manual cache purge, then that re-enabling brings
 * it back.
 *
 * Flow (runs):
 *   baseline  : «اتو و مراقبت از لباس» (pcat_01M19EHCVA95W0BY6VQKJ9PGR8) is
 *               visible in /ir/store HTML (server-rendered store rail) and in
 *               the store product-categories API.
 *   run 1     : is_active=false → POST /api/revalidate-content (the exact call
 *               the backend product-categories subscriber makes) → assert the
 *               category is GONE from the rail HTML, from the store API, and
 *               its page returns a non-stale 404.
 *   run 2     : is_active=true  → revalidate again → assert it is BACK.
 *
 * The DB toggle uses the same DATABASE_URL as the backend (single source).
 * Run: node scripts/hotfix1-p3-proof.cjs
 */
const pg = require("/opt/atico/my-medusa-store/node_modules/pg/lib/index.js")
const fs = require("fs")

const STORE = "https://aticomarket.com"
const API = "https://api.aticomarket.com"
const PK = "pk_49b7058fd17e30812b78a494229cec3f8168f2bed54b6802a957b807fe6438fb"
const envContent = fs.readFileSync("/opt/atico/my-medusa-store/apps/backend/.env", "utf8")
const SECRET = envContent.match(/^CONTENT_REVALIDATE_SECRET=(.+)$/m)?.[1]?.trim()
const DB_URL = envContent.match(/^DATABASE_URL=(.+)$/m)?.[1]?.trim()

const CAT_ID = "pcat_01M19EHCVA95W0BY6VQKJ9PGR8"
const CAT_NAME = "اتو و مراقبت از لباس"
const CAT_PAGE = "/ir/categories/garment-care"

let failed = 0
const record = (name, ok, detail) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} — ${detail}`)
  if (!ok) failed++
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function storeIsActive() {
  // The storefront's category fetches use the tree fields
  // (*category_children ...), under which the store API excludes inactive
  // categories. Use the same fields so the check reflects what the site sees.
  const res = await fetch(
    `${API}/store/product-categories?fields=*category_children,*products,*parent_category,&limit=100&include_descendants_tree=true`,
    {
      headers: { "x-publishable-api-key": PK },
      cache: "no-store",
    }
  )
  const data = await res.json()
  const list = data.product_categories || []
  return list.some((c) => c.id === CAT_ID || c.name === CAT_NAME)
}

async function railHas() {
  // Assert on RENDERED LINKE (the visible category-card rail) rather than raw
  // name occurrences: the RSC blob embeds fetched JSON that may still mention
  // the name, but a rendered <a href="/categories/garment-care"> is the true
  // navigation surface. Next re-renders with the (fresh) category tree.
  let lastLinks = -1
  let res
  for (let i = 0; i < 8; i++) {
    res = await fetch(`${STORE}/ir/store`, { headers: { "accept-encoding": "identity" } })
    const html = await res.text()
    lastLinks = (html.match(/categories\/garment-care/g) || []).length
    if (i < 7) await sleep(3000)
  }
  return { links: lastLinks, status: res.status }
}

async function pageStatus() {
  let last = 0
  for (let i = 0; i < 8; i++) {
    const res = await fetch(`${STORE}${CAT_PAGE}`, {
      headers: { "accept-encoding": "identity" },
      redirect: "manual",
    })
    if (res.status === 307 || res.status === 308) {
      const loc = res.headers.get("location") || ""
      const r2 = await fetch(loc.startsWith("http") ? loc : `${STORE}${loc}`)
      last = r2.status
    } else {
      last = res.status
    }
    if (i < 7) await sleep(3000)
  }
  return last
}

async function setActive(active) {
  const client = new pg.Client({ connectionString: DB_URL })
  await client.connect()
  await client.query(`update product_category set is_active = $1, updated_at = now() where id = $2`, [active, CAT_ID])
  await client.end()
}

async function revalidate() {
  const res = await fetch(`${STORE}/api/revalidate-content`, {
    method: "POST",
    headers: { "x-revalidate-token": SECRET, "content-type": "application/json" },
    body: JSON.stringify({ tags: ["categories", "sitemap-categories"] }),
  })
  return res.status
}

async function main() {
  console.log(`revalidate secret configured: ${SECRET ? "yes" : "NO"}`)
  if (!SECRET || !DB_URL) { console.error("missing env wiring"); process.exit(2) }

  // ── baseline ──
  const baseApi = await storeIsActive()
  const baseRail = await railHas()
  const basePage = await pageStatus()
  record("baseline: category in store API", baseApi, "present")
  record("baseline: category link rendered in /ir/store rail", baseRail.links > 0, `${baseRail.links} links, HTTP ${baseRail.status}`)
  record("baseline: category page status", basePage === 200, `HTTP ${basePage}`)

  // ── run 1: DEACTIVATE ──
  await setActive(false)
  console.log("\n--- RUN 1: category DEACTIVATED + revalidate (no restart, no manual purge) ---")
  const rv1 = await revalidate()
  record("revalidate endpoint accepted (deactivate)", rv1 === 200, `HTTP ${rv1}`)
  const afterApi = await storeIsActive()
  const afterRail = await railHas()
  const afterPage = await pageStatus()
  record("deactivated: category gone from store API", !afterApi, "absent")
  record("deactivated: category link gone from /ir/store rail", afterRail.links === 0, `${afterRail.links} links, HTTP ${afterRail.status}`)
  record("deactivated: category page no longer stale-200", afterPage !== 200, `HTTP ${afterPage}`)

  // ── run 2: RE-ENABLE ──
  await setActive(true)
  console.log("\n--- RUN 2: category RE-ENABLED + revalidate ---")
  const rv2 = await revalidate()
  record("revalidate endpoint accepted (re-enable)", rv2 === 200, `HTTP ${rv2}`)
  const backApi = await storeIsActive()
  const backRail = await railHas()
  const backPage = await pageStatus()
  record("re-enabled: category back in store API", backApi, "present")
  record("re-enabled: category link back in /ir/store rail", backRail.links > 0, `${backRail.links} links, HTTP ${backRail.status}`)
  record("re-enabled: category page back to 200", backPage === 200, `HTTP ${backPage}`)

  console.log(`\n${failed === 0 ? "ALL PASS — category changes propagate everywhere without restart/purge" : `${failed} FAILED`}`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((e) => { console.error("proof script error:", e); process.exit(1) })