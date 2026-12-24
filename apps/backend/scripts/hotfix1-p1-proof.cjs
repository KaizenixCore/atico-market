/**
 * PROD-HOTFIX-1 (P1) — live proof that the Zarinpal verify endpoint no longer
 * redirects to localhost/aticomarket.ir, and that the callback origin is the
 * single env-sourced value (MEDUSA_BACKEND_URL in production).
 *
 * Checks against the LIVE production API:
 *   1. GET https://api.aticomarket.com/payment/zarinpal/verify
 *      → must 302 to https://aticomarket.com/ir/checkout/zarinpal-result?...
 *      → must NOT contain localhost / 127.0.0.1 / aticomarket.ir
 *
 * Run: node scripts/hotfix1-p1-proof.cjs
 */
const BASE = process.env.API_BASE || "https://api.aticomarket.com"

async function main() {
  const steps = []
  const pass = (name, ok, detail) => {
    steps.push({ name, ok: !!ok, detail })
    console.log(`${ok ? "PASS" : "FAIL"}  ${name} — ${detail}`)
  }

  // 1. verify route resolves (not 404) and redirects to the correct host+locale
  const res = await fetch(`${BASE}/payment/zarinpal/verify`, {
    redirect: "manual",
    headers: { "accept-encoding": "identity" },
  })
  const loc = res.headers.get("location") || ""
  pass(
    "verify route resolves (no 404)",
    res.status === 302,
    `HTTP ${res.status}`
  )
  pass(
    "redirect host is aticomarket.com",
    loc.startsWith("https://aticomarket.com/ir/checkout/zarinpal-result"),
    loc
  )
  const bad = /localhost|127\.0\.0\.1|::1|aticomarket\.ir/.test(loc)
  pass(
    "redirect contains no localhost/127.0.0.1/aticomarket.ir",
    !bad,
    bad ? `BAD: ${loc}` : "clean"
  )
  pass(
    "locale prefix /ir present in storefront redirect path",
    loc.includes("/ir/checkout/zarinpal-result"),
    loc
  )

  const failed = steps.filter((s) => !s.ok)
  console.log(`\n${failed.length === 0 ? "ALL PASS" : `${failed.length} FAILED`}`)
  process.exit(failed.length === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error("proof script error:", err)
  process.exit(1)
})