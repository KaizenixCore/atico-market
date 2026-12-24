/**
 * G61-S4a — Bulk Product Table: PURE core (types, labels, payload builders,
 * fingerprint, diff). This module has ZERO imports so the node:assert unit
 * tests can compile it standalone with plain tsc (no @/ alias resolution).
 *
 * Backend contract mirrored EXACTLY from
 * apps/backend/src/api/admin/bulk-products/{helpers,product-helpers}.ts —
 * field names are never invented here.
 *
 * The diff's NEW side uses a LOCAL mirror of the pricing engine (previewPricing)
 * marked «پیش‌نمایش محلی» in the UI; the dry-run response is ALWAYS the
 * authoritative result and is shown instead when available.
 */

export type BulkStatus = 'draft' | 'proposed' | 'published' | 'rejected' | 'archived';

export interface BulkCategoryRef { id: string; name: string | null; handle: string | null }

export interface BulkCostRowView {
  id: string; product_id: string; variant_id: string | null;
  pricing_mode: 'auto' | 'manual' | string;
  supplier_name: string | null; supplier_id: string | null;
  supplier_cost_toman: number | null; shipping_cost_toman: number | null;
  profit_mode: 'percent' | 'fixed' | string;
  profit_percent: number | null; profit_fixed_toman: number | null;
  special_profit_mode: 'percent' | 'fixed' | string | null;
  special_profit_percent: number | null; special_profit_fixed_toman: number | null;
  rounding: number; sale_enabled: boolean; updated_at: string | null;
}

export interface BulkComputedView {
  baseToman: number | null; listToman: number | null; specialToman: number | null;
  specialPercent: number | null; markupPct: number | null; marginPct: number | null;
  errors: string[]; warnings: string[];
}

export interface BulkVariantPricingView {
  variant_id: string; sku: string | null;
  manage_inventory: boolean | null; allow_backorder: boolean | null;
  cost: BulkCostRowView | null; cost_source: 'variant' | 'product' | null;
  computed: BulkComputedView | null;
  live: {
    base_amount_rial: number | null; sale_amount_rial: number | null;
    discount_percent: number; price_list_type: string;
    sale_starts_at: string | null; sale_ends_at: string | null;
  };
  stored: { starts_at: string | null; ends_at: string | null };
  drift: { list: boolean; special: boolean; percent: boolean; dates?: boolean; any: boolean };
  state?: 'applied' | 'scheduled' | 'pending' | string;
}

export interface BulkProductView {
  id: string; handle: string | null; title: string | null;
  status: string | null; thumbnail: string | null; description: string | null;
  variant_count: number;
  content: Record<string, unknown>;
  seo: { meta_title: string | null; meta_description: string | null };
  categories: BulkCategoryRef[];
  supplier: { id: string | null; name: string | null } | null;
  product_level_cost: BulkCostRowView | null;
  updated_at: string | null;
  variants: BulkVariantPricingView[];
  completeness: { percent: number; missing: string[] };
}

export interface BulkViewResponse {
  products: BulkProductView[]; limit: number; offset: number; count: number;
}

export interface BulkCostPayloadRow {
  product_id: string; variant_id?: string | null; expected_updated_at?: string | null;
  pricing_mode?: 'auto' | 'manual'; supplier_id?: string | null;
  supplier_cost_toman?: number | null; shipping_cost_toman?: number | null;
  profit_mode?: 'percent' | 'fixed'; profit_percent?: number | null;
  profit_fixed_toman?: number | null; special_profit_mode?: 'percent' | 'fixed' | null;
  special_profit_percent?: number | null; special_profit_fixed_toman?: number | null;
  rounding?: number; sale_enabled?: boolean;
}

export interface BulkProductPayloadRow {
  client_key: string; product_id: string; expected_updated_at?: string | null;
  title?: string; status?: string; category_ids?: string[];
  short_description?: string; meta_title?: string; meta_description?: string;
  brand?: string; brand_name?: string; brand_logo_url?: string;
  [k: string]: unknown;
}

export interface DryRunRowOk {
  index: number; product_id?: string; client_key?: string; [k: string]: unknown;
}
export interface DryRunRowError {
  index: number; product_id?: string; client_key?: string;
  code: string; message: string; errors?: string[]; warnings?: string[];
}
export interface DryRunProductResponse {
  dry_run: true; requested: number; ok: DryRunRowOk[]; row_errors: DryRunRowError[];
}
export interface DryRunCostResponse {
  dry_run: true; requested: number; ok: DryRunRowOk[]; row_errors: DryRunRowError[];
}

export const MAX_VIEW_ROWS = 500;
export const REVIEW_CHUNK_SIZE = 50;

export type BulkFieldKey =
  | 'title' | 'status' | 'brand_id' | 'supplier_id' | 'category_ids'
  | 'short_description' | 'meta_title' | 'meta_description' | 'pricing_mode'
  | 'supplier_cost_toman' | 'shipping_cost_toman' | 'profit_percent'
  | 'profit_fixed_toman' | 'special_profit_percent' | 'special_profit_fixed_toman'
  | 'rounding' | 'sale_enabled';

export type BulkPatch = Partial<Record<BulkFieldKey, unknown>>;
export type ColumnGroup = 'identity' | 'pricing' | 'sale';

export interface BulkColumnDef {
  key: BulkFieldKey | 'price_list' | 'price_special' | 'price_discount' | 'sale_starts_at' | 'sale_ends_at';
  label: string; group: ColumnGroup;
  kind:
    | 'text' | 'toman' | 'status' | 'brand' | 'supplier' | 'chips' | 'popover'
    | 'toggle' | 'pricing-mode' | 'price' | 'jalali' | 'note';
}

export const BULK_COLUMNS: BulkColumnDef[] = [
  { key: 'title', label: 'عنوان', group: 'identity', kind: 'text' },
  { key: 'status', label: 'وضعیت', group: 'identity', kind: 'status' },
  { key: 'brand_id', label: 'برند', group: 'identity', kind: 'brand' },
  { key: 'supplier_id', label: 'تامین‌کننده', group: 'identity', kind: 'supplier' },
  { key: 'category_ids', label: 'دسته‌بندی', group: 'identity', kind: 'chips' },
  { key: 'short_description', label: 'توضیح کوتاه', group: 'identity', kind: 'popover' },
  { key: 'meta_title', label: 'متا تایتل', group: 'identity', kind: 'popover' },
  { key: 'meta_description', label: 'متا دیسکریپشن', group: 'identity', kind: 'popover' },
  { key: 'pricing_mode', label: 'نحوه قیمت', group: 'pricing', kind: 'pricing-mode' },
  { key: 'supplier_cost_toman', label: 'قیمت خرید', group: 'pricing', kind: 'toman' },
  { key: 'shipping_cost_toman', label: 'هزینه حمل', group: 'pricing', kind: 'toman' },
  { key: 'profit_percent', label: 'سود (٪)', group: 'pricing', kind: 'toman' },
  { key: 'profit_fixed_toman', label: 'سود ثابت', group: 'pricing', kind: 'toman' },
  { key: 'special_profit_percent', label: 'سود ویژه (٪)', group: 'pricing', kind: 'toman' },
  { key: 'special_profit_fixed_toman', label: 'سود ویژه ثابت', group: 'pricing', kind: 'toman' },
  { key: 'rounding', label: 'رند کردن', group: 'pricing', kind: 'text' },
  { key: 'sale_enabled', label: 'فروش ویژه', group: 'sale', kind: 'toggle' },
  { key: 'price_list', label: 'قیمت لیست', group: 'sale', kind: 'price' },
  { key: 'price_special', label: 'قیمت ویژه', group: 'sale', kind: 'price' },
  { key: 'price_discount', label: 'تخفیف', group: 'sale', kind: 'price' },
  { key: 'sale_starts_at', label: 'شروع تخفیف', group: 'sale', kind: 'jalali' },
  { key: 'sale_ends_at', label: 'پایان تخفیف', group: 'sale', kind: 'jalali' },
];

// ─── fa labels ───────────────────────────────────────────────────────────────
export const FA_STATUS: Record<string, string> = {
  draft: 'پیش‌نویس', proposed: 'پیشنهادی', published: 'منتشرشده',
  rejected: 'ردشده', archived: 'بایگانی‌شده',
};

export const EDITABLE_STATUSES: BulkStatus[] = ['draft', 'published', 'archived'];

export const FA_PRICING_MODE: Record<string, string> = { auto: 'خودکار', manual: 'دستی' };

/** cost-row defaults used by the single-product pricing tab when a product has
 *  NO cost row (ProductCostPricingTab.tsx DEFAULT_ROW) — mirrored verbatim. */
export const COST_ROW_DEFAULTS: Omit<BulkCostPayloadRow, 'product_id'> = {
  pricing_mode: 'auto', supplier_cost_toman: null, shipping_cost_toman: 0,
  profit_mode: 'percent', profit_percent: null, profit_fixed_toman: null,
  special_profit_mode: 'percent', special_profit_percent: null,
  special_profit_fixed_toman: null, rounding: 1000, sale_enabled: false,
};

/** Persian explanations for the backend machine error codes (BULK_ERRORS in
 *  helpers.ts + PRICING_ERRORS in lib/pricing-engine.ts). The verbatim code is
 *  always shown NEXT to the translation. */
export const FA_BULK_ERROR: Record<string, string> = {
  PRODUCT_NOT_FOUND: 'محصول پیدا نشد.',
  VARIANT_NOT_FOUND: 'واریانت هدف پیدا نشد.',
  VARIANT_PRODUCT_MISMATCH: 'واریانت متعلق به این محصول نیست.',
  TARGET_DUPLICATE: 'این محصول در این دسته دوباره آمده است.',
  STALE_ROW: 'این ردیف توسط شخص دیگری ویرایش شده است؛ فهرست را تازه کنید.',
  INVALID_EXPECTED_UPDATED_AT: 'برچسب زمان ویرایش نامعتبر است.',
  ENGINE_ERRORS: 'خطای محاسبهٔ قیمت؛ ورودی‌ها را بررسی کنید.',
  PRICE_INPUTS_MISSING: 'ورودی محاسبهٔ قیمت ناقص است.',
  PRICE_APPLY_FAILED: 'اعمال قیمت روی سرور ناموفق بود.',
  VARIANT_COUNT_UNSUPPORTED: 'محصول چند-متغیره است؛ پشتیبانی نمی‌شود.',
  HANDLE_TAKEN: 'این آدرس (handle) قبلاً استفاده شده است.',
  SKU_TAKEN: 'این کد (sku) قبلاً استفاده شده است.',
  DUPLICATE_HANDLE_IN_BATCH: 'آدرس تکراری در همان دسته.',
  DUPLICATE_SKU_IN_BATCH: 'کد تکراری در همان دسته.',
  CATEGORY_NOT_FOUND: 'یکی از دسته‌بندی‌ها پیدا نشد.',
  DEFAULTS_UNRESOLVED: 'پیش‌فرض‌های محیطی قابل تشخیص نیستند.',
  NO_VARIANT: 'محصول واریانت ندارد.',
  max_rows: 'بیش از ۵۰۰ ردیف در یک درخواست جایز نیست.',
  supplier_cost_required: 'قیمت خرید از تامین‌کننده وارد نشده است.',
  supplier_cost_negative: 'قیمت خرید نمی‌تواند منفی باشد.',
  shipping_cost_invalid: 'هزینه حمل نامعتبر است (منفی)؛ صفر در نظر گرفته شد.',
  profit_percent_invalid: 'درصد سود نامعتبر است.',
  profit_fixed_toman_invalid: 'مبلغ ثابت سود نامعتبر است.',
  base_zero_percent_mode: 'با قیمت تمام‌شدهٔ صفر نمی‌توان سود درصدی محاسبه کرد.',
  special_profit_percent_invalid: 'درصد سود فروش ویژه نامعتبر است.',
  special_profit_fixed_toman_invalid: 'مبلغ ثابت سود فروش ویژه نامعتبر است.',
  rounding_invalid: 'گام رند کردن نامعتبر است.',
  list_price_non_positive: 'قیمت لیست محاسبه‌شده صفر یا منفی است.',
  special_not_below_list: 'قیمت ویژه باید کمتر از قیمت لیست باشد.',
  selling_at_loss: 'هشدار: قیمت ویژه کمتر از قیمت تمام‌شده است.',
  low_margin: 'هشدار: حاشیهٔ سود کمتر از ۱۰٪ است.',
};

export function faBulkError(code: string | undefined): string {
  if (!code) return 'خطای نامشخص.';
  return FA_BULK_ERROR[code] ?? 'خطای ناشناختهٔ سرور.';
}

export function isEditableStatus(status: string | null): boolean {
  return status === 'draft' || status === 'published' || status === 'archived';
}

/** Lock rule: multi-variant products and proposed/rejected statuses are not
 *  editable here (S4a). */
export function lockInfo(row: BulkProductView): { locked: boolean; reason: string | null } {
  if (row.variant_count !== 1) {
    return { locked: true, reason: 'چند-متغیره؛ ویرایش از صفحهٔ محصول' };
  }
  if (row.status === 'proposed' || row.status === 'rejected') {
    return { locked: true, reason: `وضعیت «${FA_STATUS[row.status] ?? row.status}»؛ فقط خواندنی` };
  }
  return { locked: false, reason: null };
}

/** true when the product has a scheduled sale window. */
export function hasSaleWindow(row: BulkProductView): boolean {
  const v = row.variants[0];
  if (!v) return false;
  return Boolean(v.stored?.starts_at || v.stored?.ends_at || v.live?.sale_starts_at || v.live?.sale_ends_at);
}

/** STEP 0b: bulk apply (window:null) KEEPS the existing window — see report. */
export function saleWindowKept(): boolean {
  return true;
}

/** The effective cost row that drives pricing (variant wins, else product). */
export function effectiveCost(row: BulkProductView): BulkCostRowView | null {
  const v = row.variants[0];
  if (v?.cost) return v.cost;
  return row.product_level_cost ?? null;
}

// ─── pure helpers (unit-tested in bulk-table.unit.test.ts) ───────────────────

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Persian/Arabic/English digits + common separators -> number, or null. */
export function parseTomanInput(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s) return null;
  s = s.replace(/[۰-۹]/g, (ch) => String(FA_DIGITS.indexOf(ch)));
  s = s.replace(/[٠-٩]/g, (ch) => String(AR_DIGITS.indexOf(ch)));
  s = s.replace(/[٬،,. \u200c\u200f]/g, '');
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Chunk rows into fixed-size batches (dry-run chunks of 50). */
export function chunkRows<T>(rows: T[], size: number = REVIEW_CHUNK_SIZE): T[][] {
  if (!Array.isArray(rows) || !Number.isFinite(size) || size <= 0) return [];
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

/** Category full-list rule: categories are NEVER dropped silently — when the
 *  patch touches categories, the FULL list must be sent. */
export function buildCategoryIds(original: BulkCategoryRef[], patch: BulkPatch): string[] | undefined {
  if (!('category_ids' in patch)) return undefined;
  const next = patch.category_ids;
  if (!Array.isArray(next)) return undefined;
  const ids = next.filter((x): x is string => typeof x === 'string' && x.length > 0);
  // An EXPLICIT empty list is treated as no-op: categories are never dropped
  // silently (change #2) — a chip-toggle bug can never empty the list.
  return ids.length > 0 ? ids : undefined;
}

/** Product payload for ONE row (sparse: only dirty identity/content fields).
 *  `expected_updated_at` comes from the row the client last saw. */
export function buildProductPayload(
  row: BulkProductView,
  patch: BulkPatch,
  brandByName: Map<string, { id: string; name: string; logo_url: string | null } | undefined>
): BulkProductPayloadRow | null {
  const payload: BulkProductPayloadRow = {
    client_key: row.id, product_id: row.id, expected_updated_at: row.updated_at ?? null,
  };
  if ('title' in patch && typeof patch.title === 'string' && patch.title.trim()) {
    payload.title = patch.title.trim();
  }
  if ('status' in patch && typeof patch.status === 'string') payload.status = patch.status;
  const catIds = buildCategoryIds(row.categories, patch);
  if (catIds !== undefined) payload.category_ids = catIds;
  if ('short_description' in patch && typeof patch.short_description === 'string') {
    payload.short_description = patch.short_description;
  }
  if ('meta_title' in patch && typeof patch.meta_title === 'string') payload.meta_title = patch.meta_title;
  if ('meta_description' in patch && typeof patch.meta_description === 'string') {
    payload.meta_description = patch.meta_description;
  }
  if ('brand_id' in patch && typeof patch.brand_id === 'string') {
    const brand = brandByName.get(patch.brand_id);
    if (brand) {
      payload.brand = brand.name;
      payload.brand_name = brand.name;
      payload.brand_logo_url = brand.logo_url ?? '';
    }
  }
  const hasContent =
    hasOwn(payload, 'title') || hasOwn(payload, 'status') || hasOwn(payload, 'category_ids') ||
    hasOwn(payload, 'short_description') || hasOwn(payload, 'meta_title') ||
    hasOwn(payload, 'meta_description') || hasOwn(payload, 'brand');
  if (!hasContent) return null;
  // G61-S4c-B2e-9a — the backend BulkProductRowSchema REQUIRES `title` on every
  // row, so a sparse payload (status/category/brand/meta-only edit) 400'd the
  // whole chunk with the generic «دادهٔ محصول گروهی نامعتبر است». Normalize:
  // always carry the current title so valid edits never false-error.
  if (!hasOwn(payload, 'title')) payload.title = row.title ?? '';
  return payload;
}

function hasOwn(o: object, k: string): boolean {
  return Object.prototype.hasOwnProperty.call(o, k);
}

// ─── local pricing preview mirror (byte-compatible subset of computePreview) ──

export type PreviewMode = 'percent' | 'fixed';
export type PreviewPricingMode = 'auto' | 'manual';

export interface PreviewInput {
  supplier_cost_toman?: number | string | null;
  shipping_cost_toman?: number | string | null;
  profit_mode?: PreviewMode | string | null;
  profit_percent?: number | string | null;
  profit_fixed_toman?: number | string | null;
  special_profit_mode?: PreviewMode | string | null;
  special_profit_percent?: number | string | null;
  special_profit_fixed_toman?: number | string | null;
  rounding?: number | string | null;
  sale_enabled?: boolean | null;
}

export interface PreviewResult {
  listToman: number | null;
  specialToman: number | null;
  specialPercent: number | null;
  errors: string[];
  warnings: string[];
}

/** mirror: ROUNDING_STEPS / DEFAULT_ROUNDING / LOW_MARGIN_THRESHOLD_PCT */
export const ROUNDING_STEPS = [0, 100, 500, 1000, 5000, 10000] as const;
export const DEFAULT_ROUNDING = 1000;
export const LOW_MARGIN_THRESHOLD_PCT = 10;

const E = {
  supplierCostRequired: 'supplier_cost_required',
  supplierCostNegative: 'supplier_cost_negative',
  shippingCostInvalid: 'shipping_cost_invalid',
  profitPercentInvalid: 'profit_percent_invalid',
  profitFixedInvalid: 'profit_fixed_toman_invalid',
  baseZeroPercentMode: 'base_zero_percent_mode',
  specialProfitPercentInvalid: 'special_profit_percent_invalid',
  specialProfitFixedInvalid: 'special_profit_fixed_toman_invalid',
  roundingInvalid: 'rounding_invalid',
  listNonPositive: 'list_price_non_positive',
  specialNotBelowList: 'special_not_below_list',
} as const;
const W = { sellingAtLoss: 'selling_at_loss', lowMargin: 'low_margin' } as const;

function toNum(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'string' ? Number(raw) : (raw as number);
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

/** mirror: engine ceilToStep */
export function ceilToStep(value: number, step: number): number {
  if (!Number.isFinite(value)) return value;
  const s = toNum(step);
  if (s === null || s <= 0) return Math.round(value);
  const floored = Math.floor(s);
  if (floored <= 0) return Math.round(value);
  return Math.ceil(value / floored) * floored;
}

/** mirror: engine floorDiscountPercent */
export function floorDiscountPercent(list: number, special: number): number | null {
  if (!Number.isFinite(list) || list <= 0) return null;
  if (!Number.isFinite(special) || special <= 0) return null;
  if (special >= list) return null;
  return Math.floor(((list - special) * 100) / list);
}

/** LOCAL preview mirror of the backend pricing engine (dry-run is authoritative). */
export function previewPricing(row: PreviewInput): PreviewResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const roundRaw = toNum(row.rounding);
  let rounding = DEFAULT_ROUNDING;
  if (roundRaw !== null) {
    if (!(ROUNDING_STEPS as readonly number[]).includes(roundRaw)) errors.push(E.roundingInvalid);
    else rounding = roundRaw;
  }
  const supplier = toNum(row.supplier_cost_toman);
  let shipping = toNum(row.shipping_cost_toman);
  if (shipping !== null && shipping < 0) {
    errors.push(E.shippingCostInvalid);
    shipping = 0;
  }
  if (shipping === null) shipping = 0;
  let base: number | null = null;
  if (supplier === null) errors.push(E.supplierCostRequired);
  else if (supplier < 0) errors.push(E.supplierCostNegative);
  else base = supplier + shipping;

  const resolveProfit = (
    mode: PreviewMode,
    pctRaw: unknown,
    fixedRaw: unknown,
    errPercent: string,
    errFixed: string
  ): number | null => {
    if (mode === 'fixed') {
      const fixed = toNum(fixedRaw);
      if (fixed === null || fixed < 0) {
        errors.push(errFixed);
        return null;
      }
      return fixed;
    }
    const pct = toNum(pctRaw);
    if (pct === null || pct < 0) {
      errors.push(errPercent);
      return null;
    }
    if (base === null || base <= 0) {
      errors.push(E.baseZeroPercentMode);
      return null;
    }
    return (base * pct) / 100;
  };

  const profitMode: PreviewMode = row.profit_mode === 'fixed' ? 'fixed' : 'percent';
  const profit = resolveProfit(
    profitMode, row.profit_percent, row.profit_fixed_toman,
    E.profitPercentInvalid, E.profitFixedInvalid
  );

  let list: number | null = null;
  if (base !== null && profit !== null) {
    list = ceilToStep(base + profit, rounding);
    if (list <= 0) {
      errors.push(E.listNonPositive);
      list = null;
    }
  }

  let special: number | null = null;
  if (row.sale_enabled === true && base !== null) {
    const specialMode: PreviewMode = row.special_profit_mode === 'fixed' ? 'fixed' : 'percent';
    const specialProfit = resolveProfit(
      specialMode, row.special_profit_percent, row.special_profit_fixed_toman,
      E.specialProfitPercentInvalid, E.specialProfitFixedInvalid
    );
    if (specialProfit !== null) {
      special = ceilToStep(base + specialProfit, rounding);
      if (special <= 0) special = null;
    }
  }

  if (special !== null && list !== null && special >= list) errors.push(E.specialNotBelowList);
  const specialPercent =
    special !== null && list !== null ? floorDiscountPercent(list, special) : null;
  if (special !== null && base !== null && special < base) warnings.push(W.sellingAtLoss);
  if (list !== null && list > 0 && base !== null) {
    const margin = ((list - base) / list) * 100;
    if (margin < LOW_MARGIN_THRESHOLD_PCT) warnings.push(W.lowMargin);
  }

  return { listToman: list, specialToman: special, specialPercent, errors, warnings };
}

/** Cost input the client-side preview should use (existing row + patch; new
 *  rows start from the single-form defaults). */
export function costPreviewInput(row: BulkProductView, patch: BulkPatch): PreviewInput {
  const cost = effectiveCost(row);
  const base: PreviewInput = cost
    ? {
        supplier_cost_toman: cost.supplier_cost_toman ?? null,
        shipping_cost_toman: cost.shipping_cost_toman ?? null,
        profit_mode: cost.profit_mode ?? 'percent',
        profit_percent: cost.profit_percent ?? null,
        profit_fixed_toman: cost.profit_fixed_toman ?? null,
        special_profit_mode: cost.special_profit_mode ?? 'percent',
        special_profit_percent: cost.special_profit_percent ?? null,
        special_profit_fixed_toman: cost.special_profit_fixed_toman ?? null,
        rounding: cost.rounding ?? 1000,
        sale_enabled: cost.sale_enabled === true,
      }
    : { ...COST_ROW_DEFAULTS };
  return { ...base, ...(patch as Partial<PreviewInput>) };
}

const COST_KEYS: BulkFieldKey[] = [
  'pricing_mode', 'supplier_id', 'supplier_cost_toman', 'shipping_cost_toman',
  'profit_percent', 'profit_fixed_toman', 'special_profit_percent',
  'special_profit_fixed_toman', 'rounding', 'sale_enabled',
];

/** G61-S4c-B2e-9a — the cost schema types these as numbers; a string (e.g.
 *  `rounding` typed as text) 400s the whole chunk. Normalize strings → numbers
 *  at the payload boundary (never remove the backend's validation). */
const NUMERIC_COST_KEYS: ReadonlySet<string> = new Set([
  'supplier_cost_toman', 'shipping_cost_toman', 'profit_percent',
  'profit_fixed_toman', 'special_profit_percent', 'special_profit_fixed_toman', 'rounding',
]);

function normalizeCostNumber(k: string, v: unknown): unknown {
  if (!NUMERIC_COST_KEYS.has(k)) return v;
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = parseTomanInput(v);
    return n !== null ? n : v;
  }
  return v;
}

/** Cost payload for ONE row. Existing rows: SPARSE + expected_updated_at = cost
 *  row updated_at. No-cost rows: DEFAULTS + edits (INSERT) and NO stale check. */
export function buildCostPayload(
  row: BulkProductView,
  patch: BulkPatch
): BulkCostPayloadRow | null {
  const cost = effectiveCost(row);
  const hasCost = cost !== null;
  const hasCostEdit = COST_KEYS.some((k) => k in patch);
  if (!hasCostEdit) return null;

  const out: BulkCostPayloadRow = { product_id: row.id, variant_id: null };
  if (hasCost) {
    out.expected_updated_at = cost.updated_at ?? null;
    const rec = out as unknown as Record<string, unknown>;
    for (const k of COST_KEYS) if (k in patch) rec[k] = normalizeCostNumber(k, patch[k]);
  } else {
    out.expected_updated_at = null;
    const merged: BulkCostPayloadRow = { product_id: row.id, ...COST_ROW_DEFAULTS };
    const mrec = merged as unknown as Record<string, unknown>;
    for (const k of COST_KEYS) if (k in patch) mrec[k] = normalizeCostNumber(k, patch[k]);
    Object.assign(out, merged);
  }
  return out;
}

/** Stable fingerprint of a row's pending payloads (includes expected_updated_at). */
export function fingerprintRow(
  productPayload: BulkProductPayloadRow | null,
  costPayload: BulkCostPayloadRow | null
): string {
  const canonical = (obj: unknown): string => {
    if (Array.isArray(obj)) return `[${obj.map(canonical).join(',')}]`;
    if (obj && typeof obj === 'object') {
      return `{${Object.keys(obj as Record<string, unknown>)
        .sort()
        .map((k) => `${JSON.stringify(k)}:${canonical((obj as Record<string, unknown>)[k])}`)
        .join(',')}}`;
    }
    return JSON.stringify(obj);
  };
  return canonical({ product: productPayload ?? null, cost: costPayload ?? null });
}

export interface PendingRowPayloads {
  product: BulkProductPayloadRow | null;
  cost: BulkCostPayloadRow | null;
  fingerprint: string;
}

/** Build both payloads for a dirty row. */
export function buildRowPayloads(
  row: BulkProductView,
  patch: BulkPatch,
  brandByName: Map<string, { id: string; name: string; logo_url: string | null } | undefined>
): PendingRowPayloads {
  const product = buildProductPayload(row, patch, brandByName);
  const cost = buildCostPayload(row, patch);
  return { product, cost, fingerprint: fingerprintRow(product, cost) };
}

export interface PriceDiff {
  oldList: number | null; oldSpecial: number | null; oldPercent: number | null;
  newList: number | null; newSpecial: number | null; newPercent: number | null;
  errors: string[]; warnings: string[];
}

/** old -> new computed diff (list / special / discount). OLD = server view's
 *  last computed; NEW = local preview after the pending patch (always
 *  superseded by the dry-run, which is authoritative). */
export function diffPrices(row: BulkProductView, patch: BulkPatch): PriceDiff | null {
  const v = row.variants[0];
  const oldComputed = v?.computed ?? null;
  const next = previewPricing(costPreviewInput(row, patch));
  return {
    oldList: oldComputed?.listToman ?? null,
    oldSpecial: oldComputed?.specialToman ?? null,
    oldPercent: oldComputed?.specialPercent ?? null,
    newList: next.listToman ?? null,
    newSpecial: next.specialToman ?? null,
    newPercent: next.specialPercent ?? null,
    errors: next.errors ?? [],
    warnings: next.warnings ?? [],
  };
}
