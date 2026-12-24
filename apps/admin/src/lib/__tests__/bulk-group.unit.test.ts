/**
 * G61-S4c-B2e-9b — unit tests for lib/bulk-group-core.ts (selection state,
 * group-operation summary, dirty guards). Pure module → plain tsc toolchain:
 *
 *   cd apps/admin && npx tsc \
 *     src/lib/bulk-table-core.ts src/lib/bulk-group-core.ts \
 *     src/lib/__tests__/bulk-group.unit.test.ts \
 *     --outDir /tmp/g61-b2e9b --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g61-b2e9b/__tests__/bulk-group.unit.test.js
 */
import { strict as assert } from 'node:assert';
import {
  selectionState,
  summarizeBulkOutcome,
  formatGroupGuardFailure,
  dirtySelectedWarning,
  shouldWarnOnNav,
} from '../bulk-group-core';
import type { BulkPatch } from '../bulk-table-core';

let passed = 0;
let failed = 0;
let asserts = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✕ ${name}`);
    console.error(err);
  }
}
function eq<T>(a: T, b: T, msg: string) {
  asserts++;
  assert.strictEqual(a, b, `${msg} (actual=${String(a)}, expected=${String(b)})`);
}
function ok(v: unknown, msg: string) {
  asserts++;
  assert.ok(v, msg);
}

function main() {
  console.log('G61-S4c-B2e-9b bulk-group unit tests');

  // ── header checkbox three states ───────────────────────────────────────────
  test('selectionState: none selected → allSelected=false, indeterminate=false', () => {
    const s = selectionState(new Set(), ['a', 'b', 'c']);
    eq(s.allSelected, false, 'not all');
    eq(s.someSelected, false, 'not some');
    eq(s.indeterminate, false, 'not indeterminate');
  });

  test('selectionState: ALL page rows selected → allSelected=true, indeterminate=false', () => {
    const s = selectionState(new Set(['a', 'b', 'c']), ['a', 'b', 'c']);
    eq(s.allSelected, true, 'all selected');
    eq(s.indeterminate, false, 'no indeterminate when all');
  });

  test('selectionState: SOME page rows selected → indeterminate=true', () => {
    const s = selectionState(new Set(['a']), ['a', 'b', 'c']);
    eq(s.allSelected, false, 'not all');
    eq(s.indeterminate, true, 'indeterminate');
  });

  test('selectionState: selection from OTHER pages does not drive the header', () => {
    const s = selectionState(new Set(['x', 'y']), ['a', 'b']);
    eq(s.allSelected, false, 'foreign ids ignored');
    eq(s.indeterminate, false, 'no indeterminate');
  });

  // ── operation summary + guard failure ──────────────────────────────────────
  test('summarizeBulkOutcome: «X موفق / Y ناموفق»', () => {
    eq(summarizeBulkOutcome(3, 1), '3 موفق / 1 ناموفق', 'mixed');
    eq(summarizeBulkOutcome(5, 0), '5 موفق / 0 ناموفق', 'clean');
  });

  test('formatGroupGuardFailure: «حذف «نام» ممکن نیست: <پیام بکاند>»', () => {
    const msg = formatGroupGuardFailure('کرم گارنیر', 'محصول در سفارش #1042 استفاده شده است');
    eq(msg, 'حذف «کرم گارنیر» ممکن نیست: محصول در سفارش #1042 استفاده شده است', 'verbatim backend reason');
  });

  test('formatGroupGuardFailure: empty backend reason falls back', () => {
    ok(formatGroupGuardFailure('x', '').includes('خطای نامشخص'), 'fallback');
  });

  // ── dirty guards ───────────────────────────────────────────────────────────
  test('dirtySelectedWarning: a selected dirty row → warning', () => {
    const patches: Record<string, BulkPatch> = { a: { status: 'published' } };
    const warn = dirtySelectedWarning(new Set(['a', 'b']), patches);
    ok(warn !== null && warn.includes('اول ذخیره یا لغو کنید'), 'warns');
  });

  test('dirtySelectedWarning: clean selection → no warning', () => {
    const patches: Record<string, BulkPatch> = { a: { status: 'published' } };
    eq(dirtySelectedWarning(new Set(['b']), patches), null, 'no dirty selected');
    eq(dirtySelectedWarning(new Set(), patches), null, 'empty selection');
  });

  test('shouldWarnOnNav: dirty rows → warn on page/filter change', () => {
    eq(shouldWarnOnNav(0), false, 'clean');
    eq(shouldWarnOnNav(3), true, 'dirty');
  });

  console.log(`\npassed: ${passed}, failed: ${failed}, asserts: ${asserts}`);
  if (failed > 0) {
    console.error('\nUNIT TEST FAILURES');
    process.exit(1);
  }
}

main();