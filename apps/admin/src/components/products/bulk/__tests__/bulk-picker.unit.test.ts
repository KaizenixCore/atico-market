/**
 * G61-S4c-B1 — unit tests for the pure picker core (bulk-picker-core.ts).
 * Same toolchain as the other bulk tests:
 *
 *   cd apps/admin && npx tsc \
 *     src/components/products/bulk/bulk-picker-core.ts \
 *     src/components/products/bulk/__tests__/bulk-picker.unit.test.ts \
 *     --outDir /tmp/g61-s4cb1 --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g61-s4cb1/__tests__/bulk-picker.unit.test.js
 */
import { strict as assert } from 'node:assert';
import {
  buildCategoryIndex,
  buildCategoryPaths,
  categoryPathLabel,
  computeTreeStates,
  filterOptions,
  nextOptionIndex,
  persianNormalize,
  resolveBrandPaste,
  resolveCategoryPaste,
  resolveLabelById,
  resolveStatusPaste,
  shortId,
  shortPath,
  treeSearch,
} from '../bulk-picker-core';

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

test('persianNormalize maps ی/ي/ى → ي and ک/ك → ك', () => {
  assert.equal(persianNormalize('کیبورد'), 'كيبورد');
  assert.equal(persianNormalize('کامپیوتر'), 'كامپيوتر');
});

test('persianNormalize converts Persian and Arabic digits to Latin', () => {
  assert.equal(persianNormalize('اسکیت ۱۲۳'), 'اسكيت 123');
  assert.equal(persianNormalize('لس ٠٤٥'), 'لس 045');
});

test('filterOptions matches suffix accent variants (أ/ا)', () => {
  const opts = [{ value: '1', label: 'آب معدنی' }, { value: '2', label: 'کامپیوتر' }];
  assert.deepEqual(filterOptions(opts, 'کامپ').map((o) => o.value), ['2']);
  assert.deepEqual(filterOptions(opts, 'معد').map((o) => o.value), ['1']);
});

test('filterOptions matches Persian query against Latin digits', () => {
  const opts = [{ value: '1', label: 'ماوس ۲' }, { value: '2', label: 'کیلومتر' }];
  assert.deepEqual(filterOptions(opts, '2').map((o) => o.value), ['1']);
});

test('resolveLabelById returns the label for a known id', () => {
  const brands = [{ id: 'brand_x', name: 'سامسونگ' }];
  assert.equal(resolveLabelById(brands, 'brand_x'), 'سامسونگ');
});

test('resolveLabelById never leaks the raw id — missing → «نامشخص»', () => {
  const brands = [{ id: 'brand_x', name: 'سامسونگ' }];
  assert.equal(resolveLabelById(brands, 'TEZJ0N33WW7ZTFM28'), 'نامشخص');
  assert.equal(resolveLabelById(brands, null), 'نامشخص');
  assert.equal(resolveLabelById(brands, undefined), 'نامشخص');
});

test('nextOptionIndex wraps forward and backward', () => {
  assert.equal(nextOptionIndex(0, 1, 3), 1);
  assert.equal(nextOptionIndex(2, 1, 3), 0);
  assert.equal(nextOptionIndex(0, -1, 3), 2);
});

test('nextOptionIndex is safe on empty lists', () => {
  assert.equal(nextOptionIndex(0, 1, 0), 0);
});

test('buildCategoryPaths builds breadcrumbs (root › child › leaf)', () => {
  const tree = [
    { id: 'a', name: 'سر', category_children: [{ id: 'b', name: 'پوشاک', category_children: [{ id: 'c', name: 'زنانه' }] }] },
  ];
  const paths = buildCategoryPaths(tree);
  assert.deepEqual(paths['c'], ['سر', 'پوشاک', 'زنانه']);
  assert.equal(categoryPathLabel(paths, 'c'), 'سر › پوشاک › زنانه');
});

test('buildCategoryPaths ignores malformed nodes', () => {
  const tree = [{ id: '', name: '', category_children: [{ id: 'b', name: 'پوشاک' }] }];
  const paths = buildCategoryPaths(tree);
  assert.equal(paths['b'], undefined);
});

test('buildCategoryIndex builds the tree from parent_category_id', () => {
  const idx = buildCategoryIndex([
    { id: 'a', name: 'آرایش' },
    { id: 'b', name: 'صورت', parent_category_id: 'a' },
    { id: 'c', name: 'کرم‌پودر', parent_category_id: 'b' },
  ]);
  assert.equal(idx.roots.length, 1);
  assert.equal(idx.roots[0].children[0].children[0].id, 'c');
  assert.deepEqual(idx.paths['c'], ['آرایش', 'صورت', 'کرم‌پودر']);
  assert.equal(categoryPathLabel(idx.paths, 'c'), 'آرایش › صورت › کرم‌پودر');
});

test('parents missing in the loaded list are reported, not faked', () => {
  const idx = buildCategoryIndex([
    { id: 'a', name: 'آرایش' },
    { id: 'b', name: 'صورت', parent_category_id: 'missing-parent' },
  ]);
  assert.equal(idx.byId.has('missing-parent'), false);
  assert.deepEqual(idx.orphans, ['b']); // reported so the UI can warn (no invented parent)
  assert.deepEqual(idx.paths['b'], ['صورت']); // falls back to root-level display only
});

test('duplicate names with the same parent are flagged ambiguous', () => {
  const idx = buildCategoryIndex([
    { id: 'x1', name: 'روغن', parent_category_id: 'a' },
    { id: 'x2', name: 'روغن', parent_category_id: 'a' },
    { id: 'y1', name: 'لمان', parent_category_id: 'b' },
  ]);
  assert.equal(idx.duplicates.length, 2);
  assert.equal(idx.byId.get('x1')!.ambiguous, true);
  assert.equal(idx.byId.get('y1')!.ambiguous, false);
});

test('shortPath collapses long chains to 2 segments', () => {
  assert.equal(shortPath(['آرایش', 'صورت', 'کرم‌پودر']), 'آرایش › کرم‌پودر');
  assert.equal(shortPath(['آرایش', 'صورت']), 'آرایش › صورت');
});

test('resolveBrandPaste: name → id, miss → , duplicate name → amb', () => {
  const brands = [{ id: 'b1', name: 'سامسونگ' }, { id: 'b2', name: 'اسکین' }];
  assert.deepEqual(resolveBrandPaste('سامسونگ', brands), { ok: 'ok', value: 'b1' });
  assert.equal(resolveBrandPaste('ناموجود', brands).ok, 'miss');
  const dup = [{ id: 'a', name: 'نوا' }, { id: 'b', name: 'نوا' }];
  assert.equal(resolveBrandPaste('نوا', dup).ok, 'amb');
});

test('resolveCategoryPaste: full path & single name & ambiguity', () => {
  const idx = buildCategoryIndex([
    { id: 'a', name: 'آرایش', parent_category_id: null },
    { id: 'b', name: 'صورت', parent_category_id: 'a' },
    { id: 'c', name: 'صورت', parent_category_id: null },
  ]);
  assert.deepEqual(resolveCategoryPaste('آرایش › صورت', idx), { ok: 'ok', value: 'b' });
  assert.deepEqual(resolveCategoryPaste('آرایش', idx), { ok: 'ok', value: 'a' });
  assert.equal(resolveCategoryPaste('صورت', idx).ok, 'amb');
});

test('resolveStatusPaste maps Persian status labels to keys', () => {
  assert.deepEqual(resolveStatusPaste('منتشرشده'), { ok: 'ok', value: 'published' });
  assert.deepEqual(resolveStatusPaste('پیش‌نویس'), { ok: 'ok', value: 'draft' });
  assert.equal(resolveStatusPaste('معلق' as string).ok, 'miss');
});

test('persianNormalize search finds pieces inside names', () => {
  const opts = [{ value: '1', label: 'آبرسان و مرطوب‌کننده صورت' }, { value: '2', label: 'آرایش چشم' }];
  assert.deepEqual(filterOptions(opts, 'مرطوب').map((o) => o.value), ['1']);
  assert.deepEqual(filterOptions(opts, 'چشم').map((o) => o.value), ['2']);
});

test('computeTreeStates: tri-state reflects children only (no auto parent)', () => {
  const idx = buildCategoryIndex([
    { id: 'a', name: 'آرایش' },
    { id: 'b', name: 'صورت', parent_category_id: 'a' },
    { id: 'c', name: 'کرم‌پودر', parent_category_id: 'b' },
    { id: 'd', name: 'لمان', parent_category_id: 'a' },
  ]);
  assert.equal(computeTreeStates(['c'], idx.byId)['c'], 'on');
  assert.equal(computeTreeStates(['c'], idx.byId)['b'], 'on'); // its ONLY child is on
  assert.equal(computeTreeStates(['c'], idx.byId)['a'], 'indeterminate');
  assert.equal(computeTreeStates(['d'], idx.byId)['d'], 'on');
  assert.equal(computeTreeStates([], idx.byId)['a'], 'off');
  assert.equal(computeTreeStates(['b', 'c'], idx.byId)['a'], 'indeterminate'); // b on, d off
  assert.equal(computeTreeStates(['b', 'c', 'd'], idx.byId)['a'], 'on');
});

test('treeSearch: full-path match + auto-open ancestors', () => {
  const idx = buildCategoryIndex([
    { id: 'a', name: 'آرایش' },
    { id: 'b', name: 'صورت', parent_category_id: 'a' },
    { id: 'c', name: 'کرم‌پودر', parent_category_id: 'b' },
  ]);
  const res = treeSearch('کرم', idx);
  assert.deepEqual(res.hits, ['c']);
  assert.deepEqual(res.openIds.sort(), ['a', 'b']);
  assert.equal(treeSearch('', idx).hits.length, 0);
});

console.log(`\npassed: ${passed}, failed: 0`);