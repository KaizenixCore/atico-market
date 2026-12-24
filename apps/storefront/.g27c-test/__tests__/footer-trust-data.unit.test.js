"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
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
const node_assert_1 = require("node:assert");
const footer_trust_data_1 = require("../footer-trust-data");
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
/* ─── A) whitelist sanitizer ─────────────────────────────────────────────── */
test("script tag (with body) is removed, whitelisted img preserved", () => {
    const out = (0, footer_trust_data_1.sanitizeTrustHtml)(`<img src="https://x.test/a.png" alt="t"><script>alert(1)</script>`);
    node_assert_1.strict.ok(out.includes(`src="https://x.test/a.png"`), out);
    node_assert_1.strict.ok(!/<script/i.test(out), out);
    node_assert_1.strict.ok(!/alert\(1\)/.test(out), out);
});
test("multi-line <script> body is removed (only surrounding whitespace survives)", () => {
    const out = (0, footer_trust_data_1.sanitizeTrustHtml)(`<div>ok</div>\n<script type="text/javascript">\nvar a=1\n</script>`);
    node_assert_1.strict.equal(out.trim(), "<div>ok</div>");
    node_assert_1.strict.ok(!/<script/i.test(out), out);
    node_assert_1.strict.ok(!/var a=1/.test(out), out);
});
test("inline handlers (onerror/onmouseover/onclick) are dropped", () => {
    node_assert_1.strict.equal((0, footer_trust_data_1.sanitizeTrustHtml)(`<img src="https://x.test/a.png" onerror="alert(1)">`), `<img src="https://x.test/a.png" />`);
    node_assert_1.strict.equal((0, footer_trust_data_1.sanitizeTrustHtml)(`<div onmouseover="x()">hi</div>`), "<div>hi</div>");
});
test("javascript:/data:/protocol-relative URLs are rejected", () => {
    node_assert_1.strict.equal((0, footer_trust_data_1.sanitizeTrustHtml)(`<a href="javascript:alert(1)">x</a>`), "<span />x");
    node_assert_1.strict.equal((0, footer_trust_data_1.sanitizeTrustHtml)(`<img src="data:text/html,x">`), "<img />");
    node_assert_1.strict.equal((0, footer_trust_data_1.sanitizeTrustHtml)(`<a href="//evil.test">x</a>`), "<span />x");
});
test("non-whitelisted tags are stripped but their text is kept", () => {
    node_assert_1.strict.equal((0, footer_trust_data_1.sanitizeTrustHtml)(`<iframe src="https://evil.test">text</iframe>`), "text");
});
test("href-less <a> never renders (no href=\"#\")", () => {
    const out = (0, footer_trust_data_1.sanitizeTrustHtml)(`<a onclick="go()">قوانین</a>`);
    node_assert_1.strict.ok(!/<a/i.test(out), out);
    node_assert_1.strict.ok(out.includes("قوانین"), out);
});
test("official samandehi onclick=window.open becomes a real anchor with zero inline JS", () => {
    const src = `<div id="samandehi-badge"><img referrerpolicy="origin" id="rgv" onclick='window.open("https://logo.samandehi.ir/Verify.aspx?id=380548&p=abc", "Popup", "toolbar=no")' src="https://logo.samandehi.ir/logo.png"></div>`;
    const out = (0, footer_trust_data_1.sanitizeTrustHtml)(src);
    node_assert_1.strict.ok(/<a href="https:\/\/logo\.samandehi\.ir\/Verify\.aspx\?id=380548&p=abc" target="_blank" rel="noopener nofollow">/.test(out), out);
    node_assert_1.strict.ok(!/onclick/i.test(out), out);
    node_assert_1.strict.ok(!/window\.open/i.test(out), out);
});
test("safe styling attributes survive sanitization", () => {
    const out = (0, footer_trust_data_1.sanitizeTrustHtml)(`<img src="/trust-badges/zarinpal.svg" width="80" height="52" style="filter:invert(1)" alt="z">`);
    node_assert_1.strict.equal(out, `<img src="/trust-badges/zarinpal.svg" width="80" height="52" style="filter:invert(1)" alt="z" />`);
});
test("unbalanced tags are closed so the footer layout cannot break", () => {
    node_assert_1.strict.equal((0, footer_trust_data_1.sanitizeTrustHtml)(`<div><span>x`), "<div><span>x</span></div>");
});
test("extractWindowOpenUrl reads single- and double-quoted URLs only", () => {
    node_assert_1.strict.equal((0, footer_trust_data_1.extractWindowOpenUrl)(`window.open("https://a.test/x", "P")`), "https://a.test/x");
    node_assert_1.strict.equal((0, footer_trust_data_1.extractWindowOpenUrl)(`window.open('https://b.test/y')`), "https://b.test/y");
    node_assert_1.strict.equal((0, footer_trust_data_1.extractWindowOpenUrl)(`alert(1)`), null);
});
test("isSafeUrl allows https + site-relative, rejects the rest", () => {
    node_assert_1.strict.equal((0, footer_trust_data_1.isSafeUrl)("https://x.test/a"), true);
    node_assert_1.strict.equal((0, footer_trust_data_1.isSafeUrl)("/trust-badges/z.svg"), true);
    node_assert_1.strict.equal((0, footer_trust_data_1.isSafeUrl)("//evil.test"), false);
    node_assert_1.strict.equal((0, footer_trust_data_1.isSafeUrl)("javascript:alert(1)"), false);
    node_assert_1.strict.equal((0, footer_trust_data_1.isSafeUrl)("data:text/html,x"), false);
    node_assert_1.strict.equal((0, footer_trust_data_1.isSafeUrl)("ftp://x.test"), false);
    node_assert_1.strict.equal((0, footer_trust_data_1.isSafeUrl)(""), false);
});
/* ─── B) level 1 (managed JSON) ──────────────────────────────────────────── */
test("managed items: html is sanitized, invalid entries are dropped", () => {
    const items = (0, footer_trust_data_1.pickManagedTrustItems)({
        version: 1,
        items: [
            { id: "h1", type: "html", title: "H", html: `<img src="https://x.test/a.png"><script>bad()</script>` },
            { id: "empty-html", type: "html", title: "E", html: `<script>x()</script>` },
            { id: "no-image", type: "image", title: "N" },
            { id: "i1", type: "image", title: "I", image_url: "/trust-badges/zarinpal.svg", click: "url", href: "https://www.zarinpal.com/trustPage/aticomarket.com" },
            { id: "bad-href", type: "image", title: "B", image_url: "/x.svg", click: "url", href: "javascript:alert(1)" },
        ],
    });
    node_assert_1.strict.deepEqual(items.map((i) => i.id), ["h1", "i1", "bad-href"]);
    const h1 = items[0];
    node_assert_1.strict.ok(h1.html && !/<script/i.test(h1.html), String(h1.html));
    // unsafe href ⇒ the whole click action degrades to none (no dangerous link)
    node_assert_1.strict.equal(items[2].click, "none");
    node_assert_1.strict.equal(items[2].href, undefined);
});
test("managed items: empty / malformed JSON yields [] so level 2 can take over", () => {
    node_assert_1.strict.deepEqual((0, footer_trust_data_1.pickManagedTrustItems)(null), []);
    node_assert_1.strict.deepEqual((0, footer_trust_data_1.pickManagedTrustItems)({ items: [] }), []);
    node_assert_1.strict.deepEqual((0, footer_trust_data_1.pickManagedTrustItems)({ items: "nope" }), []);
});
/* ─── C) level 2 (legacy DB code fields) ─────────────────────────────────── */
test("legacy items: only non-empty fields become sanitized html items, in fixed order", () => {
    const items = (0, footer_trust_data_1.pickLegacyTrustItems)({
        footer_enamad_code: `<a href="https://trustseal.enamad.ir/?id=1" target="_blank"><img src="https://trustseal.enamad.ir/logo.aspx?id=1"></a>`,
        footer_zarinpal_code: "   ",
        footer_samandehi_code: `<img onclick='window.open("https://logo.samandehi.ir/Verify.aspx?id=2", "P")' src="https://logo.samandehi.ir/l.png">`,
        footer_aqayepardakht_code: null,
        footer_trust_badges_html: "",
    });
    node_assert_1.strict.deepEqual(items.map((i) => i.id), ["legacy_enamad", "legacy_samandehi"]);
    for (const it of items) {
        node_assert_1.strict.equal(it.type, "html");
        node_assert_1.strict.ok(it.html && it.html.trim().length > 0);
        node_assert_1.strict.ok(!/onclick|window\.open|<script/i.test(it.html), it.html);
    }
});
/* ─── D) three-level resolution ──────────────────────────────────────────── */
test("level 1 wins over legacy, legacy wins over fallback", () => {
    const legacy = { footer_enamad_code: `<a href="https://trustseal.enamad.ir/?id=1"><img src="https://trustseal.enamad.ir/l.png"></a>` };
    const managed = {
        items: [{ id: "m", type: "image", title: "M", image_url: "/m.svg" }],
    };
    node_assert_1.strict.deepEqual((0, footer_trust_data_1.buildFooterTrustBadges)({ footer_trust_badges_json: managed, ...legacy }).map((i) => i.id), ["m"]);
    node_assert_1.strict.deepEqual((0, footer_trust_data_1.buildFooterTrustBadges)(legacy).map((i) => i.id), ["legacy_enamad"]);
    node_assert_1.strict.deepEqual((0, footer_trust_data_1.buildFooterTrustBadges)({}).map((i) => i.id), footer_trust_data_1.FALLBACK_TRUST_BADGES.map((i) => i.id));
    node_assert_1.strict.deepEqual((0, footer_trust_data_1.buildFooterTrustBadges)(null).map((i) => i.id), footer_trust_data_1.FALLBACK_TRUST_BADGES.map((i) => i.id));
});
test("an all-invalid JSON level falls through to the fallback row (footer never empty)", () => {
    const items = (0, footer_trust_data_1.buildFooterTrustBadges)({
        footer_trust_badges_json: { items: [{ id: "x", type: "image", title: "no url" }] },
    });
    node_assert_1.strict.ok(items.length >= 7, `len=${items.length}`);
    node_assert_1.strict.equal(items[0].id, "enamad");
});
test("fallback row keeps unique ids, image type and the two local SVGs", () => {
    const ids = footer_trust_data_1.FALLBACK_TRUST_BADGES.map((i) => i.id);
    node_assert_1.strict.equal(new Set(ids).size, ids.length);
    node_assert_1.strict.ok(footer_trust_data_1.FALLBACK_TRUST_BADGES.every((i) => i.type === "image"));
    node_assert_1.strict.ok(footer_trust_data_1.FALLBACK_TRUST_BADGES.some((i) => i.image_url === "/trust-badges/zarinpal.svg"));
    node_assert_1.strict.ok(footer_trust_data_1.FALLBACK_TRUST_BADGES.some((i) => i.image_url === "/trust-badges/aqayepardakht.svg"));
    node_assert_1.strict.ok(footer_trust_data_1.FALLBACK_TRUST_BADGES.some((i) => i.click === "url" && /^https:\/\//.test(i.href || "")));
    // badges without a local asset stay as text chips — never <img src="">
    node_assert_1.strict.ok(footer_trust_data_1.FALLBACK_TRUST_BADGES.filter((i) => !i.image_url).length > 0);
});
/* ─── E) modal picking ───────────────────────────────────────────────────── */
test("only click=modal image items reach the client lightbox", () => {
    const items = (0, footer_trust_data_1.buildFooterTrustBadges)({
        footer_trust_badges_json: {
            items: [
                { id: "m1", type: "image", title: "M", image_url: "/m.svg", click: "modal", modal_image_url: "https://x.test/big.png", modal_caption: "توضیح" },
                { id: "u1", type: "image", title: "U", image_url: "/u.svg", click: "url", href: "https://x.test/trust" },
                { id: "h1", type: "html", title: "H", html: "<div>x</div>" },
            ],
        },
    });
    const modal = (0, footer_trust_data_1.pickTrustModalItems)(items);
    node_assert_1.strict.deepEqual(modal.map((m) => m.id), ["m1"]);
    node_assert_1.strict.equal(modal[0].modal_image_url, "https://x.test/big.png");
    node_assert_1.strict.equal(modal[0].modal_caption, "توضیح");
    // the default fallback row exposes no modal badge
    node_assert_1.strict.deepEqual((0, footer_trust_data_1.pickTrustModalItems)(footer_trust_data_1.FALLBACK_TRUST_BADGES), []);
});
test("modal badge falls back to its own image_url when no modal image is set", () => {
    const items = (0, footer_trust_data_1.buildFooterTrustBadges)({
        footer_trust_badges_json: {
            items: [{ id: "m2", type: "image", title: "M2", image_url: "/m2.svg", click: "modal", modal_caption: "فقط متن" }],
        },
    });
    node_assert_1.strict.equal((0, footer_trust_data_1.pickTrustModalItems)(items)[0].modal_image_url, "/m2.svg");
});
/* ─── summary ────────────────────────────────────────────────────────────── */
console.log(`\nfooter-trust-data: ${passed} passed, ${failed} failed`);
if (failed > 0)
    process.exit(1);
