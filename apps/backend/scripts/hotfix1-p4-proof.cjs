/**
 * PROD-HOTFIX-1 (P4) — live proof that the store «پرفروش‌ترین» sort is strict:
 *   - The first products are EXACTLY the real sales-ranked ones (products with
 *     units sold in the 30-day window), strictly ordered by units.
 *   - Zero-sale products are only APPENDED after the ranked prefix — never
 *     assigned a rank position among them.
 *   - The homepage «همه» ranking prefix is consistent with the store's ranked
 *     prefix (same engine, same strict order).
 *
 * Prints the first 12 store products with their ACTUAL sales counts (from the
 * same order data the ranking engine uses), plus the homepage order.
 * Run: node scripts/hotfix1-p4-proof.cjs
 */
const pg = require("/opt/atico/my-medusa-store/node_modules/pg/lib/index.js")
const fs = require("fs")

const API = "https://api.aticomarket.com"
const PK = "pk_49b7058fd17e30812b78a494229cec3f8168f2bed54b6802a957b807fe6438fb"
const env = fs.readFileSync("/opt/atico/my-medusa-store/apps/backend/.env", "utf8")
const DB_URL = env.match(/^DATABASE_URL=(.+)$/m)[1].trim()

const WINDOW_DAYS = 30
const since = new Date(Date.now() - WINDOW_DAYS * 86400000).toISOString()

let failed = 0
const record = (name, ok, detail) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} — ${detail}`)
  if (!ok) failed++
}

async function main() {
  // 1) real sales counts (the ranking engine's exact query, plus titles)
  const client = new pg.Client({ connectionString: DB_URL })
  await client.connect()
  const salesRes = await client.query(
    `SELECT oli.product_id, p.title, sum(oi.quantity)::int AS units
     FROM order_item oi
     JOIN order_line_item oli ON oli.id = oi.item_id
     JOIN "order" o ON o.id = oi.order_id
     LEFT JOIN product p ON p.id = oli.product_id
     WHERE oli.product_id IS NOT NULL AND o.status = 'completed' AND o.created_at >= $1
     GROUP BY oli.product_id, p.title
     ORDER BY units DESC`,
    [since]
  )
  const unitsByProduct = new Map()
  for (const r of salesRes.rows) unitsByProduct.set(r.product_id, Number(r.units))
  await client.end()

  console.log(`Sales in last ${WINDOW_DAYS} days (completed orders):`)
  for (const r of salesRes.rows) console.log(`  ${r.units} units  ${r.title}  (${r.product_id})`)

  // 2) store sort first 12
  const storeRes = await fetch(`${API}/store/filtered-products?sort=best_sellers&limit=12&offset=0`, {
    headers: { "x-publishable-api-key": PK }, cache: "no-store",
  })
  const store = await storeRes.json()
  const storeIds = store.products.map((p) => p.id)

  // 3) homepage «همه» order (uses the same cache/engine with backfill for the carousel)
  const homeRes = await fetch(`${API}/store/best-sellers?category=all&window_days=30&limit=12`, {
    headers: { "x-publishable-api-key": PK }, cache: "no-store",
  })
  const home = await homeRes.json()
  const homeIds = home.product_ids

  console.log("\nStore /ir/store?sortBy=best_sellers — first 12 with REAL sales counts:")
  store.products.forEach((p, i) => {
    const u = unitsByProduct.get(p.id) ?? 0
    console.log(`  #${i + 1}  [${u} units]  ${p.title}  (${p.handle})`)
  })

  console.log("\nHomepage «همه» tab order (first 12):")
  for (const id of homeIds) {
    const p = store.products.find((x) => x.id === id)
    console.log(`  [${unitsByProduct.get(id) ?? 0} units]  ${p ? p.title : id}`)
  }

  // 4) assertions
  const rankedPrefix = [...unitsByProduct.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  const storeRankedAtPrefix = []
  for (const id of storeIds) {
    if (unitsByProduct.get(id) !== undefined && unitsByProduct.get(id) > 0) storeRankedAtPrefix.push(id)
    else break // first zero-sale product ends the ranked prefix (appended after)
  }
  record(
    "store starts with ALL sales-ranked products, strictly by units",
    JSON.stringify(storeRankedAtPrefix) === JSON.stringify(rankedPrefix),
    `rankedPrefix=${rankedPrefix.length ? rankedPrefix.join(",") : "(none)"}`
  )
  const firstZeroSaleAt = storeIds.findIndex
    ? storeIds.indexOf(storeIds.find((id) => !(unitsByProduct.get(id) ?? 0) > 0))
    : -1
  const zeroSaleAfterRanked = storeIds
    .slice(storeRankedAtPrefix.length)
    .every((id) => !(unitsByProduct.get(id) ?? 0) > 0)
  record(
    "zero-sale products only appear AFTER the ranked prefix",
    zeroSaleAfterRanked,
    `rankedCount=${storeRankedAtPrefix.length} zeroSaleCount=${storeIds.length - storeRankedAtPrefix.length}`
  )
  record(
    "homepage ranked prefix is consistent with store ranked prefix",
    JSON.stringify(homeIds.slice(0, storeRankedAtPrefix.length)) === JSON.stringify(storeRankedAtPrefix),
    `home=${homeIds.slice(0, storeRankedAtPrefix.length).join(",")}`
  )

  console.log(`\n${failed === 0 ? "ALL PASS — sales-ranked strictly first; zero-sale appended after; home/store consistent" : `${failed} FAILED`}`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((e) => { console.error("proof script error:", e); process.exit(1) })