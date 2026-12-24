/**
 * G25 — unit tests for the SideMenu settings narrowing.
 *
 * Regression guard for the RSC payload leak: nav/index.tsx used to pass the
 * whole `siteSettings` object into the client SideMenu, which serialized the raw
 * legacy trust-badge HTML (e.g. samandehi's `onclick="window.open(...)"`) into
 * every page's server→client payload.
 *
 * Run (no jest runner in apps/storefront, same toolchain as the other unit tests):
 *   cd apps/storefront && npx tsc \
 *     src/modules/layout/components/side-menu/side-menu-settings.ts \
 *     src/modules/layout/components/side-menu/__tests__/side-menu-settings.unit.test.ts \
 *     --outDir /tmp/g25-side-menu --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g25-side-menu/__tests__/side-menu-settings.unit.test.js
 */
import { strict as assert } from "node:assert"
import { pickSideMenuSettings, safeMenuHref } from "../side-menu-settings"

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

const LEGACY_HTML = `<img onclick='window.open("https://logo.samandehi.ir/Verify.aspx?id=380548", "P")' src="https://logo.samandehi.ir/l.png">`

/**
 * Simulates nav/index.tsx being handed the FULL SiteSettings row (the pre-G25
 * bug). The cast is deliberate: `SideMenuSettingsSource` has no such keys, so
 * passing them without a cast is already a compile error — that excess-property
 * check is the first line of defence, and these tests cover the runtime one.
 */
const FULL_SETTINGS_ROW = {
  site_title: "آتیکو",
  footer_enamad_code: LEGACY_HTML,
  footer_zarinpal_code: LEGACY_HTML,
  footer_samandehi_code: LEGACY_HTML,
  footer_aqayepardakht_code: LEGACY_HTML,
  footer_trust_badges_html: LEGACY_HTML,
  footer_trust_badges_json: { items: [{ id: "x", type: "html", html: LEGACY_HTML }] },
} as unknown as Parameters<typeof pickSideMenuSettings>[0]

test("no trust-badge HTML field survives the narrowing", () => {
  const picked = pickSideMenuSettings(FULL_SETTINGS_ROW)
  const serialized = JSON.stringify(picked)
  for (const needle of [
    "onclick",
    "window.open",
    "<img",
    "trust_badges_json",
    "footer_enamad_code",
    "footer_samandehi_code",
  ]) {
    assert.ok(!serialized.includes(needle), `"${needle}" leaked: ${serialized}`)
  }
})

test("only the documented allow-list keys are emitted", () => {
  const picked = pickSideMenuSettings({
    site_title: "t",
    favicon_url: "https://x/f.ico",
    footer_about_text: "about",
  } as unknown as Parameters<typeof pickSideMenuSettings>[0])
  assert.deepEqual(Object.keys(picked!).sort(), [
    "footer_instagram",
    "footer_linkedin",
    "footer_phone",
    "footer_telegram",
    "footer_whatsapp",
    "header_nav_json",
    "header_trust_bar_json",
    "logo_desktop_url",
    "logo_mobile_url",
    "site_title",
    "updated_at",
  ])
})

test("values the mobile menu needs are preserved verbatim", () => {
  const picked = pickSideMenuSettings({
    site_title: "آتیکو مارکت",
    logo_desktop_url: "https://cdn/logo.png",
    logo_mobile_url: "https://cdn/logo-m.png",
    updated_at: "2026-09-21T00:00:00.000Z",
    footer_phone: "09134967390",
    footer_instagram: "https://instagram.com/atico",
    footer_telegram: "https://t.me/atico",
    footer_whatsapp: "https://wa.me/989134967390",
    footer_linkedin: "https://linkedin.com/company/atico",
  })
  assert.equal(picked!.site_title, "آتیکو مارکت")
  assert.equal(picked!.footer_phone, "09134967390")
  assert.equal(picked!.footer_instagram, "https://instagram.com/atico")
  assert.equal(picked!.footer_linkedin, "https://linkedin.com/company/atico")
  assert.equal(picked!.logo_mobile_url, "https://cdn/logo-m.png")
  assert.equal(picked!.updated_at, "2026-09-21T00:00:00.000Z")
})

test("non-string / wrong-typed values degrade to null instead of crashing render", () => {
  const picked = pickSideMenuSettings({
    site_title: 42 as unknown as string,
    logo_desktop_url: { url: "x" } as unknown as string,
    footer_phone: null,
    header_nav_json: ["not", "an", "object"] as unknown as Record<string, unknown>,
  })
  assert.equal(picked!.site_title, null)
  assert.equal(picked!.logo_desktop_url, null)
  assert.equal(picked!.footer_phone, null)
  assert.equal(picked!.header_nav_json, null)
})

test("null settings stay null (client falls back to hardcoded defaults)", () => {
  assert.equal(pickSideMenuSettings(null), null)
  assert.equal(pickSideMenuSettings(undefined), null)
})

test("header JSON objects pass through for client-side sanitizing", () => {
  const nav = { top_links: [{ label: "پیگیری", href: "/orders" }] }
  const trust = { items: [{ label: "ارسال سریع", icon: "truck" }] }
  const picked = pickSideMenuSettings({ header_nav_json: nav, header_trust_bar_json: trust })
  assert.deepEqual(picked!.header_nav_json, nav)
  assert.deepEqual(picked!.header_trust_bar_json, trust)
})

/* ─── safeMenuHref ───────────────────────────────────────────────────────── */

test("safeMenuHref keeps local / https / tel / mailto / dead-# links", () => {
  assert.equal(safeMenuHref("/orders"), "/orders")
  assert.equal(safeMenuHref("https://instagram.com/atico"), "https://instagram.com/atico")
  assert.equal(safeMenuHref("tel:09134967390"), "tel:09134967390")
  assert.equal(safeMenuHref("mailto:info@aticomarket.com"), "mailto:info@aticomarket.com")
  // the CMS legacy default "#" is kept — SideMenu treats a truthy "#" as a placeholder
  assert.equal(safeMenuHref("#"), "#")
})

test("safeMenuHref rejects javascript:/data:/http:/protocol-relative and junk", () => {
  assert.equal(safeMenuHref("javascript:alert(1)"), null)
  assert.equal(safeMenuHref("data:text/html,x"), null)
  assert.equal(safeMenuHref("http://instagram.com/atico"), null)
  assert.equal(safeMenuHref("//evil.test"), null)
  assert.equal(safeMenuHref(""), null)
  assert.equal(safeMenuHref("   "), null)
  assert.equal(safeMenuHref(123 as unknown as string), null)
})

test("unsafe social URLs never reach the client payload", () => {
  const picked = pickSideMenuSettings({
    footer_instagram: "javascript:alert(1)",
    footer_telegram: "//evil.test",
    footer_whatsapp: "http://insecure.test",
  })
  assert.equal(picked!.footer_instagram, null)
  assert.equal(picked!.footer_telegram, null)
  assert.equal(picked!.footer_whatsapp, null)
})

console.log(`\nside-menu-settings: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
