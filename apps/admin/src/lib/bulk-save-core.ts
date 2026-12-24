/**
 * G61-S4c-B2e-9a — PURE bulk save/validate core for «ویرایش گروهی محصولات».
 *
 * The false validator error had three causes, all fixed here by TYPE
 * NORMALIZATION (never by removing validation):
 *   1. The sparse product payload (only dirty fields) omitted `title`, but the
 *      backend BulkProductRowSchema REQUIRES it — so a status/category/brand/
 *      meta-only edit 400'd the whole chunk with the generic «دادهٔ محصول گروهی
 *      نامعتبر است» (see buildProductPayload in bulk-table-core.ts).
 *   2. Cost fields could arrive as strings (e.g. rounding typed as text) while
 *      the backend schema wants numbers → 400.
 *   3. The brand patch carried the brand ID while the payload builder looked it
 *      up by NAME → the brand edit silently vanished.
 *
 * Every value first passes through sanitizeForJson (G61-S4c-B2e-8g) so no DOM
 * node / synthetic Event can ever reach the payload. The save payload for
 * categories uses the 8j-confirmed format `categories:[{id}]` (the same shape
 * updateProductCategories sends to POST /admin/products/:id).
 *
 * Zero @/ aliases → unit-testable with plain tsc (same toolchain as
 * bulk-table-core).
 */
import { sanitizeForJson } from '../components/products/bulk/quick-product-core';
import {
  effectiveCost,
  ROUNDING_STEPS,
  type BulkFieldKey,
  type BulkPatch,
  type BulkProductView,
} from './bulk-table-core';

export interface BulkRowDeps {
  brands: Array<{ id: string; name: string }>;
  categories: Array<{ id: string; name: string }>;
  suppliers: Array<{ id: string; name: string }>;
  brandByName: Map<string, { id: string; name: string; logo_url: string | null } | undefined>;
  fieldLabel: (key: string) => string;
}

export interface BulkFieldError {
  field: string;
  message: string;
}

export interface BulkRowDiffEntry {
  field: string;
  label: string;
  prev: unknown;
  next: unknown;
}

/** Cost keys the backend schema types as numbers (z.number().nonnegative()). */
export const BULK_NUMERIC_KEYS: ReadonlyArray<BulkFieldKey> = [
  'supplier_cost_toman', 'shipping_cost_toman', 'profit_percent',
  'profit_fixed_toman', 'special_profit_percent', 'special_profit_fixed_toman', 'rounding',
];

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Persian/Arabic/English digits + separators → number, or null. */
export function toNum(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string') {
    let s = raw.trim();
    if (!s) return null;
    s = s.replace(/[۰-۹]/g, (ch) => String(FA_DIGITS.indexOf(ch)));
    s = s.replace(/[٠-٩]/g, (ch) => String(AR_DIGITS.indexOf(ch)));
    s = s.replace(/[٬،,. \u200c\u200f]/g, '');
    if (!/^\d+$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** sanitizeForJson → type normalization for ONE field value. */
export function normalizeBulkValue(key: string, value: unknown): unknown {
  const v = sanitizeForJson(value);
  if (BULK_NUMERIC_KEYS.includes(key as BulkFieldKey)) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return v;
    if (typeof v === 'string') {
      const n = toNum(v);
      return n !== null ? n : v; // valid string → number; invalid stays for validation
    }
    return v;
  }
  if (key === 'brand_id' || key === 'supplier_id') {
    if (v === null || v === undefined || v === '') return null;
    return String(v);
  }
  if (key === 'category_ids') {
    if (!Array.isArray(v)) return [];
    return v.map((x) => String(x)).filter((x) => x.length > 0);
  }
  return v;
}

/** sanitize + normalize every key of a dirty patch. */
export function normalizeBulkPatch(patch: BulkPatch): BulkPatch {
  const out: BulkPatch = {};
  for (const k of Object.keys(patch)) {
    const v = normalizeBulkValue(k, patch[k as BulkFieldKey]);
    if (v === undefined) continue;
    out[k as BulkFieldKey] = v;
  }
  return out;
}

/** Current effective value of a field (row first — no patch) for the diff. */
export function readRowValue(row: BulkProductView, key: BulkFieldKey): unknown {
  const cost = effectiveCost(row);
  switch (key) {
    case 'title': return row.title ?? '';
    case 'status': return row.status ?? '';
    case 'brand_id': {
      const name = typeof row.content?.brand_name === 'string' ? row.content.brand_name : '';
      return name || '';
    }
    case 'supplier_id': return row.supplier?.id ?? null;
    case 'category_ids': return row.categories.map((c) => c.id);
    case 'short_description': return (row.content?.short_description as string) ?? '';
    case 'meta_title': return row.seo?.meta_title ?? '';
    case 'meta_description': return row.seo?.meta_description ?? '';
    case 'pricing_mode': return cost?.pricing_mode ?? 'auto';
    case 'sale_enabled': return cost?.sale_enabled === true;
    case 'rounding': return cost?.rounding ?? 1000;
    default: {
      const v = (cost as unknown as Record<string, unknown> | null)?.[key];
      return typeof v === 'number' ? v : null;
    }
  }
}

/**
 * Validate the normalized patch of ONE row. Returns precise per-field Persian
 * errors (never a generic «خطا») plus the sanitized+normalized patch.
 */
export function validateBulkRow(
  row: BulkProductView,
  patch: BulkPatch,
  deps: BulkRowDeps
): { errors: BulkFieldError[]; normalized: BulkPatch } {
  const normalized = normalizeBulkPatch(patch);
  const errors: BulkFieldError[] = [];
  const label = deps.fieldLabel;

  if ('status' in normalized) {
    const s = normalized.status;
    if (typeof s !== 'string' || !(['draft', 'proposed', 'published', 'rejected', 'archived'] as const).includes(s as never)) {
      errors.push({ field: 'status', message: `وضعیت «${String(s)}» نامعتبر است (پیش‌نویس/منتشرشده/بایگانی).` });
    }
  }
  if ('brand_id' in normalized) {
    const id = normalized.brand_id;
    if (id !== null && typeof id === 'string') {
      const hit = deps.brandByName.get(id) ?? deps.brands.find((b) => b.id === id || b.name === id);
      if (!hit) errors.push({ field: 'brand_id', message: `برند «${id}» یافت نشد.` });
    }
  }
  if ('supplier_id' in normalized) {
    const id = normalized.supplier_id;
    if (id !== null && typeof id === 'string') {
      const hit = deps.suppliers.find((s) => s.id === id);
      if (!hit) errors.push({ field: 'supplier_id', message: `تامین‌کننده «${id}» یافت نشد.` });
    }
  }
  if ('category_ids' in normalized) {
    const ids = Array.isArray(normalized.category_ids) ? (normalized.category_ids as string[]) : [];
    for (const id of ids) {
      const hit = deps.categories.find((c) => c.id === id);
      if (!hit) errors.push({ field: 'category_ids', message: `دسته «${id}» یافت نشد.` });
    }
  }
  if ('title' in normalized && typeof normalized.title === 'string' && normalized.title.trim() === '') {
    errors.push({ field: 'title', message: 'عنوان نمی‌تواند خالی باشد.' });
  }
  for (const k of BULK_NUMERIC_KEYS) {
    if (!(k in normalized)) continue;
    const v = normalized[k as BulkFieldKey];
    if (k === 'rounding') {
      const n = toNum(v);
      if (n === null || !(ROUNDING_STEPS as readonly number[]).includes(n)) {
        errors.push({
          field: k,
          message: `گام رند کردن «${String(v)}» نامعتبر است (۰، ۱۰۰، ۵۰۰، ۱٬۰۰۰، ۵٬۰۰۰ یا ۱۰٬۰۰۰).`,
        });
      }
    } else if (v !== null && v !== undefined && v !== '') {
      const n = toNum(v);
      if (n === null || n < 0) {
        errors.push({ field: k, message: `مقدار «${String(v)}» برای ${label(k)} عدد نامعتبر است.` });
      }
    }
  }
  return { errors, normalized };
}

/** The save payload for POST /admin/products/:id — 8j format (categories:[{id}]). */
export interface ProductUpdatePayload {
  title?: string;
  status?: string;
  categories?: Array<{ id: string }>;
  metadata?: Record<string, unknown>;
}

/** Build the single-product update payload. Only patched fields are included
 *  (a dirty row that touches no product field → null → nothing is sent). */
export function buildProductUpdatePayload(
  row: BulkProductView,
  patch: BulkPatch,
  deps: BulkRowDeps
): ProductUpdatePayload | null {
  const { normalized } = validateBulkRow(row, patch, deps);
  const out: ProductUpdatePayload = {};
  if ('title' in normalized && typeof normalized.title === 'string' && normalized.title.trim()) {
    out.title = normalized.title.trim();
  }
  if ('status' in normalized && typeof normalized.status === 'string') out.status = normalized.status;
  if ('category_ids' in normalized) {
    const ids = Array.isArray(normalized.category_ids) ? (normalized.category_ids as string[]) : [];
    out.categories = ids.map((id) => ({ id }));
  }
  const meta: Record<string, unknown> = {};
  if ('brand_id' in normalized && typeof normalized.brand_id === 'string' && normalized.brand_id) {
    const brand =
      deps.brandByName.get(normalized.brand_id) ?? deps.brands.find((b) => b.id === normalized.brand_id);
    if (brand) {
      meta.brand = brand.name;
      meta.brand_name = brand.name;
      meta.brand_logo_url = (brand as { logo_url?: string | null }).logo_url ?? '';
    }
  }
  for (const k of ['short_description', 'meta_title', 'meta_description'] as const) {
    if (k in normalized && typeof normalized[k] === 'string') meta[k] = normalized[k];
  }
  if (Object.keys(meta).length > 0) out.metadata = meta;
  return Object.keys(out).length > 0 ? out : null;
}

/** Per-field diff (row ← field: previous → new) for the «بررسی» panel. */
export function buildBulkRowDiff(
  row: BulkProductView,
  patch: BulkPatch,
  deps: BulkRowDeps
): BulkRowDiffEntry[] {
  const { normalized } = validateBulkRow(row, patch, deps);
  const out: BulkRowDiffEntry[] = [];
  for (const k of Object.keys(normalized)) {
    const key = k as BulkFieldKey;
    out.push({ field: key, label: deps.fieldLabel(key), prev: readRowValue(row, key), next: normalized[key] });
  }
  return out;
}

/** «ردیف X — فیلد Y: دلیل» — the precise Persian error shape (row is 1-based). */
export function formatBulkRowError(rowIndex: number, fieldLabel: string, reason: string): string {
  return `ردیف ${rowIndex + 1} — فیلد ${fieldLabel}: ${reason}`;
}