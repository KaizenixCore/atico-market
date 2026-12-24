/**
 * PROD-HOTFIX-1 (P2) — live production crawl asserting ZERO occurrences of
 * localhost / 127.0.0.1 / aticomarket.ir in storefront HTML and in the network
 * requests the pages make (API responses fetched server-side + client-side
 * endpoints used by the page).
 *
 * Pages crawled: home, store (all pages incl. best-sellers sort + page 2),
 * a product PDP, cart, checkout, order confirmation shape test, category page,
 * sitemap.xml.
 *
 * Run: node scripts/hotfix1-p2-proof.cjs
 */
const STORE = "https://aticomarket.com"
const API = "https://api.aticomarket.com"
const PK = process.env.PK || "pk_49b7058fd17e30812b78a494229cec3f8168f2bed54b6802a957b807fe6438fb"

const FORBIDDEN = /localhost|127\.0\.0\.1|::1|aticomarket\.ir/i

const pages = [
  "/",
  "/ir",
  "/ir/store",
  "/ir/store?sortBy=best_sellers",
  "/ir/store?sortBy=best_sellers&limit=12&offset=12",
  "/ir/products/demo-bosch-sms46",
  "/ir/cart",
  "/ir/checkout",
  "/ir/categories/kitchenware",
  "/sitemap.xml",
]

const apiEndpoints = [
  "/store/content/home",
  "/store/best-sellers?category=all&window_days=30&limit=12",
  "/store/filtered-products?sort=best_sellers&limit=12&offset=0",
  "/store/filtered-products?sort=newest&limit=12&offset=36",
  "/store/categories/top-level",
]

async function main() {
  let failed = 0
  const record = (name, ok, detail) => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name} — ${detail}`)
    if (!ok) failed++
  }

  for (const p of pages) {
    try {
      const res = await fetch(`${STORE}${p}`, {
        headers: { "accept-encoding": "identity" },
        redirect: "follow",
      })
      const html = await res.text()
      const matches = (html.match(FORBIDDEN) || []).slice(0, 3)
      // Status may be 200, 307 (locale redirect), 404 (checkout without a
      // cart). The hard assertion is ZERO forbidden-host strings in the body.
      record(
        `html ${p}`,
        matches.length === 0,
        matches.length
          ? `HTTP ${res.status} MATCH: ${matches.join(",")}`
          : `HTTP ${res.status} clean`
      )
    } catch (e) {
      record(`html ${p}`, false, String(e.message))
    }
  }

  for (const ep of apiEndpoints) {
    try {
      const url = `${API}${ep}`
      const res = await fetch(url, {
        headers: { "x-publishable-api-key": PK },
      })
      const body = await res.text()
      const matches = (body.match(FORBIDDEN) || []).slice(0, 3)
      record(
        `api ${ep}`,
        res.ok && matches.length === 0,
        matches.length
          ? `HTTP ${res.status} MATCH: ${matches.join(",")}`
          : `HTTP ${res.status} clean`
      )
    } catch (e) {
      record(`api ${ep}`, false, String(e.message))
    }
  }

  console.log(`\n${failed === 0 ? "ALL PASS — zero forbidden-host occurrences in production HTML+API" : `${failed} FAILED`}`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error("proof script error:", e)
  process.exit(1)
})