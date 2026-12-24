/**
 * G61-S4a — unit tests for lib/bulk-table-core.ts (diff, payload split,
 * chunk 50/51, fingerprint, lock rule, category full-list, toman parse,
 * fa error map). The core module is pure (zero imports) so this runs through
 * the repository's existing tsc+node toolchain (see bulk-ops.unit.test.ts):
 *
 *   cd apps/admin && npx tsc \
 *     src/lib/bulk-table-core.ts src/lib/__tests__/bulk-table.unit.test.ts \
 *     --outDir /tmp/g61-s4a --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g61-s4a/__tests__/bulk-table.unit.test.js
 */
import { strict as assert } from 'node:assert';
import {
  buildCategoryIds,
  buildCostPayload,
  buildProductPayload,
  buildRowPayloads,
  chunkRows,
  COST_ROW_DEFAULTS,
  diffPrices,
  FA_BULK_ERROR,
  faBulkError,
  fingerprintRow,
  lockInfo,
  parseTomanInput,
  previewPricing,
  REVIEW_CHUNK_SIZE,
  type BulkPatch,
  type BulkProductView,
} from '../bulk-table-core';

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

const brandMap = new Map<string, { id: string; name: string; logo_url: string | null } | undefined>([
  ['brand_1', { id: 'brand_1', name: 'گارنیر', logo_url: 'https://x/logo.png' }],
]);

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
  console.log('G61-S4a bulk-table unit tests');

  // ── toman parse ────────────────────────────────────────────────────────────
  test('toman parse: Persian digits + separators', () => {
    eq(parseTomanInput('۱۲٬۵۰۰'), 12500, 'persian + ٬');
    eq(parseTomanInput('12,500'), 12500, 'latin + comma');
    eq(parseTomanInput('۱٬۲۳۴٬۵۶۷'), 1234567, 'persian big');
    eq(parseTomanInput(' 1000 '), 1000, 'spaces trimmed');
    eq(parseTomanInput('ab12'), null, 'garbage');
    eq(parseTomanInput(''), null, 'empty');
    eq(parseTomanInput('-5'), null, 'negative invalid');
    eq(parseTomanInput('١٢٣'), 123, 'arabic digits');
  });

  // ── chunk 50/51 ────────────────────────────────────────────────────────────
  test('chunkRows: 50 -> one chunk, 51 -> two chunks', () => {
    eq(chunkRows(Array.from({ length: 50 }, (_, i) => i)).length, 1, '50 -> 1');
    eq(chunkRows(Array.from({ length: 51 }, (_, i) => i)).length, 2, '51 -> 2');
    const chunks = chunkRows(Array.from({ length: 51 }, (_, i) => i));
    eq(chunks[0].length, 50, 'first chunk 50');
    eq(chunks[1].length, 1, 'second chunk 1');
    eq(chunkRows([]).length, 0, 'empty');
    eq(REVIEW_CHUNK_SIZE, 50, 'constant is 50');
  });

  // ── product payload (brand + category full-list) ───────────────────────────
  test('product payload: brand select sets the 3 metadata keys (no free text)', () => {
    const row = sampleRow();
    const payload = buildProductPayload(row, { brand_id: 'brand_1' }, brandMap)!;
    eq(payload.brand, 'گارنیر', 'brand');
    eq(payload.brand_name, 'گارنیر', 'brand_name');
    eq(payload.brand_logo_url, 'https://x/logo.png', 'brand_logo_url');
    eq(payload.client_key, 'prod_1', 'client_key');
    eq(payload.expected_updated_at, '2026-10-02T07:00:00.000Z', 'expected_updated_at');
    ok(!('category_ids' in payload), 'no category edit -> key absent');
  });

  test('product payload: unknown brand id -> no brand keys (safe)', () => {
    const payload = buildProductPayload(sampleRow(), { brand_id: 'nope' }, brandMap);
    eq(payload, null, 'no content changes -> null payload');
  });

  test('category full-list: patch carries the FULL list, existing ids kept', () => {
    const row = sampleRow();
    const merged = [...row.categories.map((c) => c.id), 'cat_b'];
    const payload = buildProductPayload(row, { category_ids: merged }, brandMap)!;
    assert.deepStrictEqual(payload.category_ids, ['cat_a', 'cat_b']);
  });

  test('buildCategoryIds: non-array / empty values are filtered', () => {
    eq(buildCategoryIds(sampleRow().categories, { category_ids: [] }), undefined, 'empty list');
    eq(buildCategoryIds(sampleRow().categories, {}), undefined, 'no key');
    assert.deepStrictEqual(
      buildCategoryIds(sampleRow().categories, { category_ids: ['cat_a', '', 'cat_b'] }),
      ['cat_a', 'cat_b']
    );
  });

  // ── cost payload ───────────────────────────────────────────────────────────
  test('cost payload: existing row -> sparse + expected_updated_at = cost row', () => {
    const row = sampleRow();
    const payload = buildCostPayload(row, { profit_percent: 30 })!;
    eq(payload.product_id, 'prod_1', 'product_id');
    eq(payload.variant_id, null, 'variant_id null');
    eq(payload.profit_percent, 30, 'edited field');
    eq(payload.expected_updated_at, '2026-10-02T07:00:00.000Z', 'cost row updated_at');
    ok(!('supplier_cost_toman' in payload), 'unrelated field not sent');
    ok(!('sale_enabled' in payload), 'unchanged field not sent');
  });

  test('cost payload: no cost row -> DEFAULTS + edits, no expected_updated_at', () => {
    const row = sampleRow({ product_level_cost: null, variants: [] });
    const payload = buildCostPayload(row, { profit_percent: 20 })!;
    eq(payload.pricing_mode, COST_ROW_DEFAULTS.pricing_mode, 'pricing_mode default auto');
    eq(payload.profit_mode, 'percent', 'profit_mode default percent');
    eq(payload.rounding, 1000, 'rounding default 1000');
    eq(payload.shipping_cost_toman, 0, 'shipping default 0');
    eq(payload.profit_percent, 20, 'edited value wins');
    eq(payload.expected_updated_at, null, 'no stale check for INSERT');
    ok('supplier_cost_toman' in payload, 'full row sent for new cost row');
  });

  test('cost payload: no cost edit -> null', () => {
    const row = sampleRow();
    eq(buildCostPayload(row, { title: 'x' }), null, 'only product edit');
  });

  // ── fingerprint ────────────────────────────────────────────────────────────
  test('fingerprint: stable + changes when payload changes', () => {
    const a = fingerprintRow(
      { client_key: 'p', product_id: 'p', status: 'draft' },
      { product_id: 'p', profit_percent: 10 }
    );
    const b = fingerprintRow(
      { client_key: 'p', product_id: 'p', status: 'draft' },
      { product_id: 'p', profit_percent: 10 }
    );
    const c = fingerprintRow(
      { client_key: 'p', product_id: 'p', status: 'draft' },
      { product_id: 'p', profit_percent: 11 }
    );
    eq(a, b, 'same input -> same fingerprint');
    ok(a !== c, 'different input -> different fingerprint');
  });

  // ── lock rule ──────────────────────────────────────────────────────────────
  test('lock rule: multi-variant + proposed/rejected lock the row', () => {
    ok(lockInfo(sampleRow()).locked === false, 'normal row editable');
    const multi = lockInfo(sampleRow({ variant_count: 2 }));
    ok(multi.locked, 'multi-variant locked');
    ok(lockInfo(sampleRow({ status: 'proposed' })).locked, 'proposed locked');
    ok(lockInfo(sampleRow({ status: 'rejected' })).locked, 'rejected locked');
    ok(lockInfo(sampleRow({ status: 'published' })).locked === false, 'published editable');
    ok(lockInfo(sampleRow({ status: 'archived' })).locked === false, 'archived editable');
  });

  // ── diff + preview ─────────────────────────────────────────────────────────
  test('diff: old (server) -> new (preview) computed list/special/percent', () => {
    const row = sampleRow();
    const d = diffPrices(row, { profit_percent: 50 })!;
    eq(d.oldList, 125000, 'old list from server');
    eq(d.newList, 150000, 'new list: 100000 base + 50% = 150000');
    eq(d.oldPercent, 12, 'old discount percent');
    ok(d.newList !== null && d.newList > 0, 'new list exists');
  });

  test('preview mirror agrees with the engine on the sample row', () => {
    const p = previewPricing({ supplier_cost_toman: 100000, profit_percent: 25, rounding: 1000 });
    eq(p.listToman, 125000, 'list = ceil(100000*1.25)');
    eq(p.errors.length, 0, 'no errors');
    const p2 = previewPricing({ supplier_cost_toman: null });
    eq(p2.errors[0], 'supplier_cost_required', 'missing supplier cost flagged');
  });

  // ── fa error map ───────────────────────────────────────────────────────────
  test('fa error map: every bulk code has a Persian translation', () => {
    const codes = [
      'PRODUCT_NOT_FOUND', 'VARIANT_NOT_FOUND', 'VARIANT_PRODUCT_MISMATCH',
      'TARGET_DUPLICATE', 'STALE_ROW', 'INVALID_EXPECTED_UPDATED_AT', 'ENGINE_ERRORS',
      'PRICE_INPUTS_MISSING', 'PRICE_APPLY_FAILED', 'VARIANT_COUNT_UNSUPPORTED',
      'max_rows', 'supplier_cost_required', 'rounding_invalid',
    ];
    for (const c of codes) {
      ok(c in FA_BULK_ERROR, `code ${c} present`);
      ok(faBulkError(c).length > 0, `code ${c} translated`);
    }
    eq(faBulkError('STALE_ROW'), 'این ردیف توسط شخص دیگری ویرایش شده است؛ فهرست را تازه کنید.', 'stale fa');
    eq(faBulkError(undefined), 'خطای نامشخص.', 'unknown');
    eq(faBulkError('SOMETHING_UNKNOWN'), 'خطای ناشناختهٔ سرور.', 'unknown code');
  });

  // ── buildRowPayloads integration ───────────────────────────────────────────
  test('buildRowPayloads: product + cost payloads + fingerprint', () => {
    const row = sampleRow();
    const patch: BulkPatch = { profit_percent: 30, status: 'published' };
    const out = buildRowPayloads(row, patch, brandMap);
    ok(out.product !== null, 'product payload present');
    ok(out.cost !== null, 'cost payload present');
    eq(out.product!.status, 'published', 'status in product payload');
    eq(out.cost!.profit_percent, 30, 'cost edit in cost payload');
    ok(out.fingerprint.length > 0, 'fingerprint non-empty');
    const again = buildRowPayloads(row, patch, brandMap);
    eq(out.fingerprint, again.fingerprint, 'deterministic fingerprint');
  });

  console.log(`\npassed: ${passed}, failed: ${failed}, asserts: ${asserts}`);
  if (failed > 0) {
    console.error('\nUNIT TEST FAILURES');
    process.exit(1);
  }
}

main();
