/**
 * G61-S4c-B2e-9c — unit tests for:
 *   • resolveStockStatus   — stock column (same enum as ProductForm InventoryBadge)
 *   • quickEditFormKey / resolveEditProductId — quick-modal edit identity
 *
 * Run with the same plain-tsc toolchain as the other bulk unit tests:
 *   cd apps/admin && npx tsc \
 *     src/components/products/bulk/bulk-edit.ts \
 *     src/components/products/bulk/__tests__/bulk-edit.unit.test.ts \
 *     --outDir /tmp/g61-b2e9c --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck && \
 *     node /tmp/g61-b2e9c/__tests__/bulk-edit.unit.test.js
 */
import { strict as assert } from 'node:assert';
import {
  quickEditFormKey,
  resolveEditProductId,
  resolveStockStatus,
} from '../bulk-edit';

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

// ── resolveStockStatus — 4 states (in_stock / out_of_stock / preorder / «—») ──
test('in_stock: quantity > 0', () =>
  assert.equal(
    resolveStockStatus({ manage_inventory: true, inventory_quantity: 42, allow_backorder: false }),
    'in_stock'
  ));

test('in_stock: unmanaged inventory (form: «نامحدود»)', () =>
  assert.equal(
    resolveStockStatus({ manage_inventory: false, inventory_quantity: 0, allow_backorder: false }),
    'in_stock'
  ));

test('out_of_stock: zero quantity without backorder', () =>
  assert.equal(
    resolveStockStatus({ manage_inventory: true, inventory_quantity: 0, allow_backorder: false }),
    'out_of_stock'
  ));

test('preorder: zero quantity with backorder', () =>
  assert.equal(
    resolveStockStatus({ manage_inventory: true, inventory_quantity: 0, allow_backorder: true }),
    'preorder'
  ));

test('unknown quantity → null («—», never «ناموجود»)', () => {
  assert.equal(
    resolveStockStatus({ manage_inventory: true, inventory_quantity: undefined, allow_backorder: false }),
    null
  );
  assert.equal(
    resolveStockStatus({ manage_inventory: null, inventory_quantity: undefined, allow_backorder: null }),
    null
  );
});

// ── quick modal edit identity ──
test('quickEditFormKey: create never collides with a product id', () => {
  assert.equal(quickEditFormKey('create'), 'create');
  assert.equal(quickEditFormKey('edit', 'prod_1'), 'prod_1');
});

test('quickEditFormKey: switching productId changes the form key (no cached data)', () => {
  assert.notEqual(quickEditFormKey('edit', 'prod_1'), quickEditFormKey('edit', 'prod_2'));
  assert.notEqual(quickEditFormKey('edit', 'prod_1'), quickEditFormKey('create'));
});

test('resolveEditProductId: only edit mode with a real id returns it', () => {
  assert.equal(resolveEditProductId('create', 'prod_1'), null);
  assert.equal(resolveEditProductId('edit', 'prod_1'), 'prod_1');
  assert.equal(resolveEditProductId('edit', null), null);
  assert.equal(resolveEditProductId('edit', undefined), null);
});

console.log(`bulk-edit: ${passed} checks passed`);