/**
 * G61-S4a — Bulk table cells: plain-text display + ONE mounted editor for the
 * active cell (performance rule #8). Also the shared cell-value logic used by
 * the table and the 360px card view.
 */
import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { toJalaliDisplay } from '@/lib/jalali';
import { formatToman, toPersianDigits } from '@/lib/format';
import {
  effectiveCost,
  FA_PRICING_MODE,
  FA_STATUS,
  isEditableStatus,
  lockInfo,
  parseTomanInput,
  type BulkFieldKey,
  type BulkPatch,
  type BulkProductView,
  type BulkVariantPricingView,
} from '@/lib/bulk-table';
import type { TableColumnDef } from './bulk-presets';
import { resolveStockStatus } from './bulk-edit';

export interface BrandRow {
  id: string;
  name: string;
  logo_url: string | null;
}
export interface CategoryRow {
  id: string;
  name: string;
  handle: string;
}
export interface SupplierRow {
  id: string;
  name: string;
}

export interface CellValue {
  text: string;
  tone: 'default' | 'muted' | 'amber' | 'rose' | 'emerald' | 'badge';
  /** e.g. the manual-price note (change #5). */
  note?: string;
}

export const MANUAL_PRICE_NOTE = 'قیمت دستی؛ با ذخیرهٔ گروهی تغییر نمی‌کند';

/** VALUE from the patch when edited else the row's current value. */
function patched<T>(patch: BulkPatch | undefined, key: string, current: T): T {
  return patch && key in patch ? (patch[key as BulkFieldKey] as T) : current;
}

/** current brand of a row (metadata brand_name). */
export function rowBrandId(row: BulkProductView, patch: BulkPatch | undefined): string | null {
  const patchedId = patch?.brand_id;
  if (typeof patchedId === 'string' && patchedId) return patchedId;
  const name = typeof row.content?.brand_name === 'string' ? row.content.brand_name : '';
  return name && name.length > 0 ? name : null; // matched to a brand by name in the page
}

export function rowSupplierId(row: BulkProductView, patch: BulkPatch | undefined): string | null {
  const patched = patch?.supplier_id;
  if (typeof patched === 'string' || patched === null) return patched;
  return row.supplier?.id ?? null;
}

function costNum(row: BulkProductView, patch: BulkPatch | undefined, key: string): number | null {
  const cost = effectiveCost(row);
  const current = cost ? (cost as unknown as Record<string, unknown>)[key] : null;
  const v = patched<unknown>(patch, key, current);
  return typeof v === 'number' ? v : null;
}

export function fmtMoney(v: number | null): string {
  return v === null ? '—' : formatToman(v);
}

// ── G61-S4c-B2e-9b-fix — display-only SKU/stock columns (read from the REAL
//    view payload: variant.sku / manage_inventory, variant.stock.* and
//    content.stock_status — no new endpoint, no 9a edit keys). ──────────────
interface VariantStock {
  stocked_quantity?: number | null;
  reserved_quantity?: number | null;
  available_quantity?: number | null;
}
interface VariantWithStock extends BulkVariantPricingView {
  stock?: VariantStock;
  /** the form's own field (ProductForm reads variant.inventory_quantity). */
  inventory_quantity?: number | null;
}

function firstVariant(row: BulkProductView): VariantWithStock | undefined {
  return row.variants[0] as VariantWithStock | undefined;
}

/** «فروش ویژه» cell: switch state + the sale window dates on one line. */
export function saleDateRangeLabel(row: BulkProductView): string {
  const v = row.variants[0];
  const start = v?.stored?.starts_at ?? v?.live?.sale_starts_at ?? null;
  const end = v?.stored?.ends_at ?? v?.live?.sale_ends_at ?? null;
  if (!start && !end) return '';
  return [start ? toJalaliDisplay(start) : '?', end ? toJalaliDisplay(end) : '?'].join(' ← ');
}

/**
 * «وضعیت موجودی» — EXACTLY the ProductForm InventoryBadge semantics (same
 * fields, same enum): نامحدود / «N عدد» (in_stock) / پیش‌سفارش (preorder) /
 * ناموجود (out_of_stock). The quantity is the field the form reads
 * (variant.inventory_quantity; the bulk view returns it as stock.stocked_quantity).
 * NEVER invents «ناموجود» when the value is unknown → «—».
 */
function stockStatusText(row: BulkProductView): { text: string; tone: CellValue['tone'] } {
  const v = firstVariant(row);
  if (!v || v.manage_inventory === undefined || v.manage_inventory === null) {
    return { text: '—', tone: 'muted' };
  }
  if (v.manage_inventory === false) return { text: 'نامحدود', tone: 'emerald' };
  const qty =
    typeof v.inventory_quantity === 'number'
      ? v.inventory_quantity
      : v.stock?.stocked_quantity ?? null;
  const st = resolveStockStatus({
    manage_inventory: v.manage_inventory,
    inventory_quantity: qty,
    allow_backorder: v.allow_backorder,
  });
  if (st === null) return { text: '—', tone: 'muted' };
  if (st === 'preorder') return { text: 'پیش‌سفارش', tone: 'badge' };
  if (st === 'out_of_stock') return { text: 'ناموجود', tone: 'rose' };
  return { text: typeof qty === 'number' ? `${toPersianDigits(qty)} عدد` : 'موجود', tone: 'default' };
}

export function colDisplay(
  row: BulkProductView,
  col: TableColumnDef,
  patch: BulkPatch | undefined,
  brandRow: BrandRow | null
): CellValue {
  const k = col.key;
  const cost = effectiveCost(row);
  const mode = patched<string | undefined>(patch, 'pricing_mode', cost?.pricing_mode ?? 'auto');

  switch (k) {
    case 'title': {
      const v = patched<string>(patch, 'title', row.title ?? '');
      return { text: v || '—', tone: 'default' };
    }
    case 'status': {
      const v = patched<string>(patch, 'status', row.status ?? '');
      return { text: FA_STATUS[v] ?? v, tone: 'badge' };
    }
    case 'brand_id': {
      const id = rowBrandId(row, patch);
      const name = id ? (id.startsWith('brand_') ? brandRow?.name ?? '' : id) : '';
      return { text: name || '—', tone: 'muted' };
    }
    case 'supplier_id': {
      const id = rowSupplierId(row, patch);
      return { text: id ?? '—', tone: 'muted' };
    }
    case 'category_ids': {
      const ids = patched<string[] | undefined>(patch, 'category_ids', row.categories.map((c) => c.id));
      const names = (ids ?? []).map((cid) => row.categories.find((c) => c.id === cid)?.name ?? cid);
      return { text: names.length ? names.join('، ') : '—', tone: 'muted' };
    }
    case 'short_description':
      return { text: patched<string>(patch, k, (row.content?.short_description as string) ?? '') || '—', tone: 'muted' };
    case 'meta_title':
      return { text: patched<string>(patch, k, row.seo?.meta_title ?? '') || '—', tone: 'muted' };
    case 'meta_description':
      return { text: patched<string>(patch, k, row.seo?.meta_description ?? '') || '—', tone: 'muted' };
    case 'pricing_mode': {
      const pm = patched<string>(patch, k, cost?.pricing_mode ?? 'auto');
      return { text: FA_PRICING_MODE[pm] ?? pm, tone: 'badge' };
    }
    case 'supplier_cost_toman':
      return { text: fmtMoney(costNum(row, patch, k)), tone: 'default' };
    case 'shipping_cost_toman':
      return { text: fmtMoney(costNum(row, patch, k)), tone: 'default' };
    case 'profit_percent': {
      const v = costNum(row, patch, k);
      return { text: v === null ? '—' : `${v}٪`, tone: 'default' };
    }
    case 'profit_fixed_toman':
      return { text: fmtMoney(costNum(row, patch, k)), tone: 'default' };
    case 'special_profit_percent': {
      const v = costNum(row, patch, k);
      return { text: v === null ? '—' : `${v}٪`, tone: 'default' };
    }
    case 'special_profit_fixed_toman':
      return { text: fmtMoney(costNum(row, patch, k)), tone: 'default' };
    case 'rounding': {
      const v = patched<number | null>(patch, k, cost?.rounding ?? 1000);
      return { text: v === null ? '—' : `${v}`, tone: 'default' };
    }
    case 'sale_enabled': {
      const on = patched<boolean>(patch, k, cost?.sale_enabled === true);
      return { text: on ? 'فعال' : 'غیرفعال', tone: on ? 'emerald' : 'muted' };
    }
    case 'price_list':
    case 'price_special':
    case 'price_discount': {
      if (mode === 'manual') return { text: MANUAL_PRICE_NOTE, tone: 'muted', note: MANUAL_PRICE_NOTE };
      const v = row.variants[0]?.computed;
      if (k === 'price_list') return { text: fmtMoney(v?.listToman ?? null), tone: 'default' };
      if (k === 'price_special') return { text: fmtMoney(v?.specialToman ?? null), tone: 'default' };
      const pct = v?.specialPercent ?? null;
      return { text: pct === null ? '—' : `${pct}٪`, tone: 'default' };
    }
    case 'sale_starts_at': {
      const iso = row.variants[0]?.stored?.starts_at ?? row.variants[0]?.live?.sale_starts_at ?? null;
      return { text: iso ? toJalaliDisplay(iso) : '—', tone: 'muted' };
    }
    case 'sale_ends_at': {
      const iso = row.variants[0]?.stored?.ends_at ?? row.variants[0]?.live?.sale_ends_at ?? null;
      return { text: iso ? toJalaliDisplay(iso) : '—', tone: 'muted' };
    }
    case 'sku': {
      const s = firstVariant(row)?.sku ?? '';
      return { text: s || '—', tone: 'muted' };
    }
    case 'inventory_quantity': {
      const q = firstVariant(row)?.stock?.stocked_quantity;
      return { text: typeof q === 'number' ? String(q) : '—', tone: 'default' };
    }
    case 'manage_inventory': {
      const m = firstVariant(row)?.manage_inventory;
      if (m === undefined || m === null) return { text: '—', tone: 'muted' };
      return { text: m ? 'فعال' : 'غیرفعال', tone: m ? 'emerald' : 'muted' };
    }
    case 'stock_status': {
      const s = stockStatusText(row);
      return { text: s.text, tone: s.tone };
    }
    default:
      return { text: '—', tone: 'muted' };
  }
}

/** A cell is editable when the row is not locked and the column is an input. */
export function isCellEditable(
  row: BulkProductView,
  col: TableColumnDef,
  patch: BulkPatch | undefined
): boolean {
  if (lockInfo(row).locked) return false;
  // display-only columns (real view fields, NOT 9a edit keys)
  if (col.key === 'sku' || col.key === 'inventory_quantity' ||
      col.key === 'manage_inventory' || col.key === 'stock_status') return false;
  if (col.kind === 'price' || col.kind === 'jalali') return false;
  if (col.key === 'sale_enabled') {
    const cost = effectiveCost(row);
    const mode = patched<string>(patch, 'pricing_mode', cost?.pricing_mode ?? 'auto');
    if (mode === 'manual') return false;
  }
  return true;
}

// ─── the editor (mounted ONLY on the active cell) ────────────────────────────

export interface CellEditorProps {
  row: BulkProductView;
  col: TableColumnDef;
  patch: BulkPatch | undefined;
  brands: BrandRow[];
  categories: CategoryRow[];
  suppliers: SupplierRow[];
  onCommit: (key: BulkFieldKey, value: unknown) => void;
  onCancel: () => void;
  onMove: (dir: 'next' | 'prev' | 'down' | 'up') => void;
}

const LIMITS: Partial<Record<BulkFieldKey, number>> = {
  short_description: 2000,
  meta_title: 300,
  meta_description: 600,
};

function commitNum(
  raw: string,
  onCommit: (key: BulkFieldKey, value: unknown) => void,
  key: BulkFieldKey
) {
  const n = parseTomanInput(raw);
  if (n === null) {
    // empty -> clear the field (null); garbage -> keep old value (no-op)
    if (raw.trim() === '') onCommit(key, null);
    return;
  }
  onCommit(key, n);
}

function EditorInner(props: CellEditorProps) {
  const { row, col, patch, brands, categories, suppliers, onCommit, onCancel, onMove } = props;
  const k = col.key as BulkFieldKey;
  const cost = effectiveCost(row);
  if (col.kind === 'readonly') return null; // never mounted, defensive
  const [draft, setDraft] = useState(() => {
    if (col.kind === 'toman') {
      const cur = patch && k in patch ? (patch[k] as number | null) : (cost as any)?.[k] ?? null;
      return cur === null || cur === undefined ? '' : String(cur);
    }
    if (col.kind === 'text' || col.kind === 'popover') {
      const cur = patch && k in patch ? (patch[k] as string) : '';
      return cur ?? '';
    }
    return '';
  });
  const ref = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select?.();
  }, []);

  const commitCurrent = () => {
    if (col.kind === 'toman') commitNum(draft, onCommit, k);
    else if (col.kind === 'text' || col.kind === 'popover') onCommit(k, draft);
    // selects/toggle/chips commit on their own change handlers
  };

  const keydown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && col.kind === 'popover' && !e.ctrlKey && !e.metaKey) {
      return; // multi-line text: plain Enter inserts a newline
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      commitCurrent();
      onMove(e.key === 'Tab' && e.shiftKey ? 'prev' : 'next');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      commitCurrent();
      onMove('down');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      commitCurrent();
      onMove('up');
    }
  };

  // ── plain text / number inputs ──
  if (col.kind === 'text' || col.kind === 'toman') {
    return (
      <input
        ref={ref}
        dir="auto"
        value={draft}
        maxLength={col.kind === 'toman' ? 20 : 300}
        placeholder={col.kind === 'toman' ? 'مثلاً ۱۲٬۵۰۰' : ''}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={keydown}
        className="w-full rounded-md border border-indigo-400 bg-white px-2 py-1 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-indigo-300"
      />
    );
  }

  // ── popover-style text editor with live char counter (change #3) ──
  if (col.kind === 'popover') {
    const limit = LIMITS[k] ?? 600;
    const LABEL: Record<string, string> = {
      short_description: 'توضیح کوتاه', meta_title: 'متا تایتل', meta_description: 'متا دیسکریپشن',
    };
    const label = LABEL[k] ?? '';
    return (
      <div className="w-72 rounded-lg border border-indigo-400 bg-white p-2 shadow-lg">
        <div className="flex items-center justify-between px-0.5 pb-1">
          <span className="text-[10px] font-bold text-slate-500">{label}</span>
          <span className={cn('text-[10px] font-bold', draft.length > limit ? 'text-rose-600' : 'text-slate-400')}>
            {draft.length} / {limit}
          </span>
        </div>
        <textarea
          ref={ref as any}
          dir="auto"
          rows={3}
          placeholder="Ctrl/⌘+Enter = ثبت و حرکت"
          value={draft}
          maxLength={limit}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={keydown}
          className="w-full resize-y rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-indigo-300"
        />
      </div>
    );
  }

  // ── selects ──
  const selectCls =
    'w-full rounded-md border border-indigo-400 bg-white px-1 py-1 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-indigo-300';

  if (col.kind === 'status') {
    const cur = (patch && k in patch ? patch[k] : row.status) as string;
    return (
      <select ref={ref as any} value={cur} onKeyDown={keydown} className={selectCls}
        onChange={(e) => onCommit(k, e.target.value)} autoFocus>
        {(['draft', 'published', 'archived'] as const).map((s) => (
          <option key={s} value={s}>{FA_STATUS[s]}</option>
        ))}
      </select>
    );
  }
  if (col.kind === 'pricing-mode') {
    const cur = (patch && k in patch ? patch[k] : cost?.pricing_mode ?? 'auto') as string;
    return (
      <select ref={ref as any} value={cur} onKeyDown={keydown} className={selectCls}
        onChange={(e) => onCommit(k, e.target.value)} autoFocus>
        <option value="auto">{FA_PRICING_MODE.auto}</option>
        <option value="manual">{FA_PRICING_MODE.manual}</option>
      </select>
    );
  }
  if (col.kind === 'brand') {
    const cur = rowBrandId(row, patch) ?? '';
    return (
      <select ref={ref as any} value={cur} onKeyDown={keydown} className={selectCls}
        onChange={(e) => onCommit(k, e.target.value)} autoFocus>
        <option value="">— بدون برند —</option>
        {brands.map((b) => (
          <option key={b.id} value={b.id}>{b.name}</option>
        ))}
      </select>
    );
  }
  if (col.kind === 'supplier') {
    const cur = rowSupplierId(row, patch) ?? '';
    return (
      <select ref={ref as any} value={cur} onKeyDown={keydown} className={selectCls}
        onChange={(e) => onCommit(k, e.target.value || null)} autoFocus>
        <option value="">— بدون تامین‌کننده —</option>
        {suppliers.map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
    );
  }

  // ── toggle (sale_enabled) ──
  if (col.kind === 'toggle') {
    const on = patch && k in patch ? Boolean(patch[k]) : cost?.sale_enabled === true;
    return (
      <button
        ref={ref as any}
        type="button"
        onClick={() => onCommit(k, !on)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onCommit(k, !on);
          }
          keydown(e);
        }}
        className={cn(
          'min-w-[64px] rounded-full px-2 py-1 text-xs font-bold transition-colors',
          on ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
        )}
      >
        {on ? 'فعال' : 'غیرفعال'}
      </button>
    );
  }

  // ── category chips (multi-select) ──
  if (col.kind === 'chips') {
    const cur =
      patch && k in patch
        ? (patch[k] as string[])
        : row.categories.map((c) => c.id);
    const toggle = (id: string) => {
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      onCommit(k, next);
    };
    return (
      <div className="max-h-40 overflow-y-auto rounded-md border border-indigo-400 bg-white p-1.5">
        {categories.length === 0 && <p className="text-[10px] text-slate-400 px-1 py-1">دسته‌ای یافت نشد</p>}
        {categories.map((c) => (
          <label key={c.id} className="flex items-center gap-1.5 px-1 py-0.5 text-[11px] text-slate-700">
            <input type="checkbox" checked={cur.includes(c.id)} onChange={() => toggle(c.id)} />
            <span className="truncate">{c.name}</span>
          </label>
        ))}
      </div>
    );
  }

  return null;
}

/** Memoized editor (mounts only for the active cell). */
export const CellEditor = React.memo(EditorInner);
