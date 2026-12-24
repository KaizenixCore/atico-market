/**
 * G27b — panel-side trust-badge validation & preview tests.
 *
 * Two guarantees are pinned here:
 *   1. The panel preview uses the SAME sanitizer as the storefront (imported
 *      from the shared package @atico/content-core — no second copy of the
 *      rules), so the owner sees exactly what the site renders.
 *   2. `isTrustBadgeRenderable` predicts storefront acceptance exactly
 *      (parity-tested against the real `pickManagedTrustItems`), so "این آیتم
 *      در سایت رندر نمی‌شود" in the panel is never a lie.
 *
 * The Admin app has no jest runner. The outDir MUST be a repo-root folder (not
 * /tmp) because the module under test imports the workspace package
 * `@atico/content-core` and node has to resolve it through node_modules:
 *
 *   cd apps/admin && npx tsc \
 *     src/lib/footer-trust-badges.ts \
 *     src/lib/__tests__/footer-trust-badges.unit.test.ts \
 *     --outDir ../.g27b-test --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   # the storefront import raises rootDir to apps/, hence the nested path:
 *   node ../.g27b-test/admin/src/lib/__tests__/footer-trust-badges.unit.test.js
 */
import { strict as assert } from "node:assert"
import {
  blockingTrustBadgeIssues,
  emptyTrustBadge,
  isTrustBadgeRenderable,
  readTrustBadges,
  sanitizedTrustBadgeHtml,
  trustBadgeIssues,
  type TrustBadgeForm,
} from "../footer-trust-badges"
// The storefront's real level-1 picker + sanitizer — parity source of truth.
import {
  pickManagedTrustItems,
  sanitizeTrustHtml as storefrontSanitizeTrustHtml,
} from "../../../../storefront/src/modules/layout/templates/footer/footer-trust-data"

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

function badge(over: Partial<TrustBadgeForm>): TrustBadgeForm {
  return { ...emptyTrustBadge(), id: "b1", ...over }
}

/* The real samandehi snippet shape: onclick on the <img> itself (the case the
 * sanitizer rewrites into a real anchor). Same fixture as the storefront test. */
const SAMANDEHI_RAW =
  `<div id="samandehi-badge"><img referrerpolicy="origin" id="rgv" onclick='window.open("https://logo.samandehi.ir/Verify.aspx?id=380548&p=abc", "Popup", "toolbar=no")' src="https://logo.samandehi.ir/logo.png"></div>`

/**
 * Every corpus entry is also fed to the storefront picker; the two must agree.
 * `expected` documents the intent of each case.
 */
const CORPUS: { name: string; raw: Record<string, unknown>; expected: boolean }[] = [
  { name: "valid html badge", raw: { type: "html", html: SAMANDEHI_RAW }, expected: true },
  { name: "empty html", raw: { type: "html", html: "" }, expected: false },
  { name: "whitespace-only html", raw: { type: "html", html: "   \n  " }, expected: false },
  { name: "html that is only a script tag", raw: { type: "html", html: "<script>alert(1)</script>" }, expected: false },
  { name: "html that is only a non-whitelisted tag", raw: { type: "html", html: "<iframe src=\"https://x\"></iframe>" }, expected: false },
  { name: "html with only disallowed attrs keeps a real anchor", raw: { type: "html", html: "<a href=\"https://a.ir\"><img src=\"https://a.ir/l.png\"></a>" }, expected: true },
  { name: "image with url", raw: { type: "image", image_url: "/trust-badges/zarinpal.svg" }, expected: true },
  { name: "image with blank url", raw: { type: "image", image_url: "   " }, expected: false },
  { name: "image missing url", raw: { type: "image" }, expected: false },
  { name: "image + javascript: href still renders (click downgraded)", raw: { type: "image", image_url: "/a.svg", click: "url", href: "javascript:alert(1)" }, expected: true },
  { name: "unknown type falls back to image and needs a url", raw: { type: "weird", html: SAMANDEHI_RAW }, expected: false },
  { name: "valid anchor+img html pair", raw: { type: "html", html: "<a href=\"https://a.ir\"><img src=\"https://a.ir/l.png\"></a>" }, expected: true },
]

test("panel sanitizer output is identical to the storefront sanitizer", () => {
  for (const entry of CORPUS) {
    const raw = String(entry.raw.html ?? "")
    assert.equal(
      sanitizedTrustBadgeHtml(raw),
      storefrontSanitizeTrustHtml(raw),
      `panel and storefront sanitizers disagree on: ${entry.name}`
    )
  }
  // spot-check the guarantees that matter for the footer's security posture
  const cleaned = sanitizedTrustBadgeHtml(SAMANDEHI_RAW)
  assert.ok(!/on\w+=/i.test(cleaned), `inline handler survived: ${cleaned}`)
  assert.ok(!cleaned.includes("javascript:"), `javascript: survived: ${cleaned}`)
  assert.ok(cleaned.includes('href="https://logo.samandehi.ir/Verify.aspx?id=380548&p=abc"'))
  assert.ok(cleaned.includes('target="_blank"'))
  assert.ok(cleaned.includes('rel="noopener nofollow"'))
  assert.ok(!/<script/i.test(sanitizedTrustBadgeHtml("<script>x</script><img src=\"https://a.ir/l.png\">")))
})

test("isTrustBadgeRenderable matches storefront pickManagedTrustItems exactly", () => {
  for (const entry of CORPUS) {
    const mine = isTrustBadgeRenderable(badge(entry.raw as Partial<TrustBadgeForm>))
    const storefront = pickManagedTrustItems({ version: 1, items: [entry.raw as never] }).length === 1
    assert.equal(mine, entry.expected, `${entry.name}: panel said ${mine}, expected ${entry.expected}`)
    assert.equal(
      mine,
      storefront,
      `${entry.name}: panel (${mine}) disagrees with storefront (${storefront})`
    )
  }
})

test("blocking issues = exactly the cases where the site renders nothing", () => {
  for (const entry of CORPUS) {
    const b = badge(entry.raw as Partial<TrustBadgeForm>)
    const blocking = blockingTrustBadgeIssues(b).length > 0
    assert.equal(
      blocking,
      !entry.expected,
      `${entry.name}: blocking=${blocking} but renderable=${entry.expected}`
    )
  }
})

test("conditional validation: html mode never complains about image fields", () => {
  const htmlBadge = badge({ type: "html", html: SAMANDEHI_RAW, image_url: "", click: "url", href: "" })
  const issues = trustBadgeIssues(htmlBadge)
  assert.ok(!issues.some((i) => i.field === "image_url"), "image_url flagged for html badge")
  // click=url without href is a warning here (html codes carry their own link)
  assert.ok(issues.some((i) => i.field === "href" && !i.blocking))
})

test("conditional validation: image mode flags the missing url as blocking", () => {
  const issues = trustBadgeIssues(badge({ type: "image", image_url: "" }))
  const url = issues.find((i) => i.field === "image_url")
  assert.ok(url && url.blocking)
})

test("unsafe href is reported as a non-blocking warning", () => {
  const issues = trustBadgeIssues(badge({ type: "image", image_url: "/a.svg", click: "url", href: "javascript:alert(1)" }))
  const href = issues.find((i) => i.field === "href")
  assert.ok(href && !href.blocking, "unsafe href must warn, not block")
  const safe = trustBadgeIssues(badge({ type: "image", image_url: "/a.svg", click: "url", href: "https://trustseal.enamad.ir/?id=1" }))
  assert.ok(!safe.some((i) => i.field === "href"), "valid href must not warn")
})

test("missing page_handle for click=page warns without blocking", () => {
  const issues = trustBadgeIssues(badge({ type: "image", image_url: "/a.svg", click: "page", page_handle: "  " }))
  assert.ok(issues.some((i) => i.field === "page_handle" && !i.blocking))
})

test("empty html preview is reported as blocking (nothing would render)", () => {
  const issues = trustBadgeIssues(badge({ type: "html", html: "   " }))
  assert.ok(issues.some((i) => i.field === "html" && i.blocking))
  const wiped = trustBadgeIssues(badge({ type: "html", html: "<script>alert(1)</script>" }))
  assert.ok(wiped.some((i) => i.field === "html" && i.blocking))
})

test("readTrustBadges normalises legacy/partial json without throwing", () => {
  const items = readTrustBadges({
    version: 1,
    items: [
      { type: "html", html: SAMANDEHI_RAW, title: "ساماندهی" },
      { type: "image", image_url: "/a.svg", click: "bogus", invert: "yes" },
      "garbage",
      null,
    ],
  })
  assert.equal(items.length, 2)
  assert.equal(items[0].type, "html")
  assert.equal(items[0].image_url, "")
  assert.equal(items[1].click, "none")
  assert.equal(items[1].invert, false)
  assert.ok(items[0].id.length > 0 && items[1].id.length > 0)
  assert.deepEqual(readTrustBadges(null), [])
  assert.deepEqual(readTrustBadges({ items: "nope" }), [])
})

console.log(`\nfooter-trust-badges: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
