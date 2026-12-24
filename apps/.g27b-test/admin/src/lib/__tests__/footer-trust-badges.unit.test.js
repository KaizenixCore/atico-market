"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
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
const node_assert_1 = require("node:assert");
const footer_trust_badges_1 = require("../footer-trust-badges");
// The storefront's real level-1 picker + sanitizer — parity source of truth.
const footer_trust_data_1 = require("../../../../storefront/src/modules/layout/templates/footer/footer-trust-data");
let passed = 0;
let failed = 0;
function test(name, fn) {
    try {
        fn();
        passed++;
        console.log(`  ✓ ${name}`);
    }
    catch (err) {
        failed++;
        console.error(`  ✕ ${name}`);
        console.error(err);
    }
}
function badge(over) {
    return { ...(0, footer_trust_badges_1.emptyTrustBadge)(), id: "b1", ...over };
}
/* The real samandehi snippet shape: onclick on the <img> itself (the case the
 * sanitizer rewrites into a real anchor). Same fixture as the storefront test. */
const SAMANDEHI_RAW = `<div id="samandehi-badge"><img referrerpolicy="origin" id="rgv" onclick='window.open("https://logo.samandehi.ir/Verify.aspx?id=380548&p=abc", "Popup", "toolbar=no")' src="https://logo.samandehi.ir/logo.png"></div>`;
/**
 * Every corpus entry is also fed to the storefront picker; the two must agree.
 * `expected` documents the intent of each case.
 */
const CORPUS = [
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
];
test("panel sanitizer output is identical to the storefront sanitizer", () => {
    for (const entry of CORPUS) {
        const raw = String(entry.raw.html ?? "");
        node_assert_1.strict.equal((0, footer_trust_badges_1.sanitizedTrustBadgeHtml)(raw), (0, footer_trust_data_1.sanitizeTrustHtml)(raw), `panel and storefront sanitizers disagree on: ${entry.name}`);
    }
    // spot-check the guarantees that matter for the footer's security posture
    const cleaned = (0, footer_trust_badges_1.sanitizedTrustBadgeHtml)(SAMANDEHI_RAW);
    node_assert_1.strict.ok(!/on\w+=/i.test(cleaned), `inline handler survived: ${cleaned}`);
    node_assert_1.strict.ok(!cleaned.includes("javascript:"), `javascript: survived: ${cleaned}`);
    node_assert_1.strict.ok(cleaned.includes('href="https://logo.samandehi.ir/Verify.aspx?id=380548&p=abc"'));
    node_assert_1.strict.ok(cleaned.includes('target="_blank"'));
    node_assert_1.strict.ok(cleaned.includes('rel="noopener nofollow"'));
    node_assert_1.strict.ok(!/<script/i.test((0, footer_trust_badges_1.sanitizedTrustBadgeHtml)("<script>x</script><img src=\"https://a.ir/l.png\">")));
});
test("isTrustBadgeRenderable matches storefront pickManagedTrustItems exactly", () => {
    for (const entry of CORPUS) {
        const mine = (0, footer_trust_badges_1.isTrustBadgeRenderable)(badge(entry.raw));
        const storefront = (0, footer_trust_data_1.pickManagedTrustItems)({ version: 1, items: [entry.raw] }).length === 1;
        node_assert_1.strict.equal(mine, entry.expected, `${entry.name}: panel said ${mine}, expected ${entry.expected}`);
        node_assert_1.strict.equal(mine, storefront, `${entry.name}: panel (${mine}) disagrees with storefront (${storefront})`);
    }
});
test("blocking issues = exactly the cases where the site renders nothing", () => {
    for (const entry of CORPUS) {
        const b = badge(entry.raw);
        const blocking = (0, footer_trust_badges_1.blockingTrustBadgeIssues)(b).length > 0;
        node_assert_1.strict.equal(blocking, !entry.expected, `${entry.name}: blocking=${blocking} but renderable=${entry.expected}`);
    }
});
test("conditional validation: html mode never complains about image fields", () => {
    const htmlBadge = badge({ type: "html", html: SAMANDEHI_RAW, image_url: "", click: "url", href: "" });
    const issues = (0, footer_trust_badges_1.trustBadgeIssues)(htmlBadge);
    node_assert_1.strict.ok(!issues.some((i) => i.field === "image_url"), "image_url flagged for html badge");
    // click=url without href is a warning here (html codes carry their own link)
    node_assert_1.strict.ok(issues.some((i) => i.field === "href" && !i.blocking));
});
test("conditional validation: image mode flags the missing url as blocking", () => {
    const issues = (0, footer_trust_badges_1.trustBadgeIssues)(badge({ type: "image", image_url: "" }));
    const url = issues.find((i) => i.field === "image_url");
    node_assert_1.strict.ok(url && url.blocking);
});
test("unsafe href is reported as a non-blocking warning", () => {
    const issues = (0, footer_trust_badges_1.trustBadgeIssues)(badge({ type: "image", image_url: "/a.svg", click: "url", href: "javascript:alert(1)" }));
    const href = issues.find((i) => i.field === "href");
    node_assert_1.strict.ok(href && !href.blocking, "unsafe href must warn, not block");
    const safe = (0, footer_trust_badges_1.trustBadgeIssues)(badge({ type: "image", image_url: "/a.svg", click: "url", href: "https://trustseal.enamad.ir/?id=1" }));
    node_assert_1.strict.ok(!safe.some((i) => i.field === "href"), "valid href must not warn");
});
test("missing page_handle for click=page warns without blocking", () => {
    const issues = (0, footer_trust_badges_1.trustBadgeIssues)(badge({ type: "image", image_url: "/a.svg", click: "page", page_handle: "  " }));
    node_assert_1.strict.ok(issues.some((i) => i.field === "page_handle" && !i.blocking));
});
test("empty html preview is reported as blocking (nothing would render)", () => {
    const issues = (0, footer_trust_badges_1.trustBadgeIssues)(badge({ type: "html", html: "   " }));
    node_assert_1.strict.ok(issues.some((i) => i.field === "html" && i.blocking));
    const wiped = (0, footer_trust_badges_1.trustBadgeIssues)(badge({ type: "html", html: "<script>alert(1)</script>" }));
    node_assert_1.strict.ok(wiped.some((i) => i.field === "html" && i.blocking));
});
test("readTrustBadges normalises legacy/partial json without throwing", () => {
    const items = (0, footer_trust_badges_1.readTrustBadges)({
        version: 1,
        items: [
            { type: "html", html: SAMANDEHI_RAW, title: "ساماندهی" },
            { type: "image", image_url: "/a.svg", click: "bogus", invert: "yes" },
            "garbage",
            null,
        ],
    });
    node_assert_1.strict.equal(items.length, 2);
    node_assert_1.strict.equal(items[0].type, "html");
    node_assert_1.strict.equal(items[0].image_url, "");
    node_assert_1.strict.equal(items[1].click, "none");
    node_assert_1.strict.equal(items[1].invert, false);
    node_assert_1.strict.ok(items[0].id.length > 0 && items[1].id.length > 0);
    node_assert_1.strict.deepEqual((0, footer_trust_badges_1.readTrustBadges)(null), []);
    node_assert_1.strict.deepEqual((0, footer_trust_badges_1.readTrustBadges)({ items: "nope" }), []);
});
console.log(`\nfooter-trust-badges: ${passed} passed, ${failed} failed`);
if (failed > 0)
    process.exit(1);
