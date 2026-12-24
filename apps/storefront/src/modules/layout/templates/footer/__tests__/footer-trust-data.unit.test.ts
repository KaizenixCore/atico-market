/**
 * G25 — unit tests for the footer trust-badge pure logic
 * (sanitizer + 3-level source resolution + modal pick).
 *
 * The storefront app has no jest runner, so — like
 * apps/admin/src/lib/__tests__/category-tree.unit.test.ts — this file is run
 * through the repository's existing toolchain:
 *
 *   cd apps/storefront && npx tsc \
 *     src/modules/layout/templates/footer/footer-trust-data.ts \
 *     src/modules/layout/templates/footer/__tests__/footer-trust-data.unit.test.ts \
 *     --outDir .g27c-test --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node .g27c-test/__tests__/footer-trust-data.unit.test.js
 *
 * G27b note: the output directory must stay INSIDE apps/storefront (not /tmp)
 * because footer-trust-data.ts now imports the workspace package
 * `@atico/content-core` (shared trust-HTML sanitizer) and node has to walk up
 * to the repo's node_modules to resolve it. It is a throwaway dir.
 */
import { strict as assert } from "node:assert"
import {
  sanitizeTrustHtml,
  extractWindowOpenUrl,
  isSafeUrl,
  pickLegacyTrustItems,
  pickManagedTrustItems,
  pickTrustModalItems,
  buildFooterTrustBadges,
  FALLBACK_TRUST_BADGES,
  type FooterTrustBadgesJson,
} from "../footer-trust-data"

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

/* ─── A) whitelist sanitizer ─────────────────────────────────────────────── */

test("script tag (with body) is removed, whitelisted img preserved", () => {
  const out = sanitizeTrustHtml(
    `<img src="https://x.test/a.png" alt="t"><script>alert(1)</script>`
  )
  assert.ok(out.includes(`src="https://x.test/a.png"`), out)
  assert.ok(!/<script/i.test(out), out)
  assert.ok(!/alert\(1\)/.test(out), out)
})

test("multi-line <script> body is removed (only surrounding whitespace survives)", () => {
  const out = sanitizeTrustHtml(`<div>ok</div>\n<script type="text/javascript">\nvar a=1\n</script>`)
  assert.equal(out.trim(), "<div>ok</div>")
  assert.ok(!/<script/i.test(out), out)
  assert.ok(!/var a=1/.test(out), out)
})

test("inline handlers (onerror/onmouseover/onclick) are dropped", () => {
  assert.equal(
    sanitizeTrustHtml(`<img src="https://x.test/a.png" onerror="alert(1)">`),
    `<img src="https://x.test/a.png" />`
  )
  assert.equal(sanitizeTrustHtml(`<div onmouseover="x()">hi</div>`), "<div>hi</div>")
})

test("javascript:/data:/protocol-relative URLs are rejected", () => {
  assert.equal(sanitizeTrustHtml(`<a href="javascript:alert(1)">x</a>`), "<span>x</span>")
  assert.equal(sanitizeTrustHtml(`<img src="data:text/html,x">`), "<img />")
  assert.equal(sanitizeTrustHtml(`<a href="//evil.test">x</a>`), "<span>x</span>")
  assert.equal(isSafeUrl("/\\evil.test"), false)
})

test("unsafe onclick URLs and malformed tag syntax cannot become active markup", () => {
  const clicked = sanitizeTrustHtml(`<img onclick='window.open("javascript:alert(1)")' src="https://x.test/a.png">`)
  assert.ok(!/href\s*=\s*["']javascript:/i.test(clicked), clicked)
  assert.ok(!/onclick/i.test(clicked), clicked)

  const malformed = sanitizeTrustHtml(`<svg/onload=alert(1)>x`)
  assert.ok(!/<svg\b/i.test(malformed), malformed)
  assert.ok(malformed.includes("&lt;svg/onload=alert(1)&gt;"), malformed)

  const style = sanitizeTrustHtml(`<span style="background:url(https://attacker.test/x)">x</span>`)
  assert.ok(!/attacker\.test/.test(style), style)
})

test("non-whitelisted tags are stripped but their text is kept", () => {
  assert.equal(sanitizeTrustHtml(`<iframe src="https://evil.test">text</iframe>`), "text")
})

test("href-less <a> never renders (no href=\"#\")", () => {
  const out = sanitizeTrustHtml(`<a onclick="go()">قوانین</a>`)
  assert.ok(!/<a/i.test(out), out)
  assert.ok(out.includes("قوانین"), out)
})

test("official samandehi onclick=window.open becomes a real anchor with zero inline JS", () => {
  const src = `<div id="samandehi-badge"><img referrerpolicy="origin" id="rgv" onclick='window.open("https://logo.samandehi.ir/Verify.aspx?id=380548&p=abc", "Popup", "toolbar=no")' src="https://logo.samandehi.ir/logo.png"></div>`
  const out = sanitizeTrustHtml(src)
  assert.ok(
    /<a href="https:\/\/logo\.samandehi\.ir\/Verify\.aspx\?id=380548&amp;p=abc" target="_blank" rel="noopener nofollow">/.test(out),
    out
  )
  assert.ok(!/onclick/i.test(out), out)
  assert.ok(!/window\.open/i.test(out), out)
})

test("safe styling attributes survive sanitization", () => {
  const out = sanitizeTrustHtml(
    `<img src="/trust-badges/zarinpal.svg" width="80" height="52" style="filter:invert(1)" alt="z">`
  )
  assert.equal(
    out,
    `<img src="/trust-badges/zarinpal.svg" width="80" height="52" style="filter:invert(1)" alt="z" />`
  )
})

test("unbalanced tags are closed so the footer layout cannot break", () => {
  assert.equal(sanitizeTrustHtml(`<div><span>x`), "<div><span>x</span></div>")
})

test("extractWindowOpenUrl reads single- and double-quoted URLs only", () => {
  assert.equal(extractWindowOpenUrl(`window.open("https://a.test/x", "P")`), "https://a.test/x")
  assert.equal(extractWindowOpenUrl(`window.open('https://b.test/y')`), "https://b.test/y")
  assert.equal(extractWindowOpenUrl(`alert(1)`), null)
})

test("isSafeUrl allows https + site-relative, rejects the rest", () => {
  assert.equal(isSafeUrl("https://x.test/a"), true)
  assert.equal(isSafeUrl("/trust-badges/z.svg"), true)
  assert.equal(isSafeUrl("//evil.test"), false)
  assert.equal(isSafeUrl("javascript:alert(1)"), false)
  assert.equal(isSafeUrl("data:text/html,x"), false)
  assert.equal(isSafeUrl("ftp://x.test"), false)
  assert.equal(isSafeUrl(""), false)
})

/* ─── B) level 1 (managed JSON) ──────────────────────────────────────────── */

test("managed items: html is sanitized, invalid entries are dropped", () => {
  const items = pickManagedTrustItems({
    version: 1,
    items: [
      { id: "h1", type: "html", title: "H", html: `<img src="https://x.test/a.png"><script>bad()</script>` },
      { id: "empty-html", type: "html", title: "E", html: `<script>x()</script>` },
      { id: "no-image", type: "image", title: "N" },
      { id: "i1", type: "image", title: "I", image_url: "/trust-badges/zarinpal.svg", click: "url", href: "https://www.zarinpal.com/trustPage/aticomarket.com" },
      { id: "bad-href", type: "image", title: "B", image_url: "/x.svg", click: "url", href: "javascript:alert(1)" },
    ],
  })
  assert.deepEqual(items.map((i) => i.id), ["h1", "i1", "bad-href"])
  const h1 = items[0]
  assert.ok(h1.html && !/<script/i.test(h1.html), String(h1.html))
  // unsafe href ⇒ the whole click action degrades to none (no dangerous link)
  assert.equal(items[2].click, "none")
  assert.equal(items[2].href, undefined)
})

test("managed items: empty / malformed JSON yields [] so level 2 can take over", () => {
  assert.deepEqual(pickManagedTrustItems(null), [])
  assert.deepEqual(pickManagedTrustItems({ items: [] }), [])
  assert.deepEqual(pickManagedTrustItems({ items: "nope" } as unknown as { items: never[] }), [])
})

/* ─── C) level 2 (legacy DB code fields) ─────────────────────────────────── */

test("legacy items: only non-empty fields become sanitized html items, in fixed order", () => {
  const items = pickLegacyTrustItems({
    footer_enamad_code: `<a href="https://trustseal.enamad.ir/?id=1" target="_blank"><img src="https://trustseal.enamad.ir/logo.aspx?id=1"></a>`,
    footer_zarinpal_code: "   ",
    footer_samandehi_code: `<img onclick='window.open("https://logo.samandehi.ir/Verify.aspx?id=2", "P")' src="https://logo.samandehi.ir/l.png">`,
    footer_aqayepardakht_code: null,
    footer_trust_badges_html: "",
  })
  assert.deepEqual(items.map((i) => i.id), ["legacy_enamad", "legacy_samandehi"])
  for (const it of items) {
    assert.equal(it.type, "html")
    assert.ok(it.html && it.html.trim().length > 0)
    assert.ok(!/onclick|window\.open|<script/i.test(it.html!), it.html)
  }
})

/* ─── D) three-level resolution ──────────────────────────────────────────── */

test("level 1 wins over legacy, legacy wins over fallback", () => {
  const legacy = { footer_enamad_code: `<a href="https://trustseal.enamad.ir/?id=1"><img src="https://trustseal.enamad.ir/l.png"></a>` }
  const managed: FooterTrustBadgesJson = {
    items: [{ id: "m", type: "image", title: "M", image_url: "/m.svg" }],
  }

  assert.deepEqual(
    buildFooterTrustBadges({ footer_trust_badges_json: managed, ...legacy }).map((i) => i.id),
    ["m"]
  )
  assert.deepEqual(buildFooterTrustBadges(legacy).map((i) => i.id), ["legacy_enamad"])
  assert.deepEqual(buildFooterTrustBadges({}).map((i) => i.id), FALLBACK_TRUST_BADGES.map((i) => i.id))
  assert.deepEqual(buildFooterTrustBadges(null).map((i) => i.id), FALLBACK_TRUST_BADGES.map((i) => i.id))
})

test("an all-invalid JSON level falls through to the fallback row (footer never empty)", () => {
  const items = buildFooterTrustBadges({
    footer_trust_badges_json: { items: [{ id: "x", type: "image", title: "no url" }] },
  })
  assert.ok(items.length >= 7, `len=${items.length}`)
  assert.equal(items[0].id, "enamad")
})

test("fallback row keeps unique ids, image type and the two local SVGs", () => {
  const ids = FALLBACK_TRUST_BADGES.map((i) => i.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(FALLBACK_TRUST_BADGES.every((i) => i.type === "image"))
  assert.ok(FALLBACK_TRUST_BADGES.some((i) => i.image_url === "/trust-badges/zarinpal.svg"))
  assert.ok(FALLBACK_TRUST_BADGES.some((i) => i.image_url === "/trust-badges/aqayepardakht.svg"))
  assert.ok(FALLBACK_TRUST_BADGES.some((i) => i.click === "url" && /^https:\/\//.test(i.href || "")))
  // badges without a local asset stay as text chips — never <img src="">
  assert.ok(FALLBACK_TRUST_BADGES.filter((i) => !i.image_url).length > 0)
})

/* ─── E) modal picking ───────────────────────────────────────────────────── */

test("only click=modal image items reach the client lightbox", () => {
  const items = buildFooterTrustBadges({
    footer_trust_badges_json: {
      items: [
        { id: "m1", type: "image", title: "M", image_url: "/m.svg", click: "modal", modal_image_url: "https://x.test/big.png", modal_caption: "توضیح" },
        { id: "u1", type: "image", title: "U", image_url: "/u.svg", click: "url", href: "https://x.test/trust" },
        { id: "h1", type: "html", title: "H", html: "<div>x</div>" },
      ],
    },
  })
  const modal = pickTrustModalItems(items)
  assert.deepEqual(modal.map((m) => m.id), ["m1"])
  assert.equal(modal[0].modal_image_url, "https://x.test/big.png")
  assert.equal(modal[0].modal_caption, "توضیح")
  // the default fallback row exposes no modal badge
  assert.deepEqual(pickTrustModalItems(FALLBACK_TRUST_BADGES), [])
})

test("modal badge falls back to its own image_url when no modal image is set", () => {
  const items = buildFooterTrustBadges({
    footer_trust_badges_json: {
      items: [{ id: "m2", type: "image", title: "M2", image_url: "/m2.svg", click: "modal", modal_caption: "فقط متن" }],
    },
  })
  assert.equal(pickTrustModalItems(items)[0].modal_image_url, "/m2.svg")
})

/* ─── summary ────────────────────────────────────────────────────────────── */

console.log(`\nfooter-trust-data: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
