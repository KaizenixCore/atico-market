#!/usr/bin/env node
/**
 * F13.5 PHASE 0 — گارد ضد باگ F13.4 (مسیرهای حاوی «test»).
 *
 * کامپایلر Medusa (build-tools/compiler.js) به‌صورت silent هر مسیر که شامل
 * زیررشتهٔ "test" باشد را از کامپایل حذف می‌کند. این اسکریپت در prebuild
 * اجرا می‌شود تا route.ts در چنین مسیری را زود تشخیص دهد.
 *
 * allowlist (مسیرهای شناخته‌شدهٔ قدیمی — out of scope تعمیر):
 *   - src/api/admin/custom/sms-settings/test/route.ts
 *   - src/api/admin/custom/sms-settings/send-test/route.ts
 *   - src/api/admin/payment/zarinpal/test/route.ts
 * (ثبت در docs/KNOWN_ISSUES.md)
 */
import { readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(join(import.meta.dirname, ".."));
const SRC_API = join(ROOT, "src", "api");

const FORBIDDEN = ["test", "integration-tests", "unit-tests"];

const ALLOWLIST = [
  "api/admin/custom/sms-settings/test/route.ts",
  "api/admin/custom/sms-settings/send-test/route.ts",
  "api/admin/payment/zarinpal/test/route.ts",
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      walk(p, out);
    } else if (name === "route.ts" || name.endsWith(".route.ts")) {
      out.push(p);
    } else if (/(^|\/)route\.(ts|js)$/.test(name)) {
      out.push(p);
    }
  }
  return out;
}

const bad = [];
for (const f of walk(SRC_API)) {
  const rel = relative(ROOT, f).replace(/\\/g, "/");
  // همان سمنتیک کامپایلر: relativeFileName.includes(chunk) — زیررشته کل مسیر نسبی
  const hit = FORBIDDEN.find((chunk) => rel.includes(chunk));
  const isAllowlisted = ALLOWLIST.map((a) => `src/${a}`).includes(rel);
  if (hit && !isAllowlisted) {
    bad.push({ rel, hit });
  }
}

if (bad.length > 0) {
  console.error("[check-route-names] ⛔ route.ts در مسیر حاوی تست پیدا شد (کامپایلر Medusa آن را نادیده می‌گیرد):");
  for (const b of bad) console.error("   -", b.rel, `(chunk="${b.hit}")`);
  process.exit(1);
}
console.log("[check-route-names] ✅ هیچ route.ts در مسیر حاوی «test» پیدا نشد.");
process.exit(0);