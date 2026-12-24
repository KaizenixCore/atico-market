/**
 * G61-S4c-B2e-1 — unit tests for quick-product-core.ts (pure module).
 *
 *   cd apps/admin && npx tsc \
 *     src/lib/products/build-product-payload.ts \
 *     src/components/products/bulk/quick-product-core.ts \
 *     src/components/products/bulk/__tests__/quick-product.unit.test.ts \
 *     --outDir /tmp/g61-s4cb2e1 --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g61-s4cb2e1/components/products/bulk/__tests__/quick-product.unit.test.js
 */
import { strict as assert } from 'node:assert';
import {
  buildQuickCreatePayload,
  buildQuickMetadata,
  emptyQuickDraft,
  formatAmountToman,
  isQuickTabKey,
  isTypingTarget,
  isQuickDraftValid,
  parseAmountToman,
  QUICK_TAB_CODE_TO_INDEX,
  QUICK_TAB_COUNT,
  quickArrowDir,
  quickArrowTab,
  quickTabFromCode,
  nextIndexOnEnter,
  tabBoundaryTarget,
  shouldOpenQuickModal,
  toLatinDigits,
  validateQuickDraft,
  safeJson,
  sanitizeForJson,
  autoPriceWrites,
  quickGalleryAdd,
  QUICK_GALLERY_MAX_IMAGES,
  type QuickDraft,
} from '../quick-product-core';
import { buildSimpleProductPayload } from '../../../../lib/products/build-product-payload';

let passed = 0;
const ok = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log('  \u2713', name);
};

const deps = {
  rialOf: (t: number | string) => Number(t) * 10,
  regionId: 'reg_test',
  slugify: (s: string) => s.trim().replace(/\s+/g, '-'),
};

const validDraft = (): QuickDraft => ({
  ...emptyQuickDraft(),
  title: 'کرم آبرسان صورت',
  category_ids: ['cat_1'],
  price_toman: '50,000',
  inventory_quantity: '7',
  brand_name: 'آرایشی',
});

// ── Persian/Arabic digit handling ──────────────────────────────────────────
ok('toLatinDigits maps ۰-۹ to ASCII', () => {
  assert.equal(toLatinDigits('۱۲۳۴۵۶۷۸۹۰'), '1234567890');
});
ok('toLatinDigits maps Arabic-Indic ٠-٩', () => {
  assert.equal(toLatinDigits('٤٢'), '42');
});
ok('parseAmountToman strips Persian thousand separators', () => {
  assert.equal(parseAmountToman('۱٬۲۳۴٬۵۶۷'), 1234567);
  assert.equal(parseAmountToman(''), 0);
  assert.equal(parseAmountToman('abc'), 0);
});
ok('formatAmountToman adds thousands separators (ASCII)', () => {
  assert.equal(formatAmountToman('1234567'), '1,234,567');
  assert.equal(formatAmountToman('۴۵۰۰'), '4,500');
});

// ── validation ─────────────────────────────────────────────────────────────
ok('validateQuickDraft flags every required field on an empty draft', () => {
  const e = validateQuickDraft(emptyQuickDraft());
  assert.ok(e.title && e.category_ids && e.price_toman);
  assert.equal(isQuickDraftValid(emptyQuickDraft()), false);
});
ok('validateQuickDraft accepts a complete draft', () => {
  assert.deepEqual(validateQuickDraft(validDraft()), {});
  assert.equal(isQuickDraftValid(validDraft()), true);
});
ok('validateQuickDraft rejects a non-numeric inventory', () => {
  const d = { ...validDraft(), inventory_quantity: 'x' };
  assert.ok(validateQuickDraft(d).inventory_quantity);
});

// ── shared payload builder parity ──────────────────────────────────────────
ok('buildQuickCreatePayload uses the SHARED builder for options/variants', () => {
  const p = buildQuickCreatePayload(validDraft(), deps);
  const shared = buildSimpleProductPayload(
    { price_toman: '50000', sku: '', manage_inventory: true, allow_backorder: false, inventory_quantity: '7' },
    deps
  );
  assert.deepEqual(p.options, shared.options);
  assert.deepEqual(p.variants, shared.variants);
  assert.equal(p.variants[0].prices[0].amount, 500000); // toman → rial
  assert.equal(p.variants[0].prices[0].region_id, 'reg_test');
  assert.equal(p.variants[0].inventory_quantity, 7);
  assert.deepEqual(p.categories, [{ id: 'cat_1' }]);
  assert.equal(p.handle, 'کرم-آبرسان-صورت');
  assert.equal(p.metadata.brand_name, 'آرایشی');
});
ok('buildQuickMetadata omits empty keys', () => {
  assert.deepEqual(buildQuickMetadata(emptyQuickDraft()), {});
});

// ── shortcut handling ──────────────────────────────────────────────────────
ok('isTypingTarget is true for input/textarea/select/contenteditable only', () => {
  const el = (tag: string, ce = false) => ({ tagName: tag, isContentEditable: ce }) as unknown as Element;
  assert.equal(isTypingTarget(el('INPUT')), true);
  assert.equal(isTypingTarget(el('TEXTAREA')), true);
  assert.equal(isTypingTarget(el('SELECT')), true);
  assert.equal(isTypingTarget(el('DIV', true)), true);
  assert.equal(isTypingTarget(el('DIV')), false);
  assert.equal(isTypingTarget(null), false);
});
ok('bare N is ignored while typing or when a modal is open', () => {
  const e = { altKey: false, code: 'KeyN', ctrlKey: false, metaKey: false };
  assert.equal(shouldOpenQuickModal(e, { typing: true, modalOpen: false }), false);
  assert.equal(shouldOpenQuickModal(e, { typing: false, modalOpen: true }), false);
  assert.equal(shouldOpenQuickModal(e, { typing: false, modalOpen: false }), true);
});
ok('Alt+N opens even inside an input; Ctrl+N is refused', () => {
  assert.equal(shouldOpenQuickModal({ altKey: true, code: 'KeyN', ctrlKey: false, metaKey: false }, { typing: true, modalOpen: false }), true);
  assert.equal(shouldOpenQuickModal({ altKey: false, code: 'KeyN', ctrlKey: true, metaKey: false }, { typing: false, modalOpen: false }), false);
  assert.equal(shouldOpenQuickModal({ altKey: true, code: 'KeyM', ctrlKey: false, metaKey: false }, { typing: false, modalOpen: false }), false);
});
ok('quickTabFromCode maps Digit1..5 (Alt+number) with a caller tabCount', () => {
  assert.equal(quickTabFromCode('Digit1', 5), 0);
  assert.equal(quickTabFromCode('Digit4', 5), 3);
  assert.equal(quickTabFromCode('Digit5', 5), 4); // a 5th tab exists
});
ok('quickTabFromCode maps Numpad1..5 (ALT+Numpad)', () => {
  assert.equal(quickTabFromCode('Numpad1', 5), 0);
  assert.equal(quickTabFromCode('Numpad5', 5), 4);
  assert.equal(quickTabFromCode('Numpad0', 5), null);
});
ok('quickTabFromCode clamps when the 5th tab is missing (no crash)', () => {
  assert.equal(quickTabFromCode('Digit5', 4), 3); // → LAST existing tab
  assert.equal(quickTabFromCode('Numpad5', 4), 3);
  assert.equal(quickTabFromCode('Digit1', 1), 0);
  assert.equal(quickTabFromCode('Digit5', 0), null); // no tabs at all
  assert.equal(quickTabFromCode('Digit5'), QUICK_TAB_COUNT - 1); // 1-arg safe default
});
ok('quickTabFromCode rejects non-tab codes', () => {
  assert.equal(quickTabFromCode('Digit0'), null);
  assert.equal(quickTabFromCode('KeyN'), null);
  assert.equal(quickTabFromCode('ArrowLeft'), null);
});
ok('QUICK_TAB_CODE_TO_INDEX covers exactly Digit1..5 and Numpad1..5', () => {
  assert.equal(Object.keys(QUICK_TAB_CODE_TO_INDEX).length, 10);
  assert.equal(QUICK_TAB_CODE_TO_INDEX['Digit5'], 4);
  assert.equal(QUICK_TAB_CODE_TO_INDEX['Numpad5'], 4);
});
ok('quickArrowDir maps Alt+Arrows (RTL: Left = next)', () => {
  assert.equal(quickArrowDir('ArrowRight', false), 'next');
  assert.equal(quickArrowDir('ArrowLeft', false), 'prev');
  assert.equal(quickArrowDir('ArrowLeft', true), 'next'); // RTL
  assert.equal(quickArrowDir('ArrowRight', true), 'prev'); // RTL
  assert.equal(quickArrowDir('ArrowUp', true), null);
});
ok('quickArrowTab moves within bounds and stops at edges (no wrap)', () => {
  assert.equal(quickArrowTab('ArrowRight', false, 0, 4), 1);
  assert.equal(quickArrowTab('ArrowRight', false, 3, 4), null); // last tab
  assert.equal(quickArrowTab('ArrowLeft', false, 2, 4), 1);
  assert.equal(quickArrowTab('ArrowLeft', false, 0, 4), null); // first tab
  assert.equal(quickArrowTab('ArrowLeft', true, 0, 4), 1); // RTL: Left = next
  assert.equal(quickArrowTab('ArrowLeft', true, 3, 4), null);
  assert.equal(quickArrowTab('ArrowRight', true, 2, 4), 1); // RTL: Right = prev
});
ok('isQuickTabKey flags handled combos; ignores Ctrl/Meta/plain keys', () => {
  const kb = (code: string, alt = true, ctrl = false, meta = false) => ({ code, altKey: alt, ctrlKey: ctrl, metaKey: meta });
  assert.equal(isQuickTabKey(kb('Digit5')), true);
  assert.equal(isQuickTabKey(kb('Numpad2')), true);
  assert.equal(isQuickTabKey(kb('ArrowLeft')), true);
  assert.equal(isQuickTabKey(kb('ArrowRight')), true);
  assert.equal(isQuickTabKey(kb('Digit5', true, true)), false); // Ctrl+n
  assert.equal(isQuickTabKey(kb('Digit5', true, false, true)), false); // Meta+n
  assert.equal(isQuickTabKey(kb('Digit5', false)), false); // no Alt
  assert.equal(isQuickTabKey(kb('KeyN')), false); // not a tab combo
});

// ── tab-boundary + enter navigation (B3.1) ─────────────────────────────────
ok('tabBoundaryTarget hops forward from the last field of a non-final tab', () => {
  assert.deepEqual(tabBoundaryTarget(4, 0, true, false, false), { nextTab: 1, focus: 'first' });
  assert.deepEqual(tabBoundaryTarget(4, 2, true, false, false), { nextTab: 3, focus: 'first' });
});
ok('tabBoundaryTarget stops at the last tab and mid-tab', () => {
  assert.equal(tabBoundaryTarget(4, 3, true, false, false), null); // final tab: natural Tab → footer
  assert.equal(tabBoundaryTarget(4, 1, false, false, false), null); // not a boundary
});
ok('tabBoundaryTarget hops backward with Shift+Tab from the first field', () => {
  assert.deepEqual(tabBoundaryTarget(4, 2, false, true, true), { nextTab: 1, focus: 'last' });
  assert.equal(tabBoundaryTarget(4, 0, false, true, true), null); // first tab: natural order
});
ok('nextIndexOnEnter walks fields and returns null on the last one', () => {
  assert.equal(nextIndexOnEnter(3, 0), 1);
  assert.equal(nextIndexOnEnter(3, 1), 2);
  assert.equal(nextIndexOnEnter(3, 2), null);
});

// ── safeJson / sanitizeForJson (G61-S4c-B2e-8g) ─────────────────────────────
ok('safeJson strips DOM-node/Event values and keeps primitives', () => {
  const node = {
    nodeType: 1,
    tagName: 'INPUT',
    value: 'SKU-1',
    __reactFiber$abc: { stateNode: {} }, // the report's circular marker
  };
  const evt = { type: 'change', target: node, bubbles: true, preventDefault() {}, stopPropagation() {} };
  const clean = JSON.parse(safeJson({ price: '50,000', live: node, evt, list: [1, 'x'] }));
  assert.equal(clean.price, '50,000');
  assert.equal(clean.live, 'SKU-1'); // DOM node → its primitive .value
  assert.equal(clean.evt, null); // synthetic Event → null
  assert.equal(clean.list[0], 1);
  assert.equal(clean.list[1], 'x');
});

ok('safeJson survives circular references without throwing', () => {
  const inner: Record<string, any> = { name: 'wrap' };
  inner.self = inner; // circular
  const outer: Record<string, any> = { next: inner, back: inner }; // repeated ref
  const out = JSON.parse(safeJson({ inner, outer }));
  assert.equal(out.inner.name, 'wrap');
  assert.equal(out.inner.self, null); // self-cycle broken
  assert.equal(out.outer.next, null); // repeated reference collapsed (never re-walks)
  assert.equal(out.outer.back, null);
});

// ── autoPriceWrites (G61-S4c-B2e-8h) ────────────────────────────────────────
ok('auto mode: price equals the engine listPrice (and special price when sale on)', () => {
  // the 8h bug: preview shows 31,000 but the form price was never set → submit
  // rejected with «لطفاً قیمت محصول را وارد کنید»
  const writes = autoPriceWrites('auto', true, true, { listToman: 31000, specialToman: 25000 });
  assert.equal(writes?.price_toman, '31000');
  assert.equal(writes?.sale_price_toman, '25000');
  assert.deepEqual(autoPriceWrites('auto', false, true, { listToman: 31000 }), { price_toman: '31000' });
  // guard: auto + missing purchase cost → empty price (falls through to the
  // visible «قیمت خرید را وارد کنید» guard), manual mode → untouched (null)
  assert.deepEqual(autoPriceWrites('auto', true, false, { listToman: 31000, specialToman: 25000 }), { price_toman: '' });
  assert.equal(autoPriceWrites('manual', true, true, { listToman: 31000 }), null);
});

// ── quickGalleryAdd (G61-S4c-B2e-8i) ────────────────────────────────────────
ok('gallery add: dedupes URLs, keeps max 10, sanitizes non-primitives', () => {
  // dedupe: an existing URL is never re-added (the «قبلاً افزوده شده» toast path)
  const dup = quickGalleryAdd(['a', 'b'], ['b', 'c']);
  assert.deepEqual(dup.urls, ['a', 'b', 'c']);
  assert.equal(dup.duplicate, true);
  // featured rollover: re-selecting the SAME url (بدون تکرار) leaves the list unchanged
  const again = quickGalleryAdd(['a', 'b'], ['a']);
  assert.deepEqual(again.urls, ['a', 'b']);
  assert.equal(again.duplicate, true);
  // cap: adding more than 10 drops the excess and reports skipped
  const full = quickGalleryAdd(Array.from({ length: 10 }, (_, i) => `img${i}`), ['img10', 'img11']);
  assert.equal(full.urls.length, QUICK_GALLERY_MAX_IMAGES);
  assert.equal(full.urls.length, 10);
  assert.equal(full.skipped, 2);
  // sanitize: DOM-node/Event values can never enter the list (only primitives)
  const junk = quickGalleryAdd([], [{ nodeType: 1, tagName: 'INPUT', value: 'x', __reactFiber$1: {} }, { preventDefault() {}, stopPropagation() {} }, 'ok.jpg']);
  assert.deepEqual(junk.urls, ['x', 'ok.jpg']); // node → .value string, event → dropped
});

// ── 8j data parity: buildQuickCreatePayload ↔ full-form mapping ─────────────
ok('buildQuickCreatePayload metadata matches the full-form keys/shapes (8j)', () => {
  const d: QuickDraft = {
    ...emptyQuickDraft(),
    title: 'گارنیه آبرسان',
    category_ids: ['cat_1'],
    price_toman: '50,000',
    key_features: [{ label: 'فناوری', value: 'DualZone' }, { label: 'سبک', value: '' }],
    pros: ['آرایش سریع'],
    cons: ['قیمت بالا'],
    highlights: [{ icon: 'Sparkles', label: 'ضدچروک' }],
    specifications: [{ group: 'ابعاد', specs: [{ label: 'وزن', value: '20g' }] }],
    faq: [{ question: 'آیا ضدرطوبت است؟', answer: 'بله' }],
  };
  const payload = buildQuickCreatePayload(d, deps);
  const m = payload.metadata;
  assert.deepEqual(payload.categories, [{ id: 'cat_1' }]); // same format as the full form
  assert.deepEqual(m.key_features, d.key_features); // {label,value}[] kept as-is (نام-only rows stay)
  assert.deepEqual(m.highlights, [{ icon: 'Sparkles', label: 'ضدچروک' }]); // {icon,label}[]
  assert.deepEqual(m.pros, ['آرایش سریع']);
  assert.deepEqual(m.cons, ['قیمت بالا']);
  assert.deepEqual(m.specifications, [{ group: 'ابعاد', specs: [{ label: 'وزن', value: '20g' }] }]); // grouped
  assert.deepEqual(m.faq, [{ question: 'آیا ضدرطوبت است؟', answer: 'بله' }]); // {question,answer}[]
  // no data → sections are absent from the payload (nothing leaks, no fallback)
  const emptyM = buildQuickCreatePayload(validDraft(), deps).metadata;
  assert.equal(emptyM?.highlights, undefined);
  assert.equal(emptyM?.key_features, undefined);
  assert.equal(emptyM?.specifications, undefined);
  assert.equal(emptyM?.pros, undefined);
  assert.equal(emptyM?.faq, undefined);
});

console.log(`\n${passed} tests passed`);