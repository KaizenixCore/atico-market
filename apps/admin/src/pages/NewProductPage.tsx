import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';
import { ProductForm } from '@/components/products/ProductForm';
import {
  createProduct,
  updateProduct,
  getProductById,
  adminApiFetch,
  REGION_IRR_ID,
  tomanToRial,
  setVariantStock,
  upsertSalePrice,
  deleteSalePrice,
  getSalePriceLists,
  rekeySalePrices,
  getProductSpecValues,
  saveProductSpecValues,
  getRelatedProductsForProduct,
  saveRelatedProductsForProduct,
  type RelatedMode,
  type CreateOrUpdateProductPayload,
  type ProductSpecValueRow,
} from '@/lib/medusa-client';
import { buildSimpleProductPayload } from '@/lib/products/build-product-payload';
import { jalaliToStartIso, jalaliToEndIso } from '@/lib/jalali';
import { computeSalePercent } from '@/lib/sale';
import { rekeyPricing, pushPricingNotice, bumpPricingStateVersion, getProductPricing, putProductPricing, applyPricing } from '@/lib/product-pricing';
import { normalizeImageUrlToPublic } from '@/lib/media-upload';
import { toPutRows, dateFieldToIso } from '@/components/products/ProductCostPricingTab';
import { takeQuickPricingDraft } from '@/components/products/bulk/quick-pricing-draft';
import { linkAttributeToProduct, unlinkAttributeFromProduct } from '@/lib/attributes-api';
import type { MedusaProduct, MedusaVariant, ProductType } from '@/types/medusa';
import {
  sanitizeProductBlocks,
  sanitizeProductReactField,
  readProductReactField,
  flattenBlocksToPlainText,
  PRODUCT_DESCRIPTION_ALLOWLIST,
  PRODUCT_WARRANTY_ALLOWLIST,
  PRODUCT_DESCRIPTION_MAX_BLOCKS,
  PRODUCT_WARRANTY_MAX_BLOCKS,
  PRODUCT_BLOCKS_MAX_BYTES,
  PRODUCT_WARRANTY_MAX_BYTES,
  PRODUCT_REACT_METADATA_KEYS,
  PRODUCT_REACT_MODE_CONFLICT_MESSAGE,
  type ProductReactFieldVariant,
} from '@atico/content-core';
import { productFieldViolations, type ProductFieldVariant } from '@/components/products/ProductContentBlocksField';
import type { TsxCompileStatus } from '@/components/content/pages/ReactTsxEditor';

/**
 * G36-F — load one persisted «کد» field through the SHARED tolerant reader.
 * A legacy value (plain source string, synthetic block array, or an object
 * saved before G36-E without `scope`) loads as-is instead of erroring, and a
 * malformed value degrades to "" so the rest of the form still opens.
 */
function readReactFieldSource(
  metadata: Record<string, unknown> | undefined | null,
  variant: ProductReactFieldVariant
): string {
  try {
    const read = readProductReactField((metadata || {})[PRODUCT_REACT_METADATA_KEYS[variant]]);
    return read ? read.source : '';
  } catch {
    return '';
  }
}

/** G36-F — the scope of a loaded «کد» field (legacy → "slot", never an error). */
function readReactFieldScope(
  metadata: Record<string, unknown> | undefined | null,
  variant: ProductReactFieldVariant
): 'slot' | 'section' {
  try {
    const read = readProductReactField((metadata || {})[PRODUCT_REACT_METADATA_KEYS[variant]]);
    return read && read.scope === 'section' ? 'section' : 'slot';
  } catch {
    return 'slot';
  }
}

type ProductOptionFormRow = { title: string; values_text?: string; attribute_id?: string | null; display_type?: string | null };
type VariantFormRow = {
  title: string; sku?: string; price_toman?: string;
  inventory_quantity?: string; manage_inventory?: boolean;
  allow_backorder?: boolean; options?: Record<string, string>;
};
type MedusaProductOptionValueLike = { value?: string };
type MedusaVariantOptionLike = {
  value?: string; option?: { title?: string };
  option_title?: string; title?: string; option_id?: string;
};

/* ── Sale state types ───────────────────────────────────────── */
type SaleEntry = {
  variant_id: string;
  enabled: boolean;
  amount: number | null;    // IRR integer, never toman
  percent: number | null;   // integer 0<v<100, source of truth
  starts_at: string | null; // ISO UTC, or null
  ends_at: string | null;   // ISO UTC, or null
};
type SaleStateMap = Record<string, SaleEntry>;

/* ── Normalisation helpers (shared between baseline & form state) ─ */
function irrFromTomanString(toman: string | undefined): number | null {
  if (!toman || toman === '') return null;
  const n = Number(toman);
  if (isNaN(n) || n <= 0) return null;
  return Math.round(n * 10);
}
/**
 * ══ CANONICAL FORM FIELD DATE FORMAT ═══════════════════════════════
 * These form fields (sale_starts_at / sale_ends_at) hold a Gregorian
 * date-only string "YYYY-MM-DD" — the same format JalaliDateInput emits
 * and expects (see JalaliDateInput.tsx JSDoc). Enforced at all three
 * boundaries:
 *   (a) hydration write  : utcToLocalDate(ISO) → "YYYY-MM-DD"
 *   (b) input component  : JalaliDateInput onChange → "YYYY-MM-DD"
 *   (c) submit read      : utcFromJalaliISO/utcEndFromJalaliISO → ISO
 * Any other shape (full ISO, Jalali "1405/..", Persian/Arabic digits)
 * is normalised here — never assumed, never silently re-interpreted.
 * ════════════════════════════════════════════════════════════════════
 */

/** Normalise Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII. */
function normaliseDigits(s: string): string {
  return s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/**
 * Parse a date field into {y,m,d} + calendar. Returns null for anything
 * that is not a plausible Jalali or Gregorian date. Disambiguates by
 * year: 1300-1500 → Jalali, 1900-2200 → already-Gregorian. Anything else
 * is rejected with a console.warn (never silently re-interpreted).
 */
function parseDateField(
  raw: string | undefined
): { y: number; m: number; d: number; isJalali: boolean } | null {
  if (!raw || raw.trim() === "") return null;
  const latin = normaliseDigits(raw.trim());
  // Strip any time component — accept date-only or full-ISO date part.
  const datePart = latin.split("T")[0];
  const parts = datePart.split(/[/\s.,\-]/).filter(Boolean);
  if (parts.length < 3) {
    console.warn("[DATE-DIAG:unparseable]", JSON.stringify(raw));
    return null;
  }
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;

  let isJalali: boolean;
  if (y >= 1300 && y <= 1500) {
    isJalali = true;
  } else if (y >= 1900 && y <= 2200) {
    isJalali = false;
  } else {
    console.warn("[DATE-DIAG:year-out-of-range]", JSON.stringify(raw), { y, m, d });
    return null;
  }

  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d, isJalali };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Gregorian Y/M/D → Tehran-bounded UTC ISO. start=00:00:00.000 and
 * end=23:59:59.999 Asia/Tehran (+03:30), then serialised to UTC.
 * Never throws — returns null (with a warn) on an invalid date.
 */
function gregorianBoundaryIso(y: number, m: number, d: number, isEnd: boolean): string | null {
  const t = isEnd ? "T23:59:59.999" : "T00:00:00.000";
  const dt = new Date(`${y}-${pad2(m)}-${pad2(d)}${t}+03:30`);
  if (Number.isNaN(dt.getTime())) {
    console.warn("[DATE-DIAG:invalid-gregorian]", JSON.stringify(`${y}-${pad2(m)}-${pad2(d)}`));
    return null;
  }
  return dt.toISOString();
}

/** Jalali or Gregorian date field → start-of-day Tehran — UTC ISO. Never throws. */
function utcFromJalaliISO(jalaliDate: string | undefined): string | null {
  console.log('[DATE-DIAG]', 'utcFromJalaliISO', JSON.stringify(jalaliDate), typeof jalaliDate, jalaliDate?.length);
  const p = parseDateField(jalaliDate);
  if (!p) return null;
  if (p.isJalali) return jalaliToStartIso(p.y, p.m, p.d);
  return gregorianBoundaryIso(p.y, p.m, p.d, false);
}

/** Jalali or Gregorian date field → end-of-day Tehran — UTC ISO. Never throws. */
function utcEndFromJalaliISO(jalaliDate: string | undefined): string | null {
  console.log('[DATE-DIAG]', 'utcEndFromJalaliISO', JSON.stringify(jalaliDate), typeof jalaliDate, jalaliDate?.length);
  const p = parseDateField(jalaliDate);
  if (!p) return null;
  if (p.isJalali) return jalaliToEndIso(p.y, p.m, p.d);
  return gregorianBoundaryIso(p.y, p.m, p.d, true);
}

/** Normalise a raw metadata date (ISO or Jalali) to the canonical "YYYY-MM-DD". */
function metaDate(iso: unknown): string {
  if (!iso) return "";
  return utcToLocalDate(String(iso));
}

/**
 * Build a single SaleEntry from a variant's sale inputs. Never throws.
 * If a sale is enabled but a price/date is invalid, pushes a Persian
 * warning and returns null so the caller can skip that sale row while
 * the product save still completes.
 */
function makeSaleEntry(
  enabled: boolean,
  priceToman: string | undefined,
  percentRaw: string | undefined,
  startRaw: string | undefined,
  endRaw: string | undefined,
  label: string,
  warnings: string[]
): SaleEntry | null {
  if (!enabled) {
    return { variant_id: "", enabled: false, amount: null, percent: null, starts_at: null, ends_at: null };
  }
  const amount = irrFromTomanString(priceToman);
  const starts_at = utcFromJalaliISO(startRaw);
  const ends_at = utcEndFromJalaliISO(endRaw);
  if (amount === null || starts_at === null || ends_at === null) {
    warnings.push(`تاریخ تخفیف نامعتبر است — تخفیف این واریانت «${label || 'بدون عنوان'}» ذخیره نشد`);
    return null;
  }
  // C3: carry the form's typed percent (source of truth) so the upsert sends
  // the exact value and the backend never re-derives it from the rounded price.
  const pctNum = percentRaw !== undefined && percentRaw !== '' ? Number(percentRaw) : NaN;
  const percent = Number.isFinite(pctNum) && pctNum > 0 && pctNum < 100 ? Math.round(pctNum) : null;
  return { variant_id: "", enabled: true, amount, percent, starts_at, ends_at };
}

/**
 * Convert a UTC ISO timestamp to a local Gregorian YYYY-MM-DD string.
 * JalaliDateInput expects Gregorian ISO dates — it handles Jalali conversion
 * internally via react-multi-date-picker's Persian calendar.
 */
function utcToLocalDate(isoStr: string | null | undefined): string {
  console.log('[DATE-DIAG]', 'utcToLocalDate', JSON.stringify(isoStr), typeof isoStr, isoStr?.length);
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  // Format as YYYY-MM-DD in local timezone (Tehran)
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/* Build a canonical SaleStateMap from the server GET /admin/sale-prices response */
function buildServerSaleState(priceLists: any[]): SaleStateMap {
  const map: SaleStateMap = {};
  for (const pl of priceLists || []) {
    const variantId = pl.title?.startsWith('sale:') ? pl.title.slice(5) : pl.title;
    if (!variantId) continue;
    const prices = pl.prices || [];
    const amount = prices.length > 0 ? prices[0].amount : null;
    // C5.1: an active-but-EXPIRED sale must not hydrate as enabled (that was
    // the "discount comes back after being disabled" bug). Future scheduled
    // sales stay enabled/configured so they remain visible in Admin and are
    // never overwritten as if they were stale.
    const isExpired = pl.expired === true;
    map[variantId] = {
      variant_id: variantId,
      enabled: !isExpired,
      amount: amount != null ? amount : null,
      percent: typeof pl.sale_percent === 'number' ? pl.sale_percent : null,
      starts_at: pl.starts_at || null,
      ends_at: pl.ends_at || null,
    };
  }
  return map;
}

/* Build canonical SaleStateMap from the form values (on submit).
   Never throws: a bad date/price in one variant skips only that sale row
   and pushes a Persian warning, while the product save still completes. */
function buildFormSaleState(
  values: any,
  productType: string,
  product: MedusaProduct | null,
  warnings: string[] = []
): SaleStateMap {
  const map: SaleStateMap = {};
  if (productType === 'variable') {
    const rows = values.variant_rows || [];
    for (const row of rows) {
      const vId = (product?.variants || []).find((v: any) => v.title === row.title)?.id;
      if (!vId) continue;
      const enabled = !!(row as any).sale_enabled;
      const entry = makeSaleEntry(
        enabled,
        (row as any).sale_price_toman,
        (row as any).sale_percent,
        (row as any).sale_starts_at,
        (row as any).sale_ends_at,
        row.title,
        warnings
      );
      if (!entry) continue; // invalid sale for this variant — skip row
      map[vId] = { ...entry, variant_id: vId };
    }
  } else {
    const firstVariant = (product?.variants || [])[0];
    if (firstVariant) {
      const enabled = !!values.sale_enabled;
      const entry = makeSaleEntry(
        enabled,
        values.sale_price_toman,
        values.sale_percent,
        values.sale_starts_at,
        values.sale_ends_at,
        values.title || firstVariant.title,
        warnings
      );
      if (!entry) return map;
      map[firstVariant.id] = { ...entry, variant_id: firstVariant.id };
    }
  }
  return map;
}

/* Deep-equal on JSON-serialisable SaleEntry values */
function deepEqual(a: any, b: any): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function parseOptionValues(text?: string): string[] {
  return (text || '').split(/[,،]/).map((v) => v.trim()).filter(Boolean);
}

function normalizeOptionsForMedusa(productOptions: ProductOptionFormRow[]) {
  return (productOptions || [])
    .filter((o) => o.title?.trim())
    .map((o) => ({ title: o.title.trim(), values: parseOptionValues(o.values_text) }))
    .filter((o) => o.values.length > 0);
}

function getVariantOptionsFromTitle(row: VariantFormRow, productOptions: ProductOptionFormRow[]): Record<string, string> {
  if (row.options && Object.keys(row.options).length > 0) {
    const cleanOptions: Record<string, string> = {};
    Object.entries(row.options).forEach(([key, value]) => {
      const cleanKey = (key || '').trim();
      const cleanValue = (value || '').trim();
      if (cleanKey && cleanValue) cleanOptions[cleanKey] = cleanValue;
    });
    if (Object.keys(cleanOptions).length > 0) return cleanOptions;
  }
  const optionTitles = (productOptions || []).map((o) => o.title?.trim()).filter(Boolean) as string[];
  const titleParts = (row.title || '').split('/').map((p) => p.trim()).filter(Boolean);
  const result: Record<string, string> = {};
  optionTitles.forEach((optionTitle, index) => { if (titleParts[index]) result[optionTitle] = titleParts[index]; });
  if (optionTitles.length === 1 && row.title?.trim()) result[optionTitles[0]] = row.title.trim();
  return result;
}

function getVariantOptionMapFromExistingVariant(v: MedusaVariant): Record<string, string> {
  const optionMap: Record<string, string> = {};
  const rawOptions = ((v as any).options || []) as MedusaVariantOptionLike[];
  rawOptions.forEach((opt) => {
    const optionTitle = opt.option?.title || opt.option_title || opt.title || opt.option_id || '';
    const value = opt.value || '';
    if (optionTitle && value) optionMap[optionTitle] = value;
  });
  return optionMap;
}

function normalizeInventoryQuantity(manageInventory: boolean, quantity?: string): number | undefined {
  if (!manageInventory) return undefined;
  if (quantity === undefined || quantity === null || quantity.toString().trim() === '') {
    return undefined;
  }
  const qty = Number(quantity);
  if (isNaN(qty) || qty < 0) return 0;
  return qty;
}

// buildSimpleProductPayload moved to '@/lib/products/build-product-payload'
// (shared by this page and the bulk Quick-Create modal — identical output).

function buildVariableProductPayload(productOptions: ProductOptionFormRow[], variantRows: VariantFormRow[]) {
  const normalizedOptions = normalizeOptionsForMedusa(productOptions);
  const cleanRows = (variantRows || []).filter((row) => row.title?.trim());
  const variants = cleanRows.map((row) => {
    const priceToman = Number(row.price_toman || 0);
    const rialAmount = tomanToRial(priceToman);
    const options = getVariantOptionsFromTitle(row, productOptions);
    if (Object.keys(options).length === 0) throw new Error(`برای واریانت «${row.title}» گزینه‌ای پیدا نشد.`);
    const prices = rialAmount > 0
      ? [{ currency_code: 'irr' as const, amount: rialAmount, region_id: REGION_IRR_ID }]
      : undefined;
    const manageInventory = row.manage_inventory ?? true;
    const inventoryQuantity = normalizeInventoryQuantity(manageInventory, row.inventory_quantity);
    const variant: Record<string, any> = {
      title: row.title.trim(), sku: row.sku?.trim() || undefined,
      manage_inventory: manageInventory, allow_backorder: row.allow_backorder ?? false,
      options,
    };
    if (inventoryQuantity !== undefined) {
      variant.inventory_quantity = inventoryQuantity;
    }
    if (prices) {
      variant.prices = prices;
    }
    return variant;
  });
  return { options: normalizedOptions, variants };
}

/**
 * Normalised option-value signature for a variant (trim + case-fold + stable
 * option ordering). PRIMARY key for C4 old→new variant mapping.
 */
function variantSignature(v: { title?: string; options?: Array<{ option?: { title?: string }; value?: string; option_title?: string; title?: string }> | null }): string {
  const opts = (v.options || []).map((o) => {
    const name = o.option?.title || o.option_title || o.title || ''
    const val = o.value || ''
    return `${name.trim().toLowerCase()}:${val.trim().toLowerCase()}`
  })
  opts.sort()
  return JSON.stringify(opts)
}

/**
 * Build the old→new variant-id map after recreation, matching 3-tier:
 *  1. PRIMARY: normalised option-value signature
 *  2. SECONDARY: title match
 *  3. LAST RESORT: index pairing when signature-set sizes are identical
 */
function buildOldToNew(
  oldVariants: MedusaVariant[],
  newVariants: MedusaVariant[]
): Record<string, string> {
  const out: Record<string, string> = {}
  const used = new Set<string>()

  // Tier 1: signature
  for (const oldV of oldVariants) {
    const sig = variantSignature(oldV)
    const match = newVariants.find((nv) => !used.has(nv.id) && variantSignature(nv) === sig)
    if (match) { out[oldV.id] = match.id; used.add(match.id) }
  }
  // Tier 2: title
  for (const oldV of oldVariants) {
    if (out[oldV.id]) continue
    const match = newVariants.find((nv) => !used.has(nv.id) && nv.title === oldV.title)
    if (match) { out[oldV.id] = match.id; used.add(match.id) }
  }
  // Tier 3: index pairing (only when sets identical in size), with WARNING
  const unmappedOld = oldVariants.filter((v) => !out[v.id])
  const unmappedNew = newVariants.filter((v) => !used.has(v.id))
  if (unmappedOld.length > 0 && unmappedOld.length === unmappedNew.length) {
    console.warn(
      '[sale-prices rekey] WARNING: falling back to index pairing for ' +
      `oldIds=[${unmappedOld.map(v => v.id).join(',')}] newIds=[${unmappedNew.map(v => v.id).join(',')}]`
    )
    unmappedOld.forEach((oldV, i) => {
      out[oldV.id] = unmappedNew[i].id
      used.add(unmappedNew[i].id)
    })
  } else if (unmappedOld.length > 0) {
    console.error(
      '[sale-prices rekey] ERROR: could not map old variant ids ' +
      `${unmappedOld.map(v => v.id).join(',')} (signature+title failed, sizes differ)`
    )
  }
  return out
}

async function deleteExistingVariants(productId: string, variants: MedusaVariant[]) {
  for (const variant of variants || []) {
    if (!variant?.id) continue;
    try { await adminApiFetch(`/admin/products/${productId}/variants/${variant.id}`, { method: 'DELETE' }); }
    catch (error) { console.warn('[DeleteVariant failed]', variant.id, error); }
  }
}

async function deleteExistingOptions(productId: string, options: Array<{ id: string }>) {
  for (const option of options || []) {
    if (!option?.id) continue;
    try { await adminApiFetch(`/admin/products/${productId}/options/${option.id}`, { method: 'DELETE' }); }
    catch (error) { console.warn('[DeleteOption failed]', option.id, error); }
  }
}

async function handleSetStock(sku?: string, quantity?: string) {
  if (!sku || !sku.trim()) return;
  if (quantity === undefined || quantity === null || quantity.toString().trim() === '') return;
  const qty = Number(quantity);
  if (isNaN(qty) || qty < 0) return;
  await setVariantStock(sku.trim(), qty);
}

async function updateProductCategories(productId: string, categoryIds: string[], metadata?: Record<string, unknown>) {
  try {
    const body: Record<string, any> = {
      categories: categoryIds.map((id) => ({ id })),
    };
    if (metadata && Object.keys(metadata).length > 0) {
      body.metadata = metadata;
    }
    await adminApiFetch(`/admin/products/${productId}`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    console.log('[Categories Updated]', categoryIds, metadata ? '+metadata' : '');
  } catch (error) {
    console.error('[Category Update Failed]', error);
    throw new Error('خطا در ذخیره دسته‌بندی‌ها. لطفاً دوباره امتحان کنید.');
  }
}

export interface NewProductPageEmbedProps {
  /** rendered inside the bulk Full-Product modal: no redirects, no breadcrumb. */
  embedded?: boolean;
  embeddedProductId?: string | null;
  /** called exactly where the success toast fires (save logic untouched). */
  onSaved?: (id: string, mode: 'create' | 'edit') => void;
  /** G61-S4c-B2e-2 — compact Quick-Product modal pass-through (see ProductForm.compact). */
  compact?: boolean;
  compactPanel?: number;
  compactFormRef?: React.RefObject<HTMLFormElement | null>;
  compactValuesRef?: React.MutableRefObject<(() => Record<string, any>) | null>;
  /** G61-S4c-B2e-2 — seed the create form with values collected in the quick modal. */
  initialValues?: Record<string, any>;
  /** G61-S4c-B2e-3 — quick modal: same save path, compact presentation + no redirect. */
  quick?: boolean;
  compactResetRef?: React.MutableRefObject<(() => void) | null>;
  onErrorPanels?: (panels: number[]) => void;
  onValidationError?: (panel: number, field: string) => void;
  /** G61-S4c-B2e-8g — created-product SAVE failure → red toast in the quick modal. */
  onSubmitError?: (msg: string) => void;
}

export function NewProductPage(props: NewProductPageEmbedProps = {}) {
  const { embedded = false, embeddedProductId = null, onSaved, compact = false, compactPanel = 0, compactFormRef, compactValuesRef, initialValues, quick = false, compactResetRef, onErrorPanels, onValidationError, onSubmitError } = props;
  const navigate = useNavigate();
  const location = useLocation();
  const { id: routeId } = useParams<{ id: string }>();
  // B2 — direct render: in embedded mode the id comes from the modal.
  const id = embedded ? (embeddedProductId ?? undefined) : routeId;
  const isEditMode = Boolean(id);
  const [product, setProduct] = useState<MedusaProduct | null>(null);
  const [isLoadingProduct, setIsLoadingProduct] = useState(isEditMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  // C5.1: on create, a partial failure (product saved, sale not) must keep the
  // created product id so the user can recover on the edit page instead of
  // accidentally creating a duplicate product on retry.
  const createdProductIdRef = useRef<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    () => (location.state as { partialError?: string } | null)?.partialError ?? null
  );

  // ── Spec Values (phase 4) ──────────────────────────────────────────────
  const [specValues, setSpecValues] = useState<ProductSpecValueRow[]>([]);
  // create mode: nothing to lose → ready from the start.
  // edit mode: only becomes true after the baseline GET succeeds.
  const [specValuesReady, setSpecValuesReady] = useState(!isEditMode);
  // Two-layer guard: dirty becomes true only when the spec-values editor (D4) is used.
  // Until then the PUT is never fired — even if the GET again returns a stale empty body.
  const [specValuesDirty, setSpecValuesDirty] = useState(false);

  // G36-D — last COMPILE outcome of the SAVE path for the two «کد (React TSX)»
  // fields (a 400 carries { message, compileError: { line, column } }). Shown
  // inline under the matching editor, exactly like the CMS page editor.
  const [reactCompileStatus, setReactCompileStatus] = useState<{
    description?: TsxCompileStatus;
    warranty?: TsxCompileStatus;
  } | null>(null);

  const handleSpecValuesChange = (rows: ProductSpecValueRow[]) => {
    // D3b: mark dirty so the two-layer guard actually PUTs on submit
    setSpecValues(rows);
    setSpecValuesDirty(true);
  };

  useEffect(() => {
    let mounted = true;
    async function load() {
      if (!id) return;
      try {
        setIsLoadingProduct(true);
        setErrorMessage(null);
        const data = await getProductById(id);
        if (mounted) setProduct(data);
        // Phase 4: prefill existing spec values (non-blocking; on failure ready stays false)
        try {
          const rows = await getProductSpecValues(id);
          if (mounted) {
            setSpecValues(rows);
            setSpecValuesReady(true);
          }
        } catch (err) {
          console.error('[SpecValues prefill failed]', err);
        }
      } catch (error) {
        if (mounted) setErrorMessage(error instanceof Error ? error.message : 'خطا در دریافت محصول');
      } finally {
        if (mounted) setIsLoadingProduct(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [id]);

  const [salePriceLists, setSalePriceLists] = useState<any[]>([]);
  const [salePriceListsLoaded, setSalePriceListsLoaded] = useState(false);
  const [formVersion, setFormVersion] = useState(0);

  // ── Related Products (C5.3) ───────────────────────────────────────────
  // `relatedReady` stays false until edit hydration succeeds (create is ready
  // immediately). Persistence is gated on it so a hydration race can never
  // overwrite server state with defaults.
  const [relatedMode, setRelatedMode] = useState<RelatedMode>('hybrid');
  const [relatedSelected, setRelatedSelected] = useState<string[]>([]);
  const [relatedMeta, setRelatedMeta] = useState<Map<string, { title: string; thumbnail: string | null }>>(new Map());
  const [relatedReady, setRelatedReady] = useState(!isEditMode);

  useEffect(() => {
    if (!id || !product || relatedReady) return;
    (async () => {
      try {
        const state = await getRelatedProductsForProduct(id);
        setRelatedMode(state.mode);
        const selected = state.related.filter((r) => r.available).map((r) => r.product_id);
        setRelatedSelected(selected);
        const meta = new Map<string, { title: string; thumbnail: string | null }>();
        for (const r of state.related) {
          if (r.product) meta.set(r.product_id, { title: r.product.title, thumbnail: r.product.thumbnail });
        }
        setRelatedMeta(meta);
        setRelatedReady(true);
      } catch (e) {
        // Hydration failure: keep relatedReady=false so saving never
        // overwrites the server state. The section still renders with defaults.
        console.error('[related-products] hydration failed', e);
      }
    })();
  }, [id, product, relatedReady]);

  // STEP 2: canonical server baseline, rebuilt every time sale-prices load
  const serverSaleStateRef = useRef<SaleStateMap>({});

  const variants: MedusaVariant[] = useMemo(() => product?.variants || [], [product]);

  // Load existing sale price lists on edit
  useEffect(() => {
    if (!id || !product) return;
    (async () => {
      try {
        // STEP 8: cache-bust — no-store prevents 304 stale body
        const res = await adminApiFetch<{ price_lists: any[] }>(
          `/admin/sale-prices?product_id=${id}&_=${Date.now()}`,
          { cache: 'no-store' as any }
        );
        const lists = res.price_lists || [];
        setSalePriceLists(lists);
        serverSaleStateRef.current = buildServerSaleState(lists);
      } catch {
        setSalePriceLists([]);
        serverSaleStateRef.current = {};
      } finally {
        setSalePriceListsLoaded(true);
      }
    })();
  }, [id, product]);

  // Also rebuild server baseline when refetching after save (via formVersion bump)
  useEffect(() => {
    if (formVersion > 0 && isEditMode && id) {
      (async () => {
        try {
          await getSalePriceLists(id); // also updates salePriceLists via state
          // rebuild baseline from the already-set salePriceLists is handled
          // in the main fetch useEffect above; this is just to ensure refresh
        } catch {}
      })();
    }
  }, [formVersion]);

  const determineProductType = (product?: MedusaProduct | null): ProductType => {
    if (!product) return 'simple';
    if ((product.options?.length || 0) > 1) return 'variable';
    if ((product.variants?.length || 0) > 1) return 'variable';
    if (product.options?.length === 1 && product.options[0].title === 'نوع' && (product.variants?.length || 0) <= 1) return 'simple';
    return 'simple';
  };

  const defaultValues = useMemo(() => {
    if (!product) return undefined;
    const firstVariant = product.variants?.[0];
    const allPrices = product.variants?.flatMap((v) => v.prices || []) || [];
    const irrPrice = allPrices.find((p) => p.currency_code?.toLowerCase() === 'irr');
    const tomanValue = irrPrice ? String(Math.floor(irrPrice.amount / 10)) : '';
    const inventoryQty =
      firstVariant?.inventory_quantity !== undefined && firstVariant?.inventory_quantity !== null
        ? String(firstVariant.inventory_quantity)
        : '';
    const productType = determineProductType(product);
    const isMultiVariant = productType === 'variable';

    const existingMetadata = product.metadata || {};
    // Read attribute_map (new format) — maps option title → { attribute_id, display_type, values }
    const attributeMap = (typeof existingMetadata.attribute_map === 'object' && existingMetadata.attribute_map !== null)
      ? existingMetadata.attribute_map as Record<string, { attribute_id?: string; display_type?: string; option_title?: string }>
      : {};

    const formOptions = (product.options || [])
      .filter((o) => o.title !== 'نوع')
      .map((o) => ({
        title: o.title,
        values_text: ((o.values || []) as MedusaProductOptionValueLike[])
          .map((v) => v.value)
          .filter(Boolean)
          .join('، '),
      }));
    // Merge attribute_map binding (attribute_id/display_type) into each option row
    const displayOptions = (isMultiVariant
      ? formOptions.length > 0
        ? formOptions
        : (product.options || []).map((o) => ({
            title: o.title,
            values_text: ((o.values || []) as MedusaProductOptionValueLike[])
              .map((v) => v.value)
              .filter(Boolean)
              .join('، '),
          }))
      : []
    ).map((o) => {
      const bound = attributeMap[o.title];
      return {
        ...o,
        attribute_id: bound?.attribute_id || null,
        display_type: bound?.display_type || null,
      };
    });

    const category_ids = (product.categories || []).map((c: any) => c.id);

    // Read selected attributes from metadata.attribute_values (legacy format — read-only fallback)
    const selected_attributes = (typeof existingMetadata.attribute_values === 'object' && existingMetadata.attribute_values !== null)
      ? existingMetadata.attribute_values as Record<string, string[]>
      : {};
    const brand = typeof existingMetadata.brand === 'string' ? existingMetadata.brand : '';
    const brand_name = typeof existingMetadata.brand_name === 'string' ? existingMetadata.brand_name : '';
    const brand_logo_url = typeof existingMetadata.brand_logo_url === 'string' ? existingMetadata.brand_logo_url : '';
    // Badge — default to mode="none" when metadata.badge is absent
    const existingBadgeRaw = (typeof existingMetadata.badge === 'object' && existingMetadata.badge !== null)
      ? existingMetadata.badge as { mode?: string; manual?: { key?: string; label?: string; color?: string } }
      : undefined;
    const initialBadgeMode = (existingBadgeRaw?.mode === 'auto' || existingBadgeRaw?.mode === 'manual' || existingBadgeRaw?.mode === 'none')
      ? existingBadgeRaw.mode
      : 'none';
    const model = typeof existingMetadata.model === 'string' ? existingMetadata.model : '';
    const shortDescription = typeof existingMetadata.short_description === 'string' ? existingMetadata.short_description : '';
    const rating = typeof existingMetadata.rating === 'string' ? existingMetadata.rating : '';
    const reviewCount = typeof existingMetadata.review_count === 'string' ? existingMetadata.review_count : '';
    const stockStatus = typeof existingMetadata.stock_status === 'string' ? existingMetadata.stock_status : '';
    const productTypeLabel = typeof existingMetadata.product_type_label === 'string' ? existingMetadata.product_type_label : '';
    const keyFeatures = Array.isArray(existingMetadata.key_features) ? existingMetadata.key_features : [];
    const highlights = Array.isArray(existingMetadata.highlights) ? existingMetadata.highlights : [];
    const warrantyText = typeof existingMetadata.warranty_text === 'string' ? existingMetadata.warranty_text : '';
    const authenticityGuarantee = Boolean(existingMetadata.authenticity_guarantee);
    const metaTitle = typeof existingMetadata.meta_title === 'string' ? existingMetadata.meta_title : '';
    const metaDescription = typeof existingMetadata.meta_description === 'string' ? existingMetadata.meta_description : '';

    const existingSpecs = Array.isArray(existingMetadata.specifications) ? existingMetadata.specifications : [];
    const specifications = existingSpecs
      .filter((g: unknown) => typeof g === 'object' && g !== null && 'group' in g && 'specs' in g)
      .map((g: any) => ({
        group: typeof g.group === 'string' ? g.group : '',
        specs: Array.isArray(g.specs) ? g.specs
          .filter((s: unknown) => typeof s === 'object' && s !== null && 'label' in s && 'value' in s)
          .map((s: any) => ({ label: String(s.label || ''), value: String(s.value || '') })) : []
      }));

    const existingFaq = Array.isArray(existingMetadata.faq) ? existingMetadata.faq : [];
    const faq = existingFaq
      .filter((f: unknown) => typeof f === 'object' && f !== null && 'question' in f && 'answer' in f)
      .map((f: any) => ({ question: String(f.question || ''), answer: String(f.answer || '') }));

    const pros = Array.isArray(existingMetadata.pros) ? existingMetadata.pros.filter((p: unknown) => typeof p === 'string') : [];
    const videos = Array.isArray(existingMetadata.videos) ? existingMetadata.videos.filter((v: unknown) => typeof v === 'object' && v !== null && 'url' in v).map((v: any) => ({ url: String(v.url), type: String(v.type || 'youtube') })) : [];
    const cons = Array.isArray(existingMetadata.cons) ? existingMetadata.cons.filter((c: unknown) => typeof c === 'string') : [];

    const result: Record<string, any> = {
      badge_mode: initialBadgeMode,
      badge_manual_key: (existingBadgeRaw?.manual?.key as any) || '',
      badge_manual_label: existingBadgeRaw?.manual?.label || '',
      badge_manual_color: existingBadgeRaw?.manual?.color || '',
      created_at: product.created_at,
      title: product.title || '',
      subtitle: product.subtitle || '',
      description: product.description || '',
      handle: product.handle || '',
      thumbnail: product.thumbnail ? normalizeImageUrlToPublic(product.thumbnail) : '',
      status: product.status === 'published' ? ('published' as const) : ('draft' as const),
      images: product.images?.map((img) => normalizeImageUrlToPublic(img.url)) || [],
      product_type: productType,
      sku: firstVariant?.sku || '',
      price_toman: tomanValue,
      inventory_quantity: inventoryQty,
      manage_inventory: firstVariant?.manage_inventory ?? true,
      allow_backorder: firstVariant?.allow_backorder ?? false,
      category_ids,
      selected_attributes,
      product_options: displayOptions,
      variant_rows: isMultiVariant
        ? (product.variants || []).map((v) => {
            const vIrr = (v.prices || []).find((p) => p.currency_code?.toLowerCase() === 'irr');
            const optionMap = getVariantOptionMapFromExistingVariant(v);
            return {
              title: v.title || '',
              sku: v.sku || '',
              price_toman: vIrr ? String(Math.floor(vIrr.amount / 10)) : '',
              inventory_quantity:
                v.inventory_quantity !== undefined && v.inventory_quantity !== null
                  ? String(v.inventory_quantity) : '',
              manage_inventory: v.manage_inventory ?? true,
              allow_backorder: v.allow_backorder ?? false,
              options: optionMap,
            };
          })
        : [],
      brand,
      brand_name,
      brand_logo_url,
      model,
      short_description: shortDescription,
      rating,
      review_count: reviewCount,
      stock_status: stockStatus,
      product_type_label: productTypeLabel,
      highlights: highlights as any[],
      key_features: keyFeatures as string[],
      specifications: specifications as any[],
      warranty_text: warrantyText,
      // G36 — structured blocks JSON for the two product content fields
      description_blocks_json: Array.isArray(existingMetadata.description_blocks)
        ? JSON.stringify(existingMetadata.description_blocks)
        : '',
      warranty_blocks_json: Array.isArray(existingMetadata.warranty_blocks)
        ? JSON.stringify(existingMetadata.warranty_blocks)
        : '',
      // G36-D — «کد (React TSX)» sources (third mode). Only the authored source
      // round-trips through the form; the compile outputs are server-owned.
      // G36-F — read through the SHARED tolerant reader so a legacy value
      // (plain string, synthetic block array, or an object saved before G36-E
      // without `scope`) loads WITHOUT error and keeps its code; a missing
      // `scope` is simply "slot".
      description_react_source: readReactFieldSource(existingMetadata, 'description'),
      warranty_react_source: readReactFieldSource(existingMetadata, 'warranty'),
      // G36-E — persisted scope of each «کد» field (default "slot").
      description_react_scope: readReactFieldScope(existingMetadata, 'description'),
      warranty_react_scope: readReactFieldScope(existingMetadata, 'warranty'),
      pros: pros as string[],
      videos: videos as { url: string }[],
      cons: cons as string[],
      faq: faq as any[],
      meta_title: metaTitle,
      meta_description: metaDescription,
      authenticity_guarantee: authenticityGuarantee,
      // Sale defaults — always start from server baseline through buildServerSaleState
      sale_enabled: false,
      sale_percent: '',
      sale_price_toman: '',
      sale_starts_at: metaDate(existingMetadata.sale_starts_at),
      sale_ends_at: metaDate(existingMetadata.sale_ends_at),
    };

    // If we have sale price lists, pre-fill the form
    if (salePriceLists.length > 0 && isMultiVariant) {
      const saleMap = new Map<string, any>();
      for (const pl of salePriceLists) {
        const vId = pl.title?.replace('sale:', '');
        if (vId) saleMap.set(vId, pl);
      }
      result.variant_rows = (product.variants || []).map((v) => {
        const vIrr = (v.prices || []).find((p) => p.currency_code?.toLowerCase() === 'irr');
        const optionMap = getVariantOptionMapFromExistingVariant(v);
        const sale = saleMap.get(v.id);
        const salePriceRial = sale?.prices?.[0]?.amount || 0;
        const salePriceToman = salePriceRial > 0 ? String(Math.floor(salePriceRial / 10)) : '';
        const basePriceToman = vIrr ? Math.floor(vIrr.amount / 10) : 0;
        // C3: persisted per-variant percent is the source of truth. Only fall
        // back to derivation (computeSalePercent) when it is absent.
        const persistedPct = typeof sale?.sale_percent === 'number' ? sale.sale_percent : null;
        const salePct = persistedPct !== null
          ? String(persistedPct)
          : (salePriceToman && basePriceToman > 0
              ? String(computeSalePercent(basePriceToman, Number(salePriceToman)))
              : '');
        return {
          title: v.title || '',
          sku: v.sku || '',
          price_toman: vIrr ? String(Math.floor(vIrr.amount / 10)) : '',
          inventory_quantity:
            v.inventory_quantity !== undefined && v.inventory_quantity !== null
              ? String(v.inventory_quantity) : '',
          manage_inventory: v.manage_inventory ?? true,
          allow_backorder: v.allow_backorder ?? false,
          options: optionMap,
          // C5.1: expired lists must not resurrect the toggle; future
          // scheduled sales remain enabled/configured.
          sale_enabled: !!(sale && !(sale.expired === true)),
          sale_percent: salePct,
          sale_price_toman: salePriceToman,
          sale_starts_at: sale?.starts_at ? utcToLocalDate(sale.starts_at) : metaDate(existingMetadata.sale_starts_at),
          sale_ends_at: sale?.ends_at ? utcToLocalDate(sale.ends_at) : metaDate(existingMetadata.sale_ends_at),
        };
      });
    } else if (salePriceLists.length > 0 && !isMultiVariant) {
      const firstSale = salePriceLists[0];
      const salePriceRial = firstSale?.prices?.[0]?.amount || 0;
      const salePriceToman = salePriceRial > 0 ? String(Math.floor(salePriceRial / 10)) : '';
      const basePriceToman = irrPrice ? Math.floor(irrPrice.amount / 10) : 0;
      // C3: persisted per-variant percent is the source of truth; fall back to
      // computeSalePercent when absent.
      const persistedPct = typeof firstSale?.sale_percent === 'number' ? firstSale.sale_percent : null;
      const salePct = persistedPct !== null
        ? String(persistedPct)
        : (salePriceToman && basePriceToman > 0
            ? String(computeSalePercent(basePriceToman, Number(salePriceToman)))
            : '');
      // C5.1: an expired sale must not resurrect the toggle on edit/reload.
      // Future scheduled sales stay enabled/configured (they are not stale).
      result.sale_enabled = !(firstSale?.expired === true);
      result.sale_percent = salePct;
      result.sale_price_toman = salePriceToman;
      result.sale_starts_at = firstSale?.starts_at ? utcToLocalDate(firstSale.starts_at) : metaDate(existingMetadata.sale_starts_at);
      result.sale_ends_at = firstSale?.ends_at ? utcToLocalDate(firstSale.ends_at) : metaDate(existingMetadata.sale_ends_at);
    }

    return result;
  }, [product, salePriceLists]);

const handleSubmit = async (values: any) => {
  setIsSubmitting(true);
  setErrorMessage(null);
  setReactCompileStatus(null);
  setSuccessMessage(null);
  // C5.1: tracks whether a failure originates inside the sale writes so the
  // create flow can report a precise partial-failure message and recover on
  // the edit page instead of risking a duplicate product on retry. Declared
  // here so both the try (sale writes) and the catch can read it.
  let saleStepActive = false;
  let relatedStepActive = false;
  try {
    const productType: ProductType = values.product_type || 'simple';
    const hasVariants = productType === 'variable';
    const productOptions: ProductOptionFormRow[] = values.product_options || [];
    const variantRows: VariantFormRow[] = values.variant_rows || [];
    const normalizedOptions = normalizeOptionsForMedusa(productOptions);

    const category_ids: string[] = values.category_ids || [];
    console.log('[Submit] category_ids to save:', category_ids);

    // Hoisted so the C4 rekey block and the STEP-4 diff loop can share the
    // old→new variant-id map (Bug B Defect 1) and detect toggled-off rows
    // (Bug B Defect 2).
    let rekeyOldToNew: Record<string, string> = {}
    let titleToId = new Map<string, string>()

    if (hasVariants) {
      if (normalizedOptions.length === 0)
        throw new Error('برای محصول چندمتغیره باید حداقل یک گزینه مثل رنگ یا سایز تعریف کنید.');
      if (variantRows.length === 0 || !variantRows.some((r) => r.title?.trim()))
        throw new Error('حداقل یک واریانت با عنوان وارد کنید.');
    } else {
      if (!values.price_toman || Number(values.price_toman) <= 0)
        throw new Error('لطفاً قیمت محصول را وارد کنید.');
    }

    const metadata: Record<string, unknown> = {};
    if (values.brand?.trim()) metadata.brand = values.brand.trim();
    if (values.brand_name?.trim()) metadata.brand_name = values.brand_name.trim();
    if (values.brand_logo_url?.trim()) metadata.brand_logo_url = values.brand_logo_url.trim();
    if (values.model?.trim()) metadata.model = values.model.trim();
    if (values.short_description?.trim()) metadata.short_description = values.short_description.trim();
    if (values.rating?.trim()) metadata.rating = values.rating.trim();
    if (values.review_count?.trim()) metadata.review_count = values.review_count.trim();
    if (values.stock_status?.trim()) metadata.stock_status = values.stock_status.trim();
    if (values.product_type_label?.trim()) metadata.product_type_label = values.product_type_label.trim();
    if (values.highlights?.length) {
      metadata.highlights = values.highlights
        .filter((h: any) => h.label?.trim())
        .map((h: any) => ({ icon: h.icon || 'Layers', label: h.label.trim() }));
    }
    if (values.key_features?.length) metadata.key_features = values.key_features;
    if (values.specifications?.length) {
      metadata.specifications = values.specifications
        .filter((g: any) => g.group?.trim())
        .map((g: any) => ({
          group: g.group.trim(),
          specs: (g.specs || [])
            .filter((s: any) => s.label?.trim() && s.value?.trim())
            .map((s: any) => ({ label: s.label.trim(), value: s.value.trim() }))
        }))
        .filter((g: any) => g.specs.length > 0);
    }
    if (values.warranty_text?.trim()) metadata.warranty_text = values.warranty_text.trim();
    // ── G36 — structured blocks for «توضیحات کامل» / «متن گارانتی» ──
    // The admin field stores the block array as JSON TEXT; here it is parsed,
    // sanitized against the SHARED allowlist (the backend middleware enforces
    // the same list again at the write boundary) and mapped to
    // metadata.description_blocks / metadata.warranty_blocks. Invalid payloads
    // (bad JSON, forbidden types like custom_html/react_component, cap
    // overrun) ABORT the save with a Persian message — never a silent drop.
    const parseBlocksJson = (raw: unknown): Record<string, unknown>[] => {
      if (typeof raw !== 'string' || !raw.trim()) return [];
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) throw new Error('آرایه نیست');
        return parsed;
      } catch {
        throw new Error('محتوای بلوکی نامعتبر است — JSON را در حالت بلوکی بررسی کنید.');
      }
    };
    let descriptionForPayload = values.description || undefined;
    const descriptionBlocksRaw = parseBlocksJson(values.description_blocks_json);
    const warrantyBlocksRaw = parseBlocksJson(values.warranty_blocks_json);
    if (descriptionBlocksRaw.length > 0) {
      const cleanDescription = sanitizeProductBlocks(
        descriptionBlocksRaw, PRODUCT_DESCRIPTION_ALLOWLIST,
        { maxBlocks: PRODUCT_DESCRIPTION_MAX_BLOCKS }
      );
      const descViolations = productFieldViolations(
        cleanDescription, 'description' as ProductFieldVariant,
        PRODUCT_DESCRIPTION_MAX_BLOCKS, PRODUCT_BLOCKS_MAX_BYTES, JSON.stringify(cleanDescription)
      );
      if (descViolations.length > 0) throw new Error(descViolations[0]);
      metadata.description_blocks = cleanDescription;
      // Plain-text projection keeps the SEO-critical `description` column
      // populated (meta/JSON-LD/search) without breaking legacy consumers.
      const flat = flattenBlocksToPlainText(cleanDescription).slice(0, 5000);
      if (flat.trim()) descriptionForPayload = flat;
    }
    if (warrantyBlocksRaw.length > 0) {
      const cleanWarranty = sanitizeProductBlocks(
        warrantyBlocksRaw, PRODUCT_WARRANTY_ALLOWLIST,
        { maxBlocks: PRODUCT_WARRANTY_MAX_BLOCKS }
      );
      const warViolations = productFieldViolations(
        cleanWarranty, 'compact' as ProductFieldVariant,
        PRODUCT_WARRANTY_MAX_BLOCKS, PRODUCT_WARRANTY_MAX_BYTES, JSON.stringify(cleanWarranty)
      );
      if (warViolations.length > 0) throw new Error(warViolations[0]);
      metadata.warranty_blocks = cleanWarranty;
    }
    // ── G36-D — «کد (React TSX)» sources of the two product content fields ──
    // The ADMIN form only ever sends the authored source; the backend compiles
    // it at the write boundary and fills compiled_js/css (client-sent compile
    // outputs are always discarded). Here the SAME shared sanitizer enforces
    // shape + caps and mode exclusivity (ساده/بلوکی/کد) before the request is
    // sent — a Persian 400 from the server would be the backstop, never the
    // intended UX.
    //
    // G36-F — the form value of each «کد» field is the raw source STRING, so it
    // MUST be handed to the sanitizer as `{ source, scope }`: passing the string
    // straight through made the shared shape gate throw on every save. The
    // shared reader coerces it anyway (defence in depth), and `clean.scope` is
    // the single validated source of truth for the flag.
    const mapReactField = (rawSource: unknown, variant: 'description' | 'warranty', blocksArr: unknown[], scope: 'slot' | 'section') => {
      const clean = sanitizeProductReactField({ source: rawSource, scope }, variant);
      if (!clean) return;
      const hasBlocks = Array.isArray(blocksArr) && blocksArr.length > 0;
      if (hasBlocks && clean.source.trim() !== '') {
        throw new Error(PRODUCT_REACT_MODE_CONFLICT_MESSAGE);
      }
      if (clean.source.trim() === '') return;
      // G36-E — the scope flag rides with the source; the backend middleware
      // validates it again at the write boundary (anything but "section" → "slot").
      metadata[PRODUCT_REACT_METADATA_KEYS[variant]] = { source: clean.source, scope: clean.scope };
    };
    mapReactField(values.description_react_source, 'description', descriptionBlocksRaw, values.description_react_scope === 'section' ? 'section' : 'slot');
    mapReactField(values.warranty_react_source, 'warranty', warrantyBlocksRaw, values.warranty_react_scope === 'section' ? 'section' : 'slot');
    if (values.pros?.length) metadata.pros = values.pros.filter((p: string) => p.trim());
    if (values.cons?.length) metadata.cons = values.cons.filter((c: string) => c.trim());
    if (values.faq?.length) {
      metadata.faq = values.faq
        .filter((f: any) => f.question?.trim() && f.answer?.trim())
        .map((f: any) => ({ question: f.question.trim(), answer: f.answer.trim() }));
    }
    if (values.meta_title?.trim()) metadata.meta_title = values.meta_title.trim();
    if (values.meta_description?.trim()) metadata.meta_description = values.meta_description.trim();
    if (values.authenticity_guarantee !== undefined) metadata.authenticity_guarantee = values.authenticity_guarantee;
    const rawMetadata = (values as any).metadata as Record<string, unknown> | undefined;
    if (rawMetadata?.videos) {
      metadata.videos = rawMetadata.videos;
    }
    // ── metadata.badge — build from the form's badge_* fields ──
    const badgeMode = values.badge_mode || 'none';
    if (badgeMode === 'manual') {
      metadata.badge = {
        mode: 'manual',
        manual: {
          key: values.badge_manual_key || 'custom',
          label: (values.badge_manual_label || '').trim(),
          color: (values.badge_manual_color || '').trim(),
        },
      };
    } else {
      metadata.badge = { mode: badgeMode };
    }
    // Build metadata.attribute_map from product_options (attribute-backed options)
    // Format: { "<option title>": { attribute_id, option_title, display_type, values: { "<label>": { id, hex } } } }
    const attributeMap: Record<string, any> = {};
    for (const opt of productOptions) {
      if (!opt.attribute_id || !opt.title) continue;
      const labels = (opt.values_text || '').split(/[,،]/).map(v => v.trim()).filter(Boolean);
      const valuesMap: Record<string, any> = {};
      for (const label of labels) {
        valuesMap[label] = { id: '', hex: '' }; // id/hex resolved on load from attribute values
      }
      attributeMap[opt.title] = {
        attribute_id: opt.attribute_id,
        option_title: opt.title,
        display_type: opt.display_type || 'text',
        values: valuesMap,
      };
    }
    if (Object.keys(attributeMap).length > 0) {
      metadata.attribute_map = attributeMap;
    } else {
      delete metadata.attribute_map;
    }

    // ── G59-B3: a cost-managed target must not lose its engine price on save ──
    // The manual price input is locked in the UI, but the FORM still holds the
    // value it was loaded with (e.g. 85,000 while «محاسبه قیمت» applied 98,000),
    // and the variant path deletes + re-creates variants — so the price MUST be
    // re-sent. Re-send the ENGINE's own computed list price (idempotent: writing
    // the same value can never drift). Targets in `manual` mode and failures are
    // left exactly as before.
    if (isEditMode && id) {
      try {
        const pricingView = await getProductPricing(id);
        const autoPriceFor = (variantId: string): string | null => {
          const v = pricingView.variants.find((x) => x.variant_id === variantId);
          if (!v || v.cost?.pricing_mode !== 'auto') return null;
          return v.computed?.listToman == null ? null : String(v.computed.listToman);
        };
        if (!hasVariants) {
          if ((pricingView.product_level_cost?.pricing_mode ?? null) === 'auto') {
            const liveIds = pricingView.variants.map((v) => v.variant_id);
            const target = liveIds.length === 1 ? autoPriceFor(liveIds[0]) : null;
            if (target) values.price_toman = target;
          }
        } else if (
          Array.isArray(values.variant_rows) &&
          values.variant_rows.length === pricingView.variants.length
        ) {
          // rows map 1:1 onto the live variants in edit mode (same build order)
          values.variant_rows.forEach((row: any, idx: number) => {
            const target = autoPriceFor(pricingView.variants[idx].variant_id);
            if (target) row.price_toman = target;
          });
        }
      } catch (e: any) {
        // Best effort only — never block or change the save on this pre-pass.
        console.warn('[cost-pricing] price pre-pass skipped', e?.message || e);
      }
    }

    const basePayload: Record<string, any> = {
      title: values.title,
      subtitle: values.subtitle || undefined,
      description: descriptionForPayload,
      handle: values.handle,
      thumbnail: values.thumbnail || undefined,
      status: values.status,
      images: (values.images || []).map((url: string) => ({ url })),
      metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
    };

      let productId: string;

      if (isEditMode && id) {
        if (hasVariants) {
          basePayload.options = normalizedOptions;
          const updatedProduct = await updateProduct(id, basePayload as CreateOrUpdateProductPayload);
          productId = updatedProduct.id;

          const currentProductRes = await adminApiFetch<{ product: MedusaProduct }>(
            `/admin/products/${productId}`,
            { params: { fields: '*variants,*options,*options.values' } }
          );
          const currentVariants = currentProductRes.product?.variants || [];
          if (currentVariants.length > 0) await deleteExistingVariants(productId, currentVariants);

          const { variants: newVariants } = buildVariableProductPayload(productOptions, variantRows);
          for (const v of newVariants) {
            await adminApiFetch(`/admin/products/${productId}/variants`, {
              method: 'POST',
              body: JSON.stringify(v),
            }).catch((e) => { console.warn('[CreateVariant failed]', v.title, e); throw e; });
          }
          for (const row of variantRows) {
            if (row.manage_inventory && row.sku?.trim())
              await handleSetStock(row.sku.trim(), row.inventory_quantity);
          }

          // ── C4: UNCONDITIONAL re-key after variant recreation ──
          // Variant recreation assigns NEW ids on every UI save. Re-key both
          // product.metadata.sale_percents keys and sale price_list titles
          // ("sale:<old>" → "sale:<new>") so the discounts survive and the
          // STEP-4 gate (which may skip the write) never orphans them.
          // The oldToNew map is hoisted so STEP-4 can translate the DELETE
          // variant id to its CURRENT (post-rekey) id (Bug B Defect 1).
          try {
            const afterRes = await adminApiFetch<{ product: MedusaProduct }>(
              `/admin/products/${productId}`,
              { params: { fields: '*variants,*options,*options.values' } }
            );
            const afterVariants = afterRes.product?.variants || [];
            rekeyOldToNew = buildOldToNew(currentVariants, afterVariants);
            if (Object.keys(rekeyOldToNew).length > 0) {
              await rekeySalePrices(productId, rekeyOldToNew);
            }
          } catch (e: any) {
            // Non-fatal by design: the STEP-4 sale write still runs; orphaned
            // rows are pruned on the next successful save.
            console.warn('[sale-prices rekey failed]', e?.message || e);
          }
          // G59-B2 (E-2) — rekey cost rows with the SAME old→new variant map.
          // NON-BLOCKING: a failure must NEVER fail or interrupt the product save.
          try {
            if (Object.keys(rekeyOldToNew).length > 0) {
              await rekeyPricing(productId, rekeyOldToNew);
              // G59-B3: variant ids changed -> the form must re-read pricing_mode.
              bumpPricingStateVersion();
            }
          } catch (e2: any) {
            console.warn('[product-pricing rekey failed]', e2?.message || e2);
            pushPricingNotice(
              'جابه‌جایی ردیف‌های هزینه در «محاسبه قیمت» انجام نشد؛ پس از ذخیره بررسی کنید.',
              'error'
            );
          }
        } else {
          const existingProduct = await adminApiFetch<{ product: MedusaProduct }>(
            `/admin/products/${id}`,
            { params: { fields: '*options,*variants' } }
          );
          const existingOptions = existingProduct.product?.options || [];
          const existingVariants = existingProduct.product?.variants || [];
          if (existingOptions.length > 0) {
            const nonDefaultOptions = existingOptions.filter((o: any) => o.title !== 'نوع');
            const extraVariants = existingVariants.filter((_: any, i: number) => i > 0);
            await deleteExistingVariants(id, extraVariants);
            await deleteExistingOptions(id, nonDefaultOptions);
          }
          delete basePayload.options;
          delete basePayload.variants;
          const updatedProduct = await updateProduct(id, basePayload as CreateOrUpdateProductPayload);
          productId = updatedProduct.id;

          const refreshed = await adminApiFetch<{ product: MedusaProduct }>(
            `/admin/products/${productId}`,
            { params: { fields: '*variants' } }
          );
          const mainVariant = refreshed.product?.variants?.[0];
          if (mainVariant) {
            const rialPrice = tomanToRial(values.price_toman || '0');
            const updatePayload: Record<string, any> = {
              manage_inventory: values.manage_inventory ?? true,
              allow_backorder: values.allow_backorder ?? false,
              sku: values.sku?.trim() || mainVariant.sku || undefined,
            };
            if (rialPrice > 0) {
              updatePayload.prices = [{ currency_code: 'irr', amount: rialPrice, region_id: REGION_IRR_ID }];
            }
            if (values.manage_inventory) {
              const inventoryQuantity = normalizeInventoryQuantity(true, values.inventory_quantity);
              if (inventoryQuantity !== undefined) {
                updatePayload.inventory_quantity = inventoryQuantity;
              }
            }
            await adminApiFetch(`/admin/products/${productId}/variants/${mainVariant.id}`, {
              method: 'POST',
              body: JSON.stringify(updatePayload),
            });
            const skuToUse = values.sku?.trim() || mainVariant.sku;
            if (values.manage_inventory && skuToUse) {
              await handleSetStock(skuToUse, values.manage_inventory ? values.inventory_quantity : undefined);
            }
          }
        }

        // ✅ آپدیت دسته‌بندی‌ها - همیشه اجرا میشه (حتی برای پاک کردن)
        await updateProductCategories(productId!, category_ids, metadata);

      } else {
        // ─── حالت ایجاد محصول جدید ───
        if (hasVariants) {
          const { options: opts, variants: vars } = buildVariableProductPayload(productOptions, variantRows);
          basePayload.options = opts;
          basePayload.variants = vars;
          if (category_ids.length > 0) {
            basePayload.categories = category_ids.map((catId) => ({ id: catId }));
          }
          const saved = await createProduct(basePayload as CreateOrUpdateProductPayload);
          productId = saved.id;
          createdProductIdRef.current = saved.id;
          for (const row of variantRows) {
            if (row.manage_inventory && row.sku?.trim())
              await handleSetStock(row.sku.trim(), row.inventory_quantity);
          }
        } else {
          const { options: opts, variants: vars } = buildSimpleProductPayload(values, {
            rialOf: tomanToRial,
            regionId: REGION_IRR_ID,
          });
          basePayload.options = opts;
          basePayload.variants = vars;
          if (category_ids.length > 0) {
            basePayload.categories = category_ids.map((catId) => ({ id: catId }));
          }
          const saved = await createProduct(basePayload as CreateOrUpdateProductPayload);
          productId = saved.id;
          createdProductIdRef.current = saved.id;
          // G61-S4c-B2e-8j — quick modal: same post-create category push as the
          // edit page (updateProductCategories) — idempotent, guarantees the
          // storefront breadcrumb/badge always sees the chosen categories.
          if (quick && category_ids.length > 0) {
            await updateProductCategories(productId, category_ids);
          }
          // G61-S4c-B2e-7 — post-create pricing persist (quick Tab 2): while the
          // modal was open there was no id, so the cost row sat in the quick draft
          // slot. Now that the product exists, persist it with the SAME lib
          // functions as the edit page (putProductPricing + applyPricing) so the
          // edit page opens with IDENTICAL cost values and the same engine summary.
          if (quick) {
            const row = takeQuickPricingDraft();
            if (row) {
              try {
                const putRes = await putProductPricing(productId, toPutRows([row]));
                bumpPricingStateVersion();
                if (row.pricing_mode !== 'manual') {
                  const vid = putRes.view?.variants?.[0]?.variant_id;
                  await applyPricing(productId, {
                    dryRun: false,
                    windows: vid
                      ? [{
                          variant_id: vid,
                          starts_at: dateFieldToIso(row.sale_starts_at || '', false),
                          ends_at: dateFieldToIso(row.sale_ends_at || '', true),
                        }]
                      : [],
                  });
                }
              } catch (e: any) {
                console.warn('[quick-pricing post-create failed]', e?.message || e);
                pushPricingNotice(
                  'محاسبهٔ قیمت پس از ساخت محصول اعمال نشد؛ در صفحهٔ ویرایش بررسی کنید.',
                  'error'
                );
              }
            }
          }
          const manageInventory = values.manage_inventory ?? true;
          if (manageInventory) {
            const refreshed = await adminApiFetch<{ product: MedusaProduct }>(
              `/admin/products/${productId}`,
              { params: { fields: '*variants' } }
            );
            const mainVariant = refreshed.product?.variants?.[0];
            const skuToUse = values.sku?.trim() || mainVariant?.sku;
            const inventoryQuantity = normalizeInventoryQuantity(true, values.inventory_quantity);
            if (skuToUse) {
              await handleSetStock(skuToUse, inventoryQuantity !== undefined ? String(inventoryQuantity) : undefined);
            }
            if (mainVariant) {
              const updatePayload: Record<string, any> = { manage_inventory: true, allow_backorder: values.allow_backorder ?? false };
              if (inventoryQuantity !== undefined) {
                updatePayload.inventory_quantity = inventoryQuantity;
              }
              await adminApiFetch(`/admin/products/${productId}/variants/${mainVariant.id}`, {
                method: 'POST',
                body: JSON.stringify(updatePayload),
              }).catch(() => {});
            }
          }
        }
      }

      // ── Attribute Link Sync (M2M) ──
      // For each attribute-backed option used in the product, link it to the product.
      const usedAttrIds = new Set<string>();
      for (const opt of productOptions) {
        if (opt.attribute_id) usedAttrIds.add(opt.attribute_id);
      }
      for (const attrId of usedAttrIds) {
        try {
          await linkAttributeToProduct(attrId, [productId!]);
        } catch (e: any) {
          console.warn('[LinkAttribute] failed', attrId, e?.message || e);
        }
      }

      // ── STEP 4: STATE DIFF with fresh variant IDs ──
      // Variants may have just been deleted+recreated (edit variable) or
      // created for the first time (create). Resolve the CURRENT product's
      // live variant IDs once and use them for every sale write, so stale or
      // pre-creation IDs are never used (C5.1 create-flow fix).
      const saleWarnings: string[] = [];
      let resolvedFormSaleState: SaleStateMap = {}
      let saleStateProduct: MedusaProduct | null = null
      try {
        const freshProductRes = await adminApiFetch<{ product: MedusaProduct }>(
          `/admin/products/${productId}`,
          { params: { fields: '*variants' } }
        )
        saleStateProduct = freshProductRes.product || null
      } catch (e: any) {
        console.error('[sale-prices] Failed to re-fetch fresh variants:', e?.message || e)
        // Fallback: use the in-memory product state (edit mode only; create has none)
        saleStateProduct = isEditMode ? product : null
      }

      const freshVariants = saleStateProduct?.variants || []
      // Bug B Defect 1: the fresh (post-recreation) variant id set, so a
      // translated DELETE id can be validated before firing.
      const freshVariantIdSet = new Set(freshVariants.map((v) => v.id))

      if (hasVariants && saleStateProduct) {
        // Guard against duplicate variant titles
        const titleCounts = new Map<string, number>()
        for (const v of freshVariants) {
          titleCounts.set(v.title, (titleCounts.get(v.title) || 0) + 1)
        }
        const duplicateTitles = [...titleCounts.entries()].filter(([_, c]) => c > 1).map(([t]) => t)
        if (duplicateTitles.length > 0) {
          console.error(
            '[sale-prices] DUPLICATE VARIANT TITLES DETECTED, skipping ' +
            'sale-price sync for affected variants to avoid cross-assignment:',
            duplicateTitles
          )
        }

        // Build title → new variant_id mapping (skip duplicates)
        titleToId = new Map<string, string>()
        for (const v of freshVariants) {
          if (!duplicateTitles.includes(v.title)) {
            titleToId.set(v.title, v.id)
          }
        }

        // Re-derive formSaleState using fresh variant IDs via title matching
        const rows = values.variant_rows || []
        for (const row of rows) {
          const rowTitle = row.title
          if (!rowTitle || duplicateTitles.includes(rowTitle)) continue
          const newVariantId = titleToId.get(rowTitle)
          if (!newVariantId) {
            console.warn(`[sale-prices] WARNING: no live variant found for title "${rowTitle}", skipping`)
            continue
          }
          const enabled = !!(row as any).sale_enabled
          const entry = makeSaleEntry(
            enabled,
            (row as any).sale_price_toman,
            (row as any).sale_percent,
            (row as any).sale_starts_at,
            (row as any).sale_ends_at,
            rowTitle,
            saleWarnings
          );
          if (!entry) continue; // invalid sale for this variant — skip row
          resolvedFormSaleState[newVariantId] = { ...entry, variant_id: newVariantId }
        }
      } else if (!hasVariants && saleStateProduct) {
        // Simple product: use the freshly-resolved product so its variant id
        // is the real, live one (also on create, where `product` is still null).
        resolvedFormSaleState = buildFormSaleState(values, productType, saleStateProduct, saleWarnings)
      }

      // B8: surface any sale rows skipped due to invalid dates as visible warnings.
      for (const w of saleWarnings) {
        console.warn('[SaleWarning]', w);
        if (!errorMessage) setErrorMessage(w);
      }

      const serverSaleState = serverSaleStateRef.current
      const formSaleState = resolvedFormSaleState

      if (import.meta.env.DEV) {
        console.log('[SaleGate]', { serverSaleState, formSaleState })
      }

      // Collect all variant IDs touched by either state
      const allVariantIds = new Set([
        ...Object.keys(serverSaleState),
        ...Object.keys(formSaleState),
      ])

      // ── G59-B3 sale-gate guard ────────────────────────────────────────────
      // Cost-managed targets (pricing_mode === 'auto' for the product or its
      // variants in /admin/product-pricing) own their base + special prices via
      // the pricing engine + «محاسبه قیمت» Apply. The form's sale diff must
      // NEVER write/delete those — otherwise every product save would silently
      // deactivate a cost-managed sale.
      // FAIL-SAFE: if the pricing read throws, block ALL sale DELETEs for this
      // save (never delete on unknown state); creates/updates for rows the user
      // explicitly configured in the form may still run.
      let costManagedVariantIds = new Set<string>()
      let costManagedProductLevel = false
      let saleDeleteBlocked = false
      let saleGateManagedSkipped = 0
      try {
        const pricing = await getProductPricing(productId)
        for (const pv of pricing.variants) {
          if (pv.cost?.pricing_mode === 'auto') costManagedVariantIds.add(pv.variant_id)
        }
        if ((pricing.product_level_cost?.pricing_mode ?? null) === 'auto') {
          costManagedProductLevel = true
        }
      } catch (e: any) {
        console.warn(
          '[sale-gate guard] pricing fetch failed — blocking sale DELETEs for this save',
          e?.message || e
        )
        saleDeleteBlocked = true
      }
      const isCostManaged = (vId: string) =>
        costManagedVariantIds.has(vId) || costManagedProductLevel

      for (const variantId of allVariantIds) {
    saleStepActive = true
    const server = serverSaleState[variantId] || {
      variant_id: variantId,
      enabled: false,
      amount: null,
      percent: null,
      starts_at: null,
      ends_at: null,
    }
    const form = formSaleState[variantId] || {
      variant_id: variantId,
      enabled: false,
      amount: null,
      percent: null,
      starts_at: null,
      ends_at: null,
    }

        // G59-B3: cost-managed targets are fully excluded from the sale diff —
        // no POST, no DELETE, no sale_percents rewrite for them. Apply (from the
        // «محاسبه قیمت» tab) is the only writer of their prices.
        if (isCostManaged(variantId)) {
          saleGateManagedSkipped++
          if (import.meta.env.DEV) {
            console.log('[SaleGate] cost-managed skip', variantId)
          }
          continue
        }

        // Bug B Defect 2 (belt AND braces): if the form row's sale toggle is
        // OFF AND the server baseline had this variant ON, this variant MUST
        // take the DELETE branch — never POST — even if some upstream state
        // (resolvedFormSaleState) is stale and reports it as enabled. Also
        // clear its persisted percent so no stale value survives to be
        // re-keyed or to prefill the field on the next load.
        // NOTE: only force DELETE when the row is genuinely toggled OFF and
        // the server had it ON. A row that is ON in the form (or absent) must
        // never be forced to DELETE — that would suppress a legit POST.
        const rowForVariant = (values.variant_rows || []).find((r: any) => {
          const mapped = rekeyOldToNew[variantId] || variantId
          return r.title && (titleToId?.get(r.title) === mapped || r.title === (product?.variants || []).find((v: any) => v.id === mapped)?.title)
        })
        const toggleOff = !!(rowForVariant && !(rowForVariant as any).sale_enabled && server.enabled)

        if (toggleOff) {
          // Force DELETE branch; clear the persisted percent for this variant.
          const percents = { ...((product?.metadata as any)?.sale_percents || {}) }
          delete percents[variantId]
          delete percents[rekeyOldToNew[variantId] || variantId]
          try {
            await adminApiFetch(`/admin/products/${productId}`, {
              method: 'POST',
              body: JSON.stringify({ metadata: { ...((product?.metadata as any) || {}), sale_percents: percents } }),
            })
          } catch (e: any) {
            console.warn('[sale-prices] failed to clear sale_percents for toggled-off variant', variantId, e?.message || e)
          }
        }

        if (deepEqual(form, server) && !toggleOff) {
          if (import.meta.env.DEV) {
            console.log('[SaleGate] skip', variantId, ' — no change')
          }
          continue // STEP 4: no diff → skip
        }

        // Bug B Defect 1: translate the variant id through the rekey map so
        // the DELETE targets the row under its CURRENT (post-rekey) id.
        const deleteId = rekeyOldToNew[variantId] || variantId
        const decision = (toggleOff || !form.enabled) ? 'delete' : 'post'

        if (import.meta.env.DEV) {
          console.log('[SaleGate]', { variantId, deleteId, serverSaleState: server, formSaleState: form, decision, toggleOff })
        }

        if (decision === 'delete') {
          // G59-B3 fail-safe: never DELETE a sale when the cost-managed state is
          // unknown (pricing fetch failed above) — a stale/unknown state must not
          // erase a live price.
          if (saleDeleteBlocked) {
            console.warn(
              `[sale-gate] DELETE skipped for ${variantId} (unknown cost-managed state)`
            )
            continue
          }
          // Never fire a no-op DELETE silently: if the translated id is not a
          // live variant, log a clear warning and skip.
          if (freshVariantIdSet.size > 0 && !freshVariantIdSet.has(deleteId)) {
            console.warn(
              `[sale-prices] WARNING: skipping DELETE for non-live variant id ${deleteId} ` +
              `(translated from ${variantId}). No-op DELETE would be silent.`
            )
            continue
          }
          // C5.1: the backend now returns a typed deactivation result. A
          // missing price list (deactivated:false) while the server baseline
          // expected a live sale means the sale would silently resurrect on
          // the next load — surface it as a visible error instead.
          const result = await deleteSalePrice(deleteId, productId!)
          if (result?.deactivated === false && server.enabled) {
            throw new Error('غیرفعال‌سازی تخفیف در سرور تأیید نشد. لطفاً دوباره تلاش کنید.')
          }
        } else {
          try {
            // C3: send the form's typed percent (source of truth) so the
            // backend stores the exact value — never re-derives it from the
            // rounded price.
            await upsertSalePrice({
              variant_id: variantId,
              product_id: productId!,
              sale_amount_rial: form.amount!,
              sale_percent: form.percent ?? undefined,
              starts_at: form.starts_at || undefined,
              ends_at: form.ends_at || undefined,
              description: `Sale for ${values.title || productId}`,
            })
          } catch (e: any) {
            console.error('[SalePrice upsert failed]', variantId, e)
            throw new Error(`خطا در ذخیره تخفیف: ${e?.message || 'خطای نامشخص'}`)
          }
        }
      }

      // G59-B3: report how many targets the sale diff delegated to the
      // «محاسبه قیمت» tab (their base + special prices belong to the engine).
      if (saleGateManagedSkipped > 0) {
        console.info(
          `[sale-gate] ${saleGateManagedSkipped} cost-managed target(s) skipped — prices owned by «محاسبه قیمت»`
        )
      }
      saleStepActive = false

      // C5.1 create verification: confirm the configured sale state actually
      // persisted before reporting full success. Missing configured lists for
      // sale-enabled rows are a partial failure, not a silent no-op.
      if (!isEditMode && Object.keys(formSaleState).length > 0) {
        const verifyRes = await adminApiFetch<{ price_lists: any[] }>(
          `/admin/sale-prices?product_id=${productId}&_=${Date.now()}`,
          { cache: 'no-store' as any }
        );
        const verifyLists = verifyRes.price_lists || [];
        const verifyMap = new Map(
          verifyLists.map((pl: any) => [pl.title?.replace('sale:', ''), pl])
        );
        const missing = Object.keys(formSaleState).filter((vId) => {
          const form = formSaleState[vId];
          return form.enabled && !(verifyMap.get(vId)?.configured === true);
        });
        if (missing.length > 0) {
          throw new Error(
            'محصول ذخیره شد، اما ذخیره تخفیف تأیید نشد. لطفاً دوباره تلاش کنید.'
          );
        }
      }

      // ── Related Products persist (C5.3) ────────────────────────────────
      // Only after a stable product id exists and the related state finished
      // hydrating. Failure is a partial failure, never a silent drop.
      if (relatedReady) {
        relatedStepActive = true;
        try {
          const relMode: RelatedMode = (values as any)?.related_mode ?? relatedMode;
          const relSelected: string[] = (values as any)?.related_selected ?? relatedSelected;
          await saveRelatedProductsForProduct(productId, relMode, relSelected);
          relatedStepActive = false;
        } catch (e: any) {
          console.error('[related-products] save failed', e);
          throw new Error(
            'محصول ذخیره شد، اما ذخیره محصولات مرتبط ناموفق بود. لطفاً دوباره تلاش کنید.'
          );
        }
      }

      // ── Spec Values sync (phase 4) ──────────────────────────────────────
      // Golden rule: never PUT without the loaded baseline — that would wipe
      // the product's existing specs (data loss). Failure must NOT fail the
      // product save or the navigation.
      if (specValuesReady && specValuesDirty) {
        try {
          await saveProductSpecValues(productId, specValues);
        } catch (e: any) {
          console.error('[SpecValues save failed]', e?.message || e);
          setErrorMessage('محصول ذخیره شد، اما ذخیره‌ی مشخصات فنی ناموفق بود');
        }
      } else if (specValuesReady && !specValuesDirty) {
        console.log('[SpecValues] no changes — skip PUT (safe no-op)');
      } else {
        console.warn('spec values not loaded — skipping save to prevent data loss');
      }

      const productTitle = values.title || 'محصول';
      setSuccessMessage(`${productTitle} با موفقیت ${isEditMode ? 'ویرایش' : 'ایجاد'} شد.`);
      // G61-S4c-B2d-B2 — direct-render bridge (additive; the save logic above is
      // untouched): the bulk modal passes onSaved; the iframe bridge is gone.
      onSaved?.(productId, isEditMode ? 'edit' : 'create');
      // FIX D: Refetch from server so the form re-hydrates with server truth
      if (isEditMode && id) {
        try {
          const [freshProduct] = await Promise.all([
            getProductById(id),
            (async () => {
              const res = await getSalePriceLists(id);
              const lists = res.price_lists || [];
              setSalePriceLists(lists);
              // STEP 5: refresh baseline from server response
              serverSaleStateRef.current = buildServerSaleState(lists);
            })(),
          ]);
          setProduct(freshProduct);
          setFormVersion(v => v + 1);
        } catch (e) {
          console.warn('[Refetch after save failed]', e);
        }
      }
      // G61-S4c-B2d-B2 — direct render: in embedded mode we must NOT navigate away
      // (the parent table handles the update); G61-S4c-B2e-3 quick mode likewise.
      if (!embedded && !quick) {
        setTimeout(() => { navigate(`/products/${productId}`); }, 900);
      }
    } catch (err) {
      // B9: log full stack; never surface raw exception text to the user.
      console.error('[Product Save Error]', err);
      if (err instanceof Error && err.stack) console.error(err.stack);
      const errorMsg = err instanceof Error ? err.message : '';
      const persianError = errorMsg.includes('Product options are not provided')
        ? 'خطا در ساخت گزینه‌های محصول. لطفاً مطمئن شوید گزینه‌ها به درستی تعریف شده‌اند.'
        : errorMsg.includes('not found')
        ? 'محصول مورد نظر یافت نشد.'
        : errorMsg.includes('Invalid time value')
        ? 'تاریخ تخفیف نامعتبر است. لطفاً تاریخ‌ها را بررسی کنید.'
        : errorMsg || (isEditMode ? 'خطا در ویرایش محصول.' : 'خطا در ایجاد محصول.');
      // C5 partial failure: on CREATE the product may already exist while the
      // sale or related-products writes failed. Never silently report full
      // success, never re-create the product on retry — navigate to the edit
      // page where the id is stable and the user can retry in a recoverable
      // state. Related write failures take precedence (they run after sales).
      if (!isEditMode && createdProductIdRef.current && (saleStepActive || relatedStepActive)) {
        const createdId = createdProductIdRef.current;
        createdProductIdRef.current = null;
        if (embedded || quick) {
          // B2 — direct render: no router redirect. The modal switches to the
          // created product (stable id, recoverable state) and the same Persian
          // error is shown inside the page instead of the route state.
          const partialMsg = relatedStepActive
            ? 'محصول ذخیره شد، اما ذخیره محصولات مرتبط ناموفق بود. لطفاً دوباره تلاش کنید.'
            : 'محصول ذخیره شد، اما به‌روزرسانی تخفیف ناموفق بود. لطفاً دوباره تلاش کنید.';
          setErrorMessage(partialMsg);
          // G61-S4c-B2e-8g — never silent: the quick modal surfaces a red toast.
          if (quick) onSubmitError?.(partialMsg);
          onSaved?.(createdId, 'create');
          return;
        }
        navigate(`/products/${createdId}/edit`, {
          state: {
            partialError: relatedStepActive
              ? 'محصول ذخیره شد، اما ذخیره محصولات مرتبط ناموفق بود. لطفاً دوباره تلاش کنید.'
              : 'محصول ذخیره شد، اما به‌روزرسانی تخفیف ناموفق بود. لطفاً دوباره تلاش کنید.',
          },
          replace: true,
        });
        return;
      }
      setErrorMessage(persianError);
      // G61-S4c-B2e-8g — never silent: a created-product save failure must reach
      // the quick modal as a red toast (the inline banner alone was invisible
      // inside the modal's scroll region).
      if (quick) onSubmitError?.(persianError);
      // G36-D — surface a SAVE-path compile failure with its line/column INLINE
      // under the field's «کد» editor (the 400 body carries compileError).
      const ce = (err as any)?.compileError;
      if (ce && typeof ce.line === 'number') {
        const status: TsxCompileStatus = {
          state: 'error',
          message: errorMsg || 'کامپایل کد ناموفق بود.',
          line: ce.line,
          column: typeof ce.column === 'number' ? ce.column : null,
        };
        const nextStatus: { description?: TsxCompileStatus; warranty?: TsxCompileStatus } = {};
        if ((values.description_react_source || '').trim()) nextStatus.description = status;
        if ((values.warranty_react_source || '').trim()) nextStatus.warranty = status;
        setReactCompileStatus(nextStatus);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // B2: Wait for ALL data (product + sale price lists) before rendering the form
  const isReady = !isEditMode || (!!product && salePriceListsLoaded)

  if (isEditMode && !isReady) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="flex items-center gap-2 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span className="text-sm">در حال دریافت اطلاعات محصول...</span>
        </div>
      </div>
    );
  }

  if (isEditMode && isReady && !product) {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl p-8 card-shadow text-center">
          <h2 className="text-lg font-bold text-slate-800 mb-2">محصول یافت نشد</h2>
          <p className="text-sm text-slate-500 mb-5">{errorMessage || 'امکان دریافت اطلاعات وجود ندارد.'}</p>
          <Link to="/products" className="inline-flex px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700">
            بازگشت به محصولات
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* B2 — the modal has its own header; hide the breadcrumb when embedded */}
      {!embedded && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Link to="/products" className="hover:text-slate-700">محصولات</Link>
          <ArrowRight className="w-3.5 h-3.5" />
          <span className="text-slate-800 font-medium">{isEditMode ? 'ویرایش محصول' : 'محصول جدید'}</span>
        </div>
      )}
      {/* G60-C 2b — the page title + save/cancel actions now live in the sticky page
          header bar rendered by ProductForm; the duplicate PageHeader was removed. */}
      {successMessage && (
        <div className="flex items-center gap-3 px-4 py-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-700 text-sm">
          <div className="w-5 h-5 bg-emerald-500 rounded-full flex items-center justify-center flex-shrink-0">
            <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          {successMessage}
        </div>
      )}
      {errorMessage && (
        <div className="flex items-center gap-3 px-4 py-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 text-sm">
          <div className="w-5 h-5 bg-rose-500 rounded-full flex items-center justify-center flex-shrink-0">
            <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          {errorMessage}
        </div>
      )}
{/* Related Products are managed inside the ProductForm «محصولات مرتبط» tab.
          NewProductPage loads the server state (relatedInitial) and persists it
          after a stable product id exists. */}
      <ProductForm
        embedded={embedded}
        quick={quick}
        compact={compact}
        compactPanel={compactPanel}
        formRef={compactFormRef}
        getValuesRef={compactValuesRef}
        resetRef={compactResetRef}
        onErrorPanels={onErrorPanels}
        onValidationError={onValidationError}
        key={isEditMode ? `${product?.id}-v${formVersion}` : 'create-product'}
        defaultValues={(initialValues ? { ...(defaultValues || {}), ...initialValues } : defaultValues) as any}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        mode={isEditMode ? 'edit' : 'create'}
        productId={isEditMode ? id : undefined}
        variants={variants}
        specValues={specValues}
        onSpecValuesChange={handleSpecValuesChange}
        relatedInitial={
          relatedReady
            ? { mode: relatedMode, selected: relatedSelected, meta: [...relatedMeta.entries()] }
            : undefined
        }
        descriptionReactCompileStatus={reactCompileStatus?.description}
        warrantyReactCompileStatus={reactCompileStatus?.warranty}
      />
    </div>
  );
}