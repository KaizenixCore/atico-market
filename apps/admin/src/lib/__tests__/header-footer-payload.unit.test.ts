/**
 * G27b — regression guard for the trust-badge unification.
 *
 * The two legacy cards («نمادهای اعتماد»، «روش پیشرفته») were removed from the
 * admin UI, but their 5 keys are still storefront level 2 (the live fallback
 * when `footer_trust_badges_json` is empty). If a future refactor drops them
 * from the save payload, the next save of this tab would wipe the live badges
 * from the DB. These tests pin that behaviour.
 *
 * The Admin app has no jest runner, so this file runs through the repository's
 * existing tsc+node toolchain:
 *
 *   cd apps/admin && npx tsc \
 *     src/lib/header-footer-payload.ts \
 *     src/lib/__tests__/header-footer-payload.unit.test.ts \
 *     --outDir /tmp/g27b-payload --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g27b-payload/__tests__/header-footer-payload.unit.test.js
 */
import { strict as assert } from "node:assert"
import {
  HEADER_FOOTER_LEGACY_TRUST_KEYS,
  HEADER_FOOTER_OWNED_KEYS,
  buildHeaderFooterPayload,
  emptyHeaderFooterFormData,
  readHeaderFooterFormData,
  type HeaderFooterFormData,
} from "../header-footer-payload"

let passed = 0
let failed = 0
function test(name: string, fn: () => void) {
  try {
    fn()
    passed++
    console.log(`  ✓ ${name}`)
  } catch (err) {
    failed++
    console.error(`  ✕ ${name}`)
    console.error(err)
  }
}

/* Raw values exactly as they exist in the DB (quotes/CRLF included) so
 * byte-exactness is actually exercised, not just equality of ASCII strings. */
const ENAMAD_CODE =
  '<div id="enamad-badge"><script>/*tracker*/</script><a href="https://trustseal.enamad.ir/?id=334185&Code=myHORz0SZC9gfMSSROU4" target="_blank"><img src="https://trustseal.enamad.ir/logo.aspx?id=334185" alt="نماد اعتماد" width="125" height="136"></a></div>'
const SAMANDEHI_CODE =
  `<a onclick='window.open("https://logo.samandehi.ir/Verify.aspx?id=380548", "Popup", "toolbar=no" )' href="javascript:void(0)"><img alt="samandehi" src="https://logo.samandehi.ir/logo.aspx?id=380548"/></a>`
const ZARINPAL_CODE = `<div style="text-align:center">\r\n  <a href="https://www.zarinpal.com/trustPage/aticomarket.com"><img src="/trust-badges/zarinpal.svg" alt="زرین‌پال" /></a>\r\n</div>`
const TRUST_BADGES_HTML = `<div class="extra">پرداخت امن با کلیه کارت‌های عضو شتاب</div>`

const LEGACY_ROW = {
  footer_enamad_code: ENAMAD_CODE,
  footer_zarinpal_code: ZARINPAL_CODE,
  footer_samandehi_code: SAMANDEHI_CODE,
  footer_aqayepardakht_code: "", // خالی است (و باید خالی بماند، نه حذف شود)
  footer_trust_badges_html: TRUST_BADGES_HTML,
}

/** payload همان‌طور که handleSave می‌سازد. */
function payloadFor(form: HeaderFooterFormData) {
  return buildHeaderFooterPayload({
    form,
    linkLists: { quick_links: [{ label: "درباره ما", href: "/about" }] },
    headerNav: { top_links: [], main_links: [], banner: { text: "", href: "" } },
    headerTrustBar: [],
    trustBadges: [],
  })
}

test("all 5 legacy codes are still owned by the tab (cards removed, keys kept)", () => {
  for (const key of HEADER_FOOTER_LEGACY_TRUST_KEYS) {
    assert.ok(
      (HEADER_FOOTER_OWNED_KEYS as readonly string[]).includes(key),
      `${key} dropped from HEADER_FOOTER_OWNED_KEYS`
    )
  }
  assert.equal(HEADER_FOOTER_OWNED_KEYS.length, 15, "ownership set size changed")
})

test("legacy code values survive the payload byte-for-byte", () => {
  const form = readHeaderFooterFormData({ ...emptyHeaderFooterFormData(), ...LEGACY_ROW })
  const payload = payloadFor(form)
  assert.equal(payload["footer_enamad_code"], ENAMAD_CODE)
  assert.equal(payload["footer_zarinpal_code"], ZARINPAL_CODE)
  assert.equal(payload["footer_samandehi_code"], SAMANDEHI_CODE)
  assert.equal(payload["footer_aqayepardakht_code"], "")
  assert.equal(payload["footer_trust_badges_html"], TRUST_BADGES_HTML)
  // and the values are not silently sanitized/normalised in the panel layer
  assert.ok(String(payload["footer_samandehi_code"]).includes("window.open("))
  assert.ok(String(payload["footer_enamad_code"]).includes("<script>"))
  assert.ok(String(payload["footer_zarinpal_code"]).includes("\r\n"))
})

test("an empty legacy field is sent as '' (not omitted) so it is never rewritten", () => {
  const payload = payloadFor(readHeaderFooterFormData({}))
  for (const key of HEADER_FOOTER_LEGACY_TRUST_KEYS) {
    assert.ok(key in payload, `${key} missing from payload`)
    assert.equal(payload[key], "")
  }
})

test("payload contains no non-owned key", () => {
  const payload = payloadFor(readHeaderFooterFormData(LEGACY_ROW))
  const allowed = new Set<string>([
    ...HEADER_FOOTER_OWNED_KEYS,
    "footer_links_json",
    "header_nav_json",
    "header_trust_bar_json",
    "footer_trust_badges_json",
  ])
  for (const key of Object.keys(payload)) {
    assert.ok(allowed.has(key), `unexpected key in payload: ${key}`)
  }
})

test("structured json columns are always objects with version 1", () => {
  const payload = payloadFor(emptyHeaderFooterFormData())
  for (const key of ["footer_links_json", "header_nav_json", "header_trust_bar_json", "footer_trust_badges_json"]) {
    const value = payload[key] as Record<string, unknown>
    assert.equal(typeof value, "object")
    assert.equal(value["version"], 1)
  }
  assert.deepEqual((payload["footer_trust_badges_json"] as { items: unknown[] }).items, [])
})

test("readHeaderFooterFormData keeps strings verbatim and blanks non-strings", () => {
  const form = readHeaderFooterFormData({
    footer_phone: "۰۲۱-۸۸۸۸۸۸۸۸",
    footer_about_text: "  فاصله‌دار  ",
    footer_email: null,
    footer_address: undefined,
    footer_hours: 42, // هرگز از DB به این شکل نمی‌آید، ولی نباید به رشته تبدیل شود
  })
  assert.equal(form.footer_phone, "۰۲۱-۸۸۸۸۸۸۸۸")
  assert.equal(form.footer_about_text, "  فاصله‌دار  ")
  assert.equal(form.footer_email, "")
  assert.equal(form.footer_address, "")
  assert.equal(form.footer_hours, "")
  assert.equal(Object.keys(form).length, 15)
})

console.log(`\nheader-footer-payload: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
