/**
 * G61-S4c-B2e-9b-fix — unit tests for:
 *   • the row-checkbox selection toggle (bulk-selection.ts)
 *   • the per-column visibility filter (bulk-columns.ts)
 *
 * Run with the same plain-tsc toolchain as the other bulk unit tests:
 *   cd apps/admin && npx tsc \
 *     src/components/products/bulk/bulk-selection.ts \
 *     src/components/products/bulk/bulk-columns.ts \
 *     src/components/products/bulk/__tests__/bulk-columns.unit.test.ts \
 *     --outDir /tmp/g61-b2e9bfix --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g61-b2e9bfix/__tests__/bulk-columns.unit.test.js
 */
import { strict as assert } from 'node:assert';
import { toggleRowSelection } from '../bulk-selection';
import {
  columnCounter,
  computePopoverPosition,
  loadVisibleColumns,
  selectAllColumns,
  toggleColumnKey,
  visibleColumnsCount,
} from '../bulk-columns';

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

// ── row checkbox: click adds to selectedIds, second click removes ──────────
test('toggleRowSelection adds a row id on first click', () => {
  const { next, last } = toggleRowSelection(new Set(), 'p1', false, ['p1', 'p2', 'p3'], null);
  assert.ok(next.has('p1'));
  assert.ok(!next.has('p2'));
  assert.equal(last, 'p1');
});

test('toggleRowSelection removes a row id on second click', () => {
  const { next, last } = toggleRowSelection(new Set(['p1']), 'p1', false, ['p1', 'p2', 'p3'], 'p1');
  assert.ok(!next.has('p1'));
  assert.equal(next.size, 0);
  assert.equal(last, 'p1');
});

test('toggleRowSelection leaves other rows untouched', () => {
  const { next } = toggleRowSelection(new Set(['p2']), 'p1', false, ['p1', 'p2', 'p3'], 'p2');
  assert.ok(next.has('p2'));
  assert.ok(next.has('p1'));
  assert.equal(next.size, 2);
});

test('shift-click extends the selection range', () => {
  const { next } = toggleRowSelection(new Set(['p1']), 'p3', true, ['p1', 'p2', 'p3', 'p4'], 'p1');
  assert.deepEqual([...next].sort(), ['p1', 'p2', 'p3']);
});

// ── column filter: toggle / show-all / persistence / counter ───────────────
test('toggleColumnKey hides a visible column', () => {
  assert.deepEqual(toggleColumnKey(['a', 'b', 'c'], 'b'), ['a', 'c']);
});

test('toggleColumnKey shows a hidden column', () => {
  const next = toggleColumnKey(['a', 'c'], 'b');
  assert.deepEqual(next.slice().sort(), ['a', 'b', 'c']);
});

test('selectAllColumns includes every column', () => {
  assert.deepEqual(selectAllColumns(['a', 'b', 'c']), ['a', 'b', 'c']);
});

test('loadVisibleColumns returns the persisted keys', () => {
  assert.deepEqual(loadVisibleColumns('["supplier_id","sku"]', ['supplier_id', 'sku', 'rounding']), [
    'supplier_id',
    'sku',
  ]);
});

test('loadVisibleColumns drops unknown keys', () => {
  assert.deepEqual(loadVisibleColumns('["supplier_id","nope"]', ['supplier_id', 'sku']), ['supplier_id']);
});

test('loadVisibleColumns falls back on garbage or null', () => {
  assert.deepEqual(loadVisibleColumns('not-json', ['supplier_id']), ['supplier_id']);
  assert.deepEqual(loadVisibleColumns(null, ['supplier_id', 'sku']), ['supplier_id', 'sku']);
});

test('columnCounter reports X/Y', () => {
  assert.equal(columnCounter(8, 12), '8/12');
});

// ── G61-S4c-B2e-9c-fix — v2 sanitize + counter ─────────────────────────────
test('v2 sanitize: corrupt JSON → show all', () => {
  assert.deepEqual(loadVisibleColumns('not-json', ['supplier_id', 'sku']), ['supplier_id', 'sku']);
});

test('v2 sanitize: stored empty array → show all (fixes the ۰/۱۲ on startup)', () => {
  assert.deepEqual(loadVisibleColumns('[]', ['supplier_id', 'sku']), ['supplier_id', 'sku']);
});

test('v2 sanitize: stored non-array → show all', () => {
  assert.deepEqual(loadVisibleColumns('"supplier_id"', ['supplier_id', 'sku']), ['supplier_id', 'sku']);
});

test('v2 sanitize: unknown ids are dropped, known ids kept', () => {
  const out = loadVisibleColumns('["sku","nope","supplier_id"]', ['supplier_id', 'sku', 'rounding']);
  assert.deepEqual(out.slice().sort(), ['sku', 'supplier_id']);
});

test('removing the LAST column is allowed; show-all always restores everything', () => {
  assert.deepEqual(toggleColumnKey(['sku'], 'sku'), []);
  assert.deepEqual(visibleColumnsCount([], ['supplier_id', 'sku']), 0);
  assert.deepEqual(selectAllColumns(['supplier_id', 'sku']), ['supplier_id', 'sku']);
});

test('toggle one column → the X/Y counter is correct (hidden and shown again)', () => {
  const all = ['supplier_id', 'sku', 'rounding'];
  const hidden = toggleColumnKey(all, 'sku');
  assert.equal(visibleColumnsCount(hidden, all), 2);
  assert.equal(columnCounter(visibleColumnsCount(hidden, all), all.length), '2/3');
  const restored = toggleColumnKey(hidden, 'sku');
  assert.equal(columnCounter(visibleColumnsCount(restored, all), all.length), '3/3');
});

// ── G61-S4c-B2e-9c-fix2 — computePopoverPosition ────────────────────────────
test('computePopoverPosition: opens DOWN when the panel fits below', () => {
  const p = computePopoverPosition(
    { top: 100, bottom: 140, left: 20, right: 180 },
    { width: 560, height: 300 },
    { width: 1366, height: 900 }
  );
  assert.equal(p.top, 146); // 140 + 6
  assert.equal(p.bottom, null);
  assert.equal(p.maxHeight, 752); // 900 - 140 - 8
});

test('computePopoverPosition: FLIPS UP when above has more room', () => {
  const p = computePopoverPosition(
    { top: 600, bottom: 640, left: 20, right: 180 },
    { width: 560, height: 300 },
    { width: 1366, height: 800 }
  );
  assert.equal(p.top, null);
  assert.equal(p.bottom, 206); // 800 - 600 + 6
  assert.equal(p.maxHeight, 592); // 600 - 8
});

test('computePopoverPosition: neither side fits → maxHeight = the larger side, no fixed 60vh', () => {
  const p = computePopoverPosition(
    { top: 95, bottom: 135, left: 20, right: 180 },
    { width: 560, height: 300 },
    { width: 1366, height: 200 }
  );
  assert.equal(p.maxHeight, 87); // max(200-135-8=57, 95-8=87)
  assert.equal(p.bottom, 111); // 200 - 95 + 6
});

test('computePopoverPosition: horizontal clamp in a narrow viewport', () => {
  const p = computePopoverPosition(
    { top: 50, bottom: 90, left: 60, right: 100 },
    { width: 560, height: 300 },
    { width: 400, height: 900 }
  );
  assert.equal(p.right, 8); // clamped to the margin when the panel is wider than the viewport
});

test('computePopoverPosition: keeps the button alignment when it fits horizontally', () => {
  const p = computePopoverPosition(
    { top: 50, bottom: 90, left: 1000, right: 1200 },
    { width: 560, height: 300 },
    { width: 1366, height: 900 }
  );
  assert.equal(p.right, 166); // 1366 - 1200
});

console.log(`bulk-columns: ${passed} checks passed`);