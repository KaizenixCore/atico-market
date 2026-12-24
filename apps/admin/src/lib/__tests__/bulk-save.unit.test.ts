/**
 * G61-S4c-B2e-9a — unit tests for lib/bulk-save-core.ts (validator + save
 * payload + precise errors). The core is pure (relative imports only) so this
 * runs through the repository's existing tsc+node toolchain:
 *
 *   cd apps/admin && npx tsc \
 *     src/lib/bulk-table-core.ts src/lib/bulk-save-core.ts \
 *     src/lib/products/build-product-payload.ts \
 *     src/components/products/bulk/quick-product-core.ts \
 *     src/lib/__tests__/bulk-save.unit.test.ts \
 *     --outDir /tmp/g61-b2e9a --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g61-b2e9a/__tests__/bulk-save.unit.test.js
 */
import { strict as assert } from 'node:assert';
import {
  buildBulkRowDiff,
  buildProductUpdatePayload,
  formatBulkRowError,
  normalizeBulkValue,
  validateBulkRow,
  type BulkRowDeps,
} from '../bulk-save-core';
import type { BulkPatch, BulkProductView } from '../bulk-table-core';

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

const deps: BulkRowDeps = {
  brands: [{ id: 'brand_1', name: 'گارنیر' }],
  categories: [{ id: 'cat_a', name: 'آرایشی' }, { id: 'cat_b', name: 'مراقبت پوست' }],
  suppliers: [{ id: 'sup_1', name: 'تامین آتیکو' }],
  brandByName: new Map([
    ['brand_1', { id: 'brand_1', name: 'گارنیر', logo_url: 'https://x/logo.png' }],
    ['گارنیر', { id: 'brand_1', name: 'گارنیر', logo_url: 'https://x/logo.png' }],
  ]),
  fieldLabel: (key) => key,
};

function sampleRow(overrides: Partial<BulkProductView> = {}): BulkProductView {
  const cost = {
    id: 'pcost_1', product_id: 'prod_1', variant_id: null as string | null,
    pricing_mode: 'auto' as const, supplier_name: null as string | null, supplier_id: 'sup_1',
    supplier_cost_toman: 100000, shipping_cost_toman: 0,
    profit_mode: 'percent' as const, profit_percent: 25, profit_fixed_toman: null as number | null,
    special_profit_mode: 'percent' as const, special_profit_percent: 10,
    special_profit_fixed_toman: null as number | null, rounding: 1000, sale_enabled: true,
    updated_at: '2026-10-02T07:00:00.000Z',
  };
  return {
    id: 'prod_1', handle: 'garnier', title: 'کرم گارنیر', status: 'draft',
    thumbnail: null, description: null, variant_count: 1, content: {},
    seo: { meta_title: null, meta_description: null },
    categories: [{ id: 'cat_a', name: 'آرایشی', handle: 'arayeshi' }],
    supplier: { id: 'sup_1', name: 'تامین آتیکو' },
    product_level_cost: cost,
    updated_at: '2026-10-02T07:00:00.000Z',
    variants: [
      {
        variant_id: 'var_1', sku: 'SKU-1', manage_inventory: true, allow_backorder: false,
        cost, cost_source: 'product' as const,
        computed: {
          baseToman: 100000, listToman: 125000, specialToman: 110000, specialPercent: 12,
          markupPct: 25, marginPct: 20, errors: [], warnings: [],
        },
        live: {
          base_amount_rial: 1250000, sale_amount_rial: 1100000, discount_percent: 12,
          price_list_type: 'default', sale_starts_at: null, sale_ends_at: null,
        },
        stored: { starts_at: null, ends_at: null },
        drift: { list: false, special: false, percent: false, any: false },
        state: 'applied',
      },
    ],
    completeness: { percent: 80, missing: ['image'] },
    ...overrides,
  };
}
function main() {
  console.log('G61-S4c-B2e-9a bulk-save unit tests');

  // ── valid combos → NO validator error ──────────────────────────────────────
  test('validator: valid category/brand/supplier/status combos give NO error', () => {
    const row = sampleRow();
    const patch: BulkPatch = {
      status: 'published',
      brand_id: 'brand_1',
      supplier_id: 'sup_1',
      category_ids: ['cat_a', 'cat_b'],
    };
    const { errors } = validateBulkRow(row, patch, deps);
    eq(errors.length, 0, `no errors for valid combos (got ${JSON.stringify(errors)})`);
  });

  test('validator: clearing a combo (null) is valid', () => {
    const { errors } = validateBulkRow(sampleRow(), { supplier_id: null, brand_id: null }, deps);
    eq(errors.length, 0, 'null brand/supplier accepted');
  });

  test('validator: unknown brand id → precise per-field error', () => {
    const { errors } = validateBulkRow(sampleRow(), { brand_id: 'nope' }, deps);
    eq(errors.length, 1, 'one error');
    eq(errors[0].field, 'brand_id', 'field = brand_id');
    ok(errors[0].message.includes('برند'), 'Persian message names the brand');
  });

  test('validator: unknown category id → precise per-field error', () => {
    const { errors } = validateBulkRow(sampleRow(), { category_ids: ['cat_a', 'ghost'] }, deps);
    eq(errors.length, 1, 'one error');
    eq(errors[0].field, 'category_ids', 'field = category_ids');
  });

  test('validator: invalid status → precise per-field error', () => {
    const { errors } = validateBulkRow(sampleRow(), { status: 'bogus' }, deps);
    eq(errors.length, 1, 'one error');
    eq(errors[0].field, 'status', 'field = status');
  });

  // ── type normalization (the false-error fix) ───────────────────────────────
  test('normalizeBulkValue: string rounding → number (no more 400)', () => {
    eq(normalizeBulkValue('rounding', '1000'), 1000, 'string → number');
    eq(normalizeBulkValue('rounding', 1000), 1000, 'number stays');
    eq(normalizeBulkValue('rounding', 'abc'), 'abc', 'invalid stays for validation');
  });

  test('normalizeBulkValue: Persian-digit cost string → number', () => {
    eq(normalizeBulkValue('supplier_cost_toman', '۱۲٬۵۰۰'), 12500, 'persian digits + separator');
  });

  test('normalizeBulkValue: DOM-node-like value is sanitized (no crash)', () => {
    const fakeNode = { nodeType: 1, tagName: 'DIV', __reactFiber$abc: { return: null } };
    const v = normalizeBulkValue('title', fakeNode);
    ok(v === null || typeof v === 'string' || typeof v === 'object', 'never throws');
  });

  // ── save payload: only dirty rows, 8j categories:[{id}] shape ─────────────
  test('payload: only patched fields are sent (no unrelated keys)', () => {
    const row = sampleRow();
    const payload = buildProductUpdatePayload(row, { status: 'published' }, deps)!;
    ok(payload !== null, 'payload exists');
    eq(payload.status, 'published', 'status present');
    ok(!('title' in payload), 'title NOT sent when untouched');
    ok(!('categories' in payload), 'categories NOT sent when untouched');
    ok(!('metadata' in payload), 'metadata NOT sent when untouched');
  });

  test('payload: categories use the 8j format categories:[{id}]', () => {
    const row = sampleRow();
    const payload = buildProductUpdatePayload(row, { category_ids: ['cat_a', 'cat_b'] }, deps)!;
    assert.deepStrictEqual(payload.categories, [{ id: 'cat_a' }, { id: 'cat_b' }]);
  });

  test('payload: brand id → metadata brand/brand_name/brand_logo_url', () => {
    const row = sampleRow();
    const payload = buildProductUpdatePayload(row, { brand_id: 'brand_1' }, deps)!;
    eq(payload.metadata?.brand, 'گارنیر', 'brand name in metadata');
    eq(payload.metadata?.brand_name, 'گارنیر', 'brand_name');
    eq(payload.metadata?.brand_logo_url, 'https://x/logo.png', 'logo');
  });

  test('payload: a row with no product-field edits → null (nothing sent)', () => {
    const row = sampleRow();
    eq(buildProductUpdatePayload(row, { supplier_id: 'sup_1' }, deps), null, 'cost-only edit → null product payload');
  });

  // ── precise error shape ────────────────────────────────────────────────────
  test('formatBulkRowError: «ردیف X — فیلد Y: دلیل»', () => {
    const msg = formatBulkRowError(2, 'برند', 'پیام بک‌اند');
    ok(msg.includes('ردیف 3'), 'row number (1-based)');
    ok(msg.includes('برند'), 'field label');
    ok(msg.includes('پیام بک‌اند'), 'verbatim reason');
  });

  // ── diff panel ─────────────────────────────────────────────────────────────
  test('diff: per-field previous → next entries', () => {
    const row = sampleRow();
    const diffs = buildBulkRowDiff(row, { status: 'published', profit_percent: 30 }, deps);
    const status = diffs.find((d) => d.field === 'status')!;
    eq(status.prev, 'draft', 'prev from row');
    eq(status.next, 'published', 'next from patch');
    const profit = diffs.find((d) => d.field === 'profit_percent')!;
    eq(profit.prev, 25, 'prev cost value');
    eq(profit.next, 30, 'next cost value');
  });

  console.log(`\npassed: ${passed}, failed: ${failed}, asserts: ${asserts}`);
  if (failed > 0) {
    console.error('\nUNIT TEST FAILURES');
    process.exit(1);
  }
}

main();
