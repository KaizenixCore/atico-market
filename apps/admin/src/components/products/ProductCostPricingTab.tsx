import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useFieldArray, useWatch, FormProvider, useFormContext } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  TrendingDown,
  Calculator,
  RefreshCw,
  Sparkles,
  Copy,
  Plus,
  ChevronDown,
  Search,
  Loader2,
  ExternalLink,
  Building2,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { absoluteUrl, ROUTES } from '@/lib/routes-paths';
import { createSupplier, listSuppliers, type SupplierRow } from '@/lib/suppliers-api';
import { toPersianDigits, formatToman } from '@/lib/format';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { CardSkeleton } from '@/components/shared/LoadingState';
import { CollapsibleCard, CollapsibleProvider } from '@/components/shared/CollapsibleCard';
import { ConfirmDialog } from '@/components/attributes/ConfirmDialog';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import { JalaliDateInput } from '@/components/shared/JalaliDateInput';
import { MoneyInput } from './pricing/MoneyInput';
import {
  ROUNDING_STEPS,
  ROUNDING_OPTIONS,
  PRICING_CODE_LABELS,
  EMPTY_DRAFT_PRICING,
  type DraftPreview,
  applyPricing,
  bumpPricingStateVersion,
  computePreview,
  getProductPricing,
  putProductPricing,
  setDraftPricingMode,
  subscribePricingNotices,
  type ApplyWindowTarget,
  type ApplyPlanRow,
  type ApplyResponse,
  type PricingCostRowInput,
  type PricingEngineResult,
  type PricingMode,
  type PricingView,
} from '@/lib/product-pricing';

/**
 * G59-B2 — «محاسبه قیمت» tab (cost-based pricing).
 *
 * DATA SAFETY: cost/profit values are sent ONLY to /admin/product-pricing/*
 * (admin-only, no /store counterpart). They are never written into product
 * metadata, variant metadata or any storefront-visible field.
 *
 * This tab never touches the existing sale gate / sale fields: `apply` is the
 * owner of the base + special price for `auto` rows, and `manual` rows are
 * skipped by the backend.
 */

// ─── form shape (mirrors the backend's PutPricingBodySchema rows) ────────────
export const rowSchema = z.object({
  variant_id: z.string().min(1).nullable(),
  pricing_mode: z.enum(['auto', 'manual']),
  supplier_name: z.string().max(200),
  supplier_id: z.string().min(1).nullable(),
  supplier_cost_toman: z.number().nonnegative().nullable(),
  shipping_cost_toman: z.number().nonnegative().nullable(),
  profit_mode: z.enum(['percent', 'fixed']),
  profit_percent: z.number().nonnegative().nullable(),
  profit_fixed_toman: z.number().nonnegative().nullable(),
  special_profit_mode: z.enum(['percent', 'fixed']),
  special_profit_percent: z.number().nonnegative().nullable(),
  special_profit_fixed_toman: z.number().nonnegative().nullable(),
  rounding: z
    .number()
    .int()
    .refine((v) => (ROUNDING_STEPS as readonly number[]).includes(v), {
      message: 'گام رند کردن نامعتبر است',
    }),
  sale_enabled: z.boolean(),
  /** G59-D — optional window, Gregorian «YYYY-MM-DD» ('' = no limit) */
  sale_starts_at: z.string(),
  sale_ends_at: z.string(),
});

const formSchema = z.object({ rows: z.array(rowSchema).min(1) });
type CostFormValues = z.infer<typeof formSchema>;
export type CostFormRow = CostFormValues['rows'][number];

interface TabVariant {
  id: string;
  title?: string | null;
  sku?: string | null;
}

export interface ProductCostPricingTabProps {
  productId?: string;
  variants: TabVariant[];
  isVariable: boolean;
}

/** Starting point for a row with no server data yet. */
export const DEFAULT_ROW: CostFormRow = {
  variant_id: null,
  pricing_mode: 'auto',
  supplier_name: '',
  supplier_id: null,
  supplier_cost_toman: null,
  shipping_cost_toman: 0,
  profit_mode: 'percent',
  profit_percent: null,
  profit_fixed_toman: null,
  special_profit_mode: 'percent',
  special_profit_percent: null,
  special_profit_fixed_toman: null,
  rounding: 1000,
  sale_enabled: false,
  sale_starts_at: '',
  sale_ends_at: '',
};

/**
 * G59-D — SAME date handling as the legacy sale accordion
 * (NewProductPage.gregorianBoundaryIso / utcToLocalDate):
 * the field holds a Gregorian «YYYY-MM-DD»; convert to a Tehran-bounded UTC ISO
 * (start 00:00:00.000 / end 23:59:59.999 Asia/Tehran +03:30) on send, and back
 * to «YYYY-MM-DD» (local) for display.
 */
export function dateFieldToIso(dateField: string, isEnd: boolean): string | null {
  if (!dateField) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateField);
  if (!m) return null;
  const t = isEnd ? 'T23:59:59.999' : 'T00:00:00.000';
  const dt = new Date(`${m[1]}-${m[2]}-${m[3]}${t}+03:30`);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
}

function isoToDateField(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

/** G59-D — true when both ends are set and end <= start (blocks the CTA). */
export function windowInvalid(startsAt: string, endsAt: string): boolean {
  if (!startsAt || !endsAt) return false;
  return endsAt <= startsAt;
}

/** Persian display of a ratio with ONE decimal, e.g. 11.76 -> «۱۱٫۸٪» */
function formatPercent1(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const s = (Math.round(value * 10) / 10).toFixed(1);
  return `${toPersianDigits(s).replace('.', '٫')}٪`;
}

type ServerCostRow = {
  variant_id: string | null;
  pricing_mode?: string | null;
  supplier_name?: string | null;
  supplier_id?: string | null;
  supplier_cost_toman?: number | null;
  shipping_cost_toman?: number | null;
  profit_mode?: string | null;
  profit_percent?: number | null;
  profit_fixed_toman?: number | null;
  special_profit_mode?: string | null;
  special_profit_percent?: number | null;
  special_profit_fixed_toman?: number | null;
  rounding?: number | null;
  sale_enabled?: boolean | null;
};

function rowFromServer(
  row: ServerCostRow | null,
  variantId: string | null,
  live: { sale_starts_at?: string | null; sale_ends_at?: string | null } | null
): CostFormRow {
  if (!row) {
    return {
      ...DEFAULT_ROW,
      variant_id: variantId,
      sale_starts_at: isoToDateField(live?.sale_starts_at),
      sale_ends_at: isoToDateField(live?.sale_ends_at),
    };
  }
  return {
    variant_id: variantId,
    pricing_mode: row.pricing_mode === 'manual' ? 'manual' : 'auto',
    supplier_name: row.supplier_name ?? '',
    supplier_id: row.supplier_id ?? null,
    supplier_cost_toman: row.supplier_cost_toman ?? null,
    shipping_cost_toman: row.shipping_cost_toman ?? 0,
    profit_mode: row.profit_mode === 'fixed' ? 'fixed' : 'percent',
    profit_percent: row.profit_percent ?? null,
    profit_fixed_toman: row.profit_fixed_toman ?? null,
    special_profit_mode: row.special_profit_mode === 'fixed' ? 'fixed' : 'percent',
    special_profit_percent: row.special_profit_percent ?? null,
    special_profit_fixed_toman: row.special_profit_fixed_toman ?? null,
    rounding: row.rounding ?? 1000,
    sale_enabled: row.sale_enabled === true,
    sale_starts_at: isoToDateField(live?.sale_starts_at),
    sale_ends_at: isoToDateField(live?.sale_ends_at),
  };
}

/**
 * Build the editable rows from the server view.
 * Simple product  -> ONE product-level row (variant_id: null).
 * Variable product-> ONE row per variant (E-3).
 */
function buildRows(view: PricingView, isVariable: boolean, variants: TabVariant[]): CostFormRow[] {
  const liveByVariant = new Map(view.variants.map((v) => [v.variant_id, v.live] as const));
  if (!isVariable) {
    const own = (view.product_level_cost ?? view.variants[0]?.cost ?? null) as ServerCostRow | null;
    return [rowFromServer(own, null, view.variants[0]?.live ?? null)];
  }
  const byVariant = new Map(view.variants.map((v) => [v.variant_id, v.cost] as const));
  const list =
    variants.length > 0
      ? variants
      : view.variants.map((v) => ({ id: v.variant_id, title: v.variant_title, sku: v.sku }));
  return list.map((v) =>
    rowFromServer((byVariant.get(v.id) ?? null) as ServerCostRow | null, v.id, liveByVariant.get(v.id) ?? null)
  );
}

/** Form row -> PUT payload (only the fields the backend's CostRowSchema accepts). */
export function toPutRows(rows: CostFormRow[]): PricingCostRowInput[] {
  return rows.map((r) => {
    // G60-B — a structured supplier wins; supplier_name is NEVER sent while a
    // supplier_id is present (the backend clears the legacy column in that case).
    const hasSupplier = Boolean(r.supplier_id);
    return {
      variant_id: r.variant_id,
      pricing_mode: r.pricing_mode,
      ...(hasSupplier
        ? { supplier_id: r.supplier_id }
        : { supplier_name: r.supplier_name?.trim() ? r.supplier_name.trim() : null }),
      supplier_cost_toman: r.supplier_cost_toman,
      shipping_cost_toman: r.shipping_cost_toman ?? 0,
      profit_mode: r.profit_mode,
      profit_percent: r.profit_mode === 'percent' ? r.profit_percent : null,
      profit_fixed_toman: r.profit_mode === 'fixed' ? r.profit_fixed_toman : null,
      special_profit_mode: r.special_profit_mode,
      special_profit_percent:
        r.special_profit_mode === 'percent' ? r.special_profit_percent : null,
      special_profit_fixed_toman:
        r.special_profit_mode === 'fixed' ? r.special_profit_fixed_toman : null,
      rounding: r.rounding,
      sale_enabled: r.sale_enabled,
    };
  });
}

const fmt = (n: number | null | undefined): string =>
  n === null || n === undefined ? '—' : formatToman(n);

/** REAL live discount ratio with 1 decimal (E-5) — independent of the engine's floor. */
function realPercentFromLive(
  live: { base_amount_rial: number | null; sale_amount_rial: number | null } | undefined
): number | null {
  if (!live || live.base_amount_rial === null || live.sale_amount_rial === null) return null;
  if (live.base_amount_rial <= 0) return null;
  return (1 - live.sale_amount_rial / live.base_amount_rial) * 100;
}

const ACTION_LABELS: Record<string, string> = {
  set_list: 'ثبت قیمت لیست',
  set_special: 'ثبت قیمت ویژه',
  clear_special: 'حذف فروش ویژه',
  disable_sale: 'غیرفعال‌سازی فروش ویژه',
  skip: 'بدون تغییر',
};

/** G59-D — an ISO window in the diff renders as «YYYY-MM-DD» ('' = no limit). */
function fmtWindowIso(iso: string | null | undefined): string {
  return isoToDateField(iso) || '—';
}

/** Small non-money numeric field (percent values). Latin digits, dir="ltr". */
function PercentField({
  label,
  value,
  onChange,
  onBlur,
  disabled,
  id,
  tooltip,
}: {
  label?: string;
  value: number | null;
  onChange: (v: number | null) => void;
  onBlur?: () => void;
  disabled?: boolean;
  /** G60-C 2b.1 — optional field id (anchor for aria-describedby / tooltip). */
  id?: string;
  /** G60-C 2b.1 — tooltip explanation (title + aria-describedby), NOT a visible paragraph. */
  tooltip?: string;
}) {
  return (
    <div className="space-y-1.5">
      {label && <label htmlFor={id} className="block text-sm font-medium text-slate-700">{label}</label>}
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 min-h-10 focus-within:border-indigo-400">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          dir="ltr"
          value={value === null ? '' : String(value)}
          disabled={disabled}
          title={tooltip}
          aria-describedby={tooltip && id ? `${id}-tooltip` : undefined}
          onBlur={onBlur}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^\d.]/g, '');
            if (raw === '') return onChange(null);
            const n = Number(raw);
            onChange(Number.isFinite(n) && n >= 0 ? n : null);
          }}
          className="flex-1 min-w-0 bg-transparent text-left font-mono tabular-nums text-sm outline-none"
          placeholder="مثلاً 30"
        />
        <span className="text-xs text-slate-400 shrink-0">٪</span>
      </div>
      {tooltip && id && (
        <span id={`${id}-tooltip`} className="sr-only">{tooltip}</span>
      )}
    </div>
  );
}

/** Segmented two-option control (matches the admin's button-pill style). */
function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            'flex-1 px-2.5 py-1.5 whitespace-nowrap rounded-lg text-xs font-medium transition-colors',
            value === o.value
              ? 'bg-white text-indigo-600 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** G60-B — searchable combobox of ACTIVE suppliers + inline quick-create + manage link. */
function SupplierSelect({
  value,
  suppliers,
  onSelect,
  onQuickCreate,
  onQuickCreateFull,
  hideLabel = false,
}: {
  value: string | null
  suppliers: SupplierRow[]
  onSelect: (id: string | null) => void
  /** inline create from the exact typed query (name only) */
  onQuickCreate: (name: string) => Promise<string | null>
  /** quick-add modal (name required, phone + notes optional) */
  onQuickCreateFull: (data: { name: string; phone?: string | null; notes?: string | null }) => Promise<string | null>
  /** G60-C 2b.1 — Card1 renders its own card title; hide the combobox's inner label. */
  hideLabel?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const current = suppliers.find((s) => s.id === value) ?? null
  const q = query.trim()
  const filtered = q ? suppliers.filter((s) => s.name.includes(q)) : suppliers
  const exactMatch = q ? suppliers.some((s) => s.name === q) : false

  const quickCreate = async () => {
    if (!q || exactMatch) return
    setBusy(true)
    try {
      const id = await onQuickCreate(q)
      if (id) {
        onSelect(id)
        setOpen(false)
        setQuery('')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={boxRef} className="relative">
      {!hideLabel && <label className="block text-sm font-medium text-slate-700 mb-1.5">تامین‌کننده</label>}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
      >
        <span className={current ? 'text-slate-800' : 'text-slate-400'}>
          {current ? current.name : 'انتخاب تامین‌کننده…'}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute z-30 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-xl p-2 space-y-1">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو…"
              className="w-full pr-8 px-2.5 py-2 rounded-lg bg-slate-50 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div className="max-h-48 overflow-y-auto space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onSelect(null)
                setOpen(false)
                setQuery('')
              }}
              className="w-full text-right px-2.5 py-2 rounded-lg text-xs text-slate-500 hover:bg-slate-50"
            >
              بدون تامین‌کننده
            </button>
            {filtered.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onSelect(s.id)
                  setOpen(false)
                  setQuery('')
                }}
                className="w-full text-right px-2.5 py-2 rounded-lg text-sm text-slate-700 hover:bg-indigo-50"
              >
                {s.name}
              </button>
            ))}
            {filtered.length === 0 && !exactMatch && q && (
              <button
                type="button"
                onClick={() => void quickCreate()}
                disabled={busy}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-sm text-indigo-600 hover:bg-indigo-50 font-medium"
              >
                <span className="flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> افزودن تامین‌کننده جدید «{q}»
                </span>
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              </button>
            )}
          </div>
          <div className="border-t border-slate-100 pt-1 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setModalOpen(true)
              }}
              className="w-full flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs text-indigo-600 hover:bg-indigo-50 font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> افزودن تامین‌کننده جدید
            </button>
            <a
              href={absoluteUrl(ROUTES.suppliers)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs text-slate-500 hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" /> مدیریت تامین‌کننده‌ها
            </a>
          </div>
        </div>
      )}

      {modalOpen && (
        <QuickAddSupplierModal
          onClose={() => setModalOpen(false)}
          onCreated={(id) => {
            onSelect(id)
            setModalOpen(false)
            setQuery('')
          }}
          onSubmit={onQuickCreateFull}
        />
      )}
    </div>
  );
}

/** G60-B2 — small quick-add modal: name required, phone + notes optional. */
function QuickAddSupplierModal({
  onClose,
  onCreated,
  onSubmit,
}: {
  onClose: () => void
  onCreated: (id: string) => void
  onSubmit: (data: { name: string; phone?: string | null; notes?: string | null }) => Promise<string | null>
}) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    const n = name.trim()
    if (!n || busy) return
    setBusy(true)
    try {
      const id = await onSubmit({ name: n, phone: phone.trim() || null, notes: notes.trim() || null })
      if (id) onCreated(id)
    } finally {
      setBusy(false)
    }
  }

  const field =
    'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-300 min-h-10'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="bg-white rounded-2xl p-5 shadow-xl w-full max-w-md mx-4 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-600" /> افزودن تامین‌کننده جدید
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700">
            نام <span className="text-rose-500">*</span>
          </label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void submit()}
            placeholder="مثال: مهدی آرایشگر"
            className={field}
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700">تلفن (اختیاری)</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            placeholder="۰۲۱…"
            className={field}
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700">یادداشت (اختیاری)</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="توضیح کوتاه…"
            className={cn(field, 'resize-none')}
          />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy || !name.trim()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50 min-h-10"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            افزودن و انتخاب
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50 min-h-10"
          >
            انصراف
          </button>
        </div>
      </div>
    </div>
  );
}

/** G60-B — legacy free-text supplier (supplier_id null) with a one-click create. */
function LegacySupplierNote({ name, onCreate }: { name: string; onCreate: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px] font-bold shrink-0">
          legacy
        </span>
        <span className="text-xs text-amber-800 truncate">{name}</span>
      </div>
      <button
        type="button"
        onClick={onCreate}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 hover:text-amber-900 shrink-0"
      >
        <Building2 className="w-3.5 h-3.5" /> ساخت تامین‌کننده از این نام
      </button>
    </div>
  );
}

/** All inputs for ONE cost row. Reads/writes the surrounding react-hook-form. */
function RowFields({
  index,
  onAnyBlur,
  suppliers,
  onQuickCreate,
  onCreateFromLegacy,
  onQuickCreateFull,
}: {
  index: number
  onAnyBlur: () => void
  suppliers: SupplierRow[]
  onQuickCreate: (name: string) => Promise<string | null>
  onCreateFromLegacy: (name: string) => void
  onQuickCreateFull: (data: { name: string; phone?: string | null; notes?: string | null }) => Promise<string | null>
}) {
  const { control, setValue } = useFormContext<CostFormValues>();
  const p = `rows.${index}` as const;
  const supplierId = useWatch({ control, name: `${p}.supplier_id` });
  const supplierName = useWatch({ control, name: `${p}.supplier_name` }) || '';
  const supplierCost = useWatch({ control, name: `${p}.supplier_cost_toman` });
  const shippingCost = useWatch({ control, name: `${p}.shipping_cost_toman` });
  const profitMode = useWatch({ control, name: `${p}.profit_mode` });
  const profitPercent = useWatch({ control, name: `${p}.profit_percent` });
  const profitFixed = useWatch({ control, name: `${p}.profit_fixed_toman` });
  const specialMode = useWatch({ control, name: `${p}.special_profit_mode` });
  const specialPercent = useWatch({ control, name: `${p}.special_profit_percent` });
  const specialFixed = useWatch({ control, name: `${p}.special_profit_fixed_toman` });
  const rounding = useWatch({ control, name: `${p}.rounding` });
  const saleEnabled = useWatch({ control, name: `${p}.sale_enabled` });
  const pricingMode = useWatch({ control, name: `${p}.pricing_mode` });
  // G59-D — optional special-sale window (Gregorian «YYYY-MM-DD», '' = no limit)
  const startsAt = useWatch({ control, name: `${p}.sale_starts_at` }) || '';
  const endsAt = useWatch({ control, name: `${p}.sale_ends_at` }) || '';
  const dateInvalid = windowInvalid(startsAt, endsAt);

  const num = (name: any, v: number | null) =>
    setValue(name, v, { shouldDirty: true, shouldValidate: true });

  return (
    <div className="grid grid-cols-1 gap-3">
      {/* Card1 — تامین‌کننده و هزینه‌ها (G60-C 2b.1: merged, one short helper line) */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h4 className="mb-3 text-sm font-semibold text-slate-800">تامین‌کننده و هزینه‌ها</h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <SupplierSelect
            hideLabel
            value={supplierId}
            suppliers={suppliers}
            onSelect={(id) => {
              setValue(`${p}.supplier_id`, id, { shouldDirty: true, shouldValidate: true });
              onAnyBlur();
            }}
            onQuickCreate={onQuickCreate}
            onQuickCreateFull={onQuickCreateFull}
          />
          <MoneyInput
            label="قیمت خرید از تامین‌کننده"
            value={supplierCost ?? null}
            onChange={(v) => num(`${p}.supplier_cost_toman`, v)}
            onBlur={onAnyBlur}
          />
          <MoneyInput
            label="هزینه حمل / سایر هزینه‌ها"
            value={shippingCost ?? null}
            onChange={(v) => num(`${p}.shipping_cost_toman`, v)}
            onBlur={onAnyBlur}
          />
        </div>
        {!supplierId && supplierName && (
          <div className="mt-2">
            <LegacySupplierNote name={supplierName} onCreate={() => onCreateFromLegacy(supplierName)} />
          </div>
        )}
        <p className="mt-2 text-xs text-slate-400">
          هزینه حمل به قیمت خرید اضافه می‌شود و مبنای محاسبهٔ سود است.
        </p>
      </section>

      {/* Card2 — سود و قیمت‌گذاری (G60-C 2b.1) */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <h4 className="text-sm font-semibold text-slate-800">سود و قیمت‌گذاری</h4>
        <div className="grid md:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">سود فروش</label>
            <div className="flex items-stretch gap-2">
              <Segmented
                value={profitMode}
                options={[
                  { value: 'percent', label: 'درصد' },
                  { value: 'fixed', label: 'مبلغ ثابت' },
                ]}
                onChange={(v) =>
                  setValue(`${p}.profit_mode`, v, { shouldDirty: true, shouldValidate: true })
                }
              />
              <div className="min-w-0 flex-1">
                {profitMode === 'percent' ? (
                  <PercentField
                    id={`profit-pct-${index}`}
                    tooltip="درصد از «قیمت تمام‌شده به‌همراه حمل»، یا مبلغ ثابت به تومان."
                    value={profitPercent ?? null}
                    onChange={(v) => num(`${p}.profit_percent`, v)}
                    onBlur={onAnyBlur}
                  />
                ) : (
                  <MoneyInput
                    id={`profit-fixed-${index}`}
                    tooltip="مبلغ ثابت به تومان؛ در غیر این صورت درصد از «قیمت تمام‌شده به‌همراه حمل» محاسبه می‌شود."
                    value={profitFixed ?? null}
                    onChange={(v) => num(`${p}.profit_fixed_toman`, v)}
                    onBlur={onAnyBlur}
                  />
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              سود فروش ویژه <span className="text-[10px] text-slate-400">— فقط با فروش ویژه</span>
            </label>
            <div className="flex items-stretch gap-2">
              <Segmented
                value={specialMode}
                options={[
                  { value: 'percent', label: 'درصد' },
                  { value: 'fixed', label: 'مبلغ ثابت' },
                ]}
                onChange={(v) =>
                  setValue(`${p}.special_profit_mode`, v, { shouldDirty: true, shouldValidate: true })
                }
              />
              <div className="min-w-0 flex-1">
                {specialMode === 'percent' ? (
                  <PercentField
                    id={`special-pct-${index}`}
                    tooltip="درصد از «قیمت تمام‌شده به‌همراه حمل»؛ فقط وقتی فروش ویژه فعال باشد اثر دارد."
                    value={specialPercent ?? null}
                    onChange={(v) => num(`${p}.special_profit_percent`, v)}
                    onBlur={onAnyBlur}
                  />
                ) : (
                  <MoneyInput
                    id={`special-fixed-${index}`}
                    tooltip="مبلغ ثابت به تومان؛ فقط وقتی فروش ویژه فعال باشد اثر دارد."
                    value={specialFixed ?? null}
                    onChange={(v) => num(`${p}.special_profit_fixed_toman`, v)}
                    onBlur={onAnyBlur}
                  />
                )}
              </div>
            </div>
          </div>
        </div>

      <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">حالت قیمت‌گذاری</label>
            <select
              value={pricingMode}
              onChange={(e) => {
                setValue(`${p}.pricing_mode`, e.target.value as 'auto' | 'manual', {
                  shouldDirty: true,
                  shouldValidate: true,
                });
                onAnyBlur();
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 min-h-10 text-sm outline-none focus:border-indigo-400"
            >
              <option value="auto">خودکار (محاسبهٔ سرور)</option>
              <option value="manual">دستی (قیمت را خودم تعیین می‌کنم)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">رند کردن قیمت</label>
            <select
              value={rounding}
              onChange={(e) => {
                setValue(`${p}.rounding`, Number(e.target.value), {
                  shouldDirty: true,
                  shouldValidate: true,
                });
                onAnyBlur();
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 min-h-10 text-sm outline-none focus:border-indigo-400"
            >
              {ROUNDING_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Card3 — فروش ویژه (G60-C 2b.1: switch wrapped in <label> so clicks toggle; ON = same-row dates, OFF = toggle + hint). */}
      <section className="rounded-xl border border-slate-200 bg-white p-3 lg:p-4">
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <span className="relative shrink-0">
              <input
                type="checkbox"
                checked={saleEnabled}
                onChange={(e) => {
                  setValue(`${p}.sale_enabled`, e.target.checked, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  onAnyBlur();
                }}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-slate-200 peer-checked:bg-indigo-600 rounded-full transition-colors" />
              <div className="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4" />
            </span>
            <span className="text-sm font-medium text-slate-700">فروش ویژه</span>
          </label>

          {saleEnabled ? (
            <>
              <JalaliDateInput
                label="تاریخ شروع"
                value={startsAt || undefined}
                onChange={(v) => {
                  setValue(`${p}.sale_starts_at`, v || '', { shouldDirty: true, shouldValidate: true });
                  onAnyBlur();
                }}
              />
              <JalaliDateInput
                label="تاریخ پایان"
                value={endsAt || undefined}
                onChange={(v) => {
                  setValue(`${p}.sale_ends_at`, v || '', { shouldDirty: true, shouldValidate: true });
                  onAnyBlur();
                }}
                minDate={startsAt || undefined}
              />
            </>
          ) : (
            <p className="text-xs text-slate-400">
              با فعال‌سازی، قیمت ویژه از سود فروش ویژه محاسبه و روی قیمت‌ها اعمال می‌شود.
            </p>
          )}
        </div>

        {saleEnabled && dateInvalid && (
          <p className="mt-1 text-xs text-rose-600 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            تاریخ پایان باید بعد از تاریخ شروع باشد.
          </p>
        )}
      </section>
    </div>
  );
}

/** Preview card. `aria-live="polite"` so screen readers announce changes. */
function PreviewCard({
  result,
  authoritative,
  realPercent,
  variantLabel,
}: {
  result: PricingEngineResult | null;
  /** true once the values come from apply?dry_run=1 (authoritative), false = local mirror */
  authoritative: boolean;
  realPercent: number | null;
  variantLabel?: string | null;
}) {
  const loss = (result?.warnings ?? []).includes('selling_at_loss');
  const lowMargin = (result?.warnings ?? []).includes('low_margin');
  const tone = (result?.errors.length ?? 0) > 0 || loss
    ? 'danger'
    : lowMargin
    ? 'warn'
    : 'ok';
  const toneBox =
    tone === 'danger'
      ? 'border-rose-200 bg-rose-50/40'
      : tone === 'warn'
      ? 'border-amber-200 bg-amber-50/40'
      : 'border-emerald-200 bg-emerald-50/30';
  const toneValue =
    tone === 'danger' ? 'text-rose-600' : tone === 'warn' ? 'text-amber-600' : 'text-emerald-700';
  // G59-B3 — when the sale is ON and the special price is valid, the SPECIAL
  // figures are the primary (largest) ones and the list figures drop to a muted
  // secondary row. With no sale the list figures are shown exactly as before.
  const saleOn = result?.profit_special != null && result?.effective_price != null;
  const percentHint =
    realPercent == null
      ? 'قیمت زندهٔ فعلی در سرور فروش ویژهٔ فعالی ندارد؛ درصد واقعی پس از اعمال محاسبه نمایش داده می‌شود.'
      : 'درصد واقعی از قیمت‌های زندهٔ سرور (قیمت لیست و قیمت ویژهٔ فعلی) محاسبه شده است.';

  const rows: {
    label: string;
    value: string;
    size?: 'lg' | 'sm';
    bold?: boolean;
    tone?: boolean;
    muted?: boolean;
    hint?: string;
  }[] = [
    { label: 'قیمت تمام‌شده', value: fmt(result?.baseToman ?? null) },
    {
      label: 'قیمت لیست',
      value: fmt(result?.listToman ?? null),
      bold: true,
      size: saleOn ? 'sm' : undefined,
      muted: saleOn,
    },
    {
      label: 'قیمت فروش ویژه',
      value: result?.specialToman == null ? '—' : fmt(result.specialToman),
      bold: !saleOn,
      size: saleOn ? undefined : 'sm',
      muted: !saleOn,
    },
    {
      label: 'درصد تخفیف',
      value:
        result?.specialPercent == null
          ? '—'
          : `${toPersianDigits(result.specialPercent)}٪  (واقعی: ${formatPercent1(realPercent)})`,
      hint: percentHint,
    },
  ];

  if (saleOn) {
    rows.push(
      {
        label: 'سود فروش ویژه',
        value: fmt(result?.profit_special ?? null),
        tone: true,
        size: 'lg',
        bold: true,
      },
      {
        label: 'حاشیهٔ سود (فروش ویژه)',
        value: formatPercent1(result?.margin_special_percent ?? null),
        tone: true,
        size: 'lg',
        bold: true,
      },
      {
        label: 'Markup (فروش ویژه)',
        value: formatPercent1(result?.markup_special_percent ?? null),
      },
      {
        label: 'سود قیمت لیست',
        value: fmt(result?.profit_list ?? null),
        muted: true,
        size: 'sm',
      },
      {
        label: 'حاشیهٔ لیست',
        value: formatPercent1(result?.margin_list_percent ?? null),
        muted: true,
        size: 'sm',
      }
    );
  } else {
    rows.push(
      {
        label: 'سود (تومان)',
        value: fmt(result?.profit_list ?? null),
        tone: true,
        size: 'lg',
        bold: true,
      },
      {
        label: 'حاشیهٔ سود',
        value: formatPercent1(result?.margin_list_percent ?? null),
        tone: true,
        size: 'lg',
        bold: true,
      },
      {
        label: 'Markup',
        value: formatPercent1(result?.markup_list_percent ?? null),
      }
    );
  }

  return (
    <div
      aria-live="polite"
      className={cn('bg-white rounded-2xl border card-shadow p-5 space-y-3', toneBox)}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
            <Calculator className="w-4 h-4 text-indigo-600" />
            پیش‌نمایش قیمت
          </h3>
          {variantLabel && (
            <p className="text-[11px] text-slate-400 mt-0.5">واریانت: {variantLabel}</p>
          )}
        </div>
        <span
          className={cn(
            'text-[10px] px-2 py-1 rounded-full font-medium shrink-0',
            authoritative
              ? 'bg-indigo-100 text-indigo-700'
              : 'bg-slate-100 text-slate-500'
          )}
          title={
            authoritative
              ? 'محاسبهٔ سرور (dry-run) — ملاک نهایی'
              : 'محاسبهٔ سمت مرورگر — فقط برای بازخورد سریع'
          }
        >
          {authoritative ? 'پیش‌نمایش سرور' : 'پیش‌نمایش محلی'}
        </span>
      </div>

      <dl className="space-y-2">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3">
            <dt
              className={cn('text-xs', r.muted ? 'text-slate-400' : 'text-slate-500')}
              title={r.hint}
            >
              {r.label}
            </dt>
            <dd
              className={cn(
                'tabular-nums',
                r.size === 'lg' ? 'text-lg' : r.size === 'sm' ? 'text-xs' : 'text-sm',
                r.bold ? 'font-bold' : 'font-medium',
                // `muted` must win over the tone/text colour: both utilities have the
                // same specificity, so only ONE of them may be emitted.
                r.muted ? 'text-slate-400' : r.tone ? toneValue : 'text-slate-800'
              )}
              dir="rtl"
              title={r.hint}
            >
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Engine errors/warnings, rendered VERBATIM (the code) next to a Persian explanation. */
function WarningsBanner({
  result,
  serverErrors,
}: {
  result: PricingEngineResult | null;
  serverErrors?: { variant_id: string; errors: string[]; warnings: string[] }[];
}) {
  const errors = [
    ...(result?.errors ?? []),
    ...((serverErrors ?? []).flatMap((e) => e.errors)),
  ];
  const warnings = [
    ...(result?.warnings ?? []),
    ...((serverErrors ?? []).flatMap((e) => e.warnings)),
  ];
  const uniqErrors = Array.from(new Set(errors));
  const uniqWarnings = Array.from(new Set(warnings));
  if (uniqErrors.length === 0 && uniqWarnings.length === 0) return null;

  const line = (code: string, kind: 'error' | 'warning') => (
    <li key={`${kind}-${code}`} className="flex items-start gap-2 text-xs">
      <span
        className={cn(
          'font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0',
          kind === 'error' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
        )}
      >
        {code}
      </span>
      <span className={kind === 'error' ? 'text-rose-700' : 'text-amber-700'}>
        {PRICING_CODE_LABELS[code] ?? 'کد ناشناخته از موتور قیمت‌گذاری.'}
      </span>
    </li>
  );

  return (
    <div
      className={cn(
        'rounded-2xl border p-4 space-y-2',
        uniqErrors.length > 0 ? 'border-rose-200 bg-rose-50/60' : 'border-amber-200 bg-amber-50/60'
      )}
      role={uniqErrors.length > 0 ? 'alert' : 'status'}
    >
      <p className="text-xs font-semibold flex items-center gap-2 text-slate-700">
        {uniqErrors.length > 0 ? (
          <AlertTriangle className="w-4 h-4 text-rose-600" />
        ) : (
          <TrendingDown className="w-4 h-4 text-amber-600" />
        )}
        {uniqErrors.length > 0 ? 'خطاهای محاسبهٔ قیمت' : 'هشدارهای محاسبهٔ قیمت'}
      </p>
      <ul className="space-y-1.5">
        {uniqErrors.map((c) => line(c, 'error'))}
        {uniqWarnings.map((c) => line(c, 'warning'))}
      </ul>
    </div>
  );
}

export function ProductCostPricingTab({
  productId,
  variants,
  isVariable,
}: ProductCostPricingTabProps) {
  const { pushToast, toasts } = useToast();
  const [view, setView] = useState<PricingView | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(false);
  const [dry, setDry] = useState<ApplyResponse | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);

  const methods = useForm<CostFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { rows: [{ ...DEFAULT_ROW }] },
    mode: 'onBlur',
  });
  const { control, getValues, reset, formState, setValue } = methods;
  const { fields: rowFields, replace } = useFieldArray({ control, name: 'rows' });
  const watchedRows = useWatch({ control, name: 'rows' });

  // stable dependency: the variant-id signature (never the array identity)
  const variantKey = useMemo(() => variants.map((v) => v.id).join(','), [variants]);

  // G59-D — publish the LIVE (unsaved) state of each target so the parent form
  // can (a) unlock the legacy inputs the moment a row is switched to «دستی» and
  // (b) render the special-price row + applied chip. The publish effect itself
  // lives BELOW `localPreviews` so every helper it reads is already declared.
  const targetIds = useMemo(() => variants.map((v) => v.id), [variants]);
  useEffect(() => () => setDraftPricingMode(EMPTY_DRAFT_PRICING), []);

  /** Non-blocking notices emitted from the product-save path (cost rekey). */
  useEffect(() => subscribePricingNotices((n) => pushToast(n.message, n.type)), [pushToast]);

  // G60-B — ACTIVE suppliers for the combobox (archive/inactive rows are not
  // selectable; the backend rejects them with 400).
  useEffect(() => {
    let alive = true;
    listSuppliers({ status: 'active', pageSize: 50 })
      .then((res) => {
        if (alive) setSuppliers(res.suppliers || []);
      })
      .catch(() => {
        /* the combobox simply stays empty; the suppliers page has its own error state */
      });
    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const v = await getProductPricing(productId);
      setView(v);
      const rows = buildRows(v, isVariable, variants);
      replace(rows);
      // G59-D.1 — make the loaded rows the form BASELINE. Without this,
      // useFieldArray.replace() leaves the form "dirty" on a fresh load, so the
      // applied chip read «پیش‌نمایش» and the preview fell back to «محلی» even
      // when the server state was clean (drift-free / applied).
      reset({ rows });
      setDry(null);
      setPreviewIndex(0);
    } catch (e: any) {
      setLoadError(e?.message || 'خطا در بارگذاری اطلاعات قیمت‌گذاری');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, isVariable, variantKey]);

  useEffect(() => {
    void load();
  }, [load]);

  /** PUT the current form rows (never touches prices). */
  const saveRows = useCallback(
    async (rows: CostFormRow[]): Promise<PricingView | null> => {
      if (!productId) return null;
      const res = await putProductPricing(productId, toPutRows(rows));
      setView(res.view);
      // G59-B3: cost rows changed -> the product form re-reads pricing_mode and
      // locks/unlocks the manual price + sale inputs of cost-managed targets.
      bumpPricingStateVersion();
      return res.view;
    },
    [productId]
  );

  // G59-D R3 — the requested windows sent with dry-run AND apply (AUTO rows only).
  // Declared BEFORE refreshDryRun/runApply so their dep arrays are TDZ-safe.
  const buildWindows = useCallback((): ApplyWindowTarget[] => {
    const rows = getValues('rows') || [];
    const out: ApplyWindowTarget[] = [];
    rows.forEach((r) => {
      if ((r.pricing_mode ?? 'auto') !== 'auto') return; // manual rows are never applied
      const vid = r.variant_id ?? (isVariable ? null : view?.variants[0]?.variant_id ?? null);
      if (!vid) return;
      out.push({
        variant_id: vid,
        starts_at: dateFieldToIso(r.sale_starts_at || '', false),
        ends_at: dateFieldToIso(r.sale_ends_at || '', true),
      });
    });
    return out;
  }, [getValues, isVariable, view]);

  // G59-D R3 — an invalid window blocks the CTA before any network call.
  const hasDateErrors = useMemo(
    () =>
      (watchedRows ?? []).some((r) =>
        windowInvalid((r as any).sale_starts_at || '', (r as any).sale_ends_at || '')
      ),
    [watchedRows]
  );

  /** Authoritative preview (server engine, writes nothing). */
  const refreshDryRun = useCallback(async (): Promise<ApplyResponse | null> => {
    if (!productId) return null;
    const res = await applyPricing(productId, { dryRun: true, windows: buildWindows() });
    setDry(res);
    return res;
  }, [productId, buildWindows]);

  // Local edits are persisted + server-checked on BLUR (debounced), never per keystroke.
  const blurTimer = useRef<number | null>(null);
  const chain = useRef<Promise<unknown>>(Promise.resolve());

  const handleRowBlur = useCallback(() => {
    if (!productId) return;
    if (!formState.isDirty) return; // nothing changed -> zero network calls
    if (blurTimer.current) window.clearTimeout(blurTimer.current);
    blurTimer.current = window.setTimeout(() => {
      chain.current = chain.current.then(async () => {
        try {
          setSaving(true);
          const rows = getValues('rows');
          await saveRows(rows);
          await refreshDryRun();
          reset({ rows });
        } catch (e: any) {
          pushToast(e?.message || 'خطا در ذخیرهٔ هزینه‌ها', 'error');
        } finally {
          setSaving(false);
        }
      });
    }, 1200);
  }, [productId, formState, getValues, saveRows, refreshDryRun, reset, pushToast]);

  // G60-B — inline quick-create (used by the combobox and the legacy badge).
  const handleQuickCreate = useCallback(
    async (name: string): Promise<string | null> => {
      try {
        const res = await createSupplier({ name, is_active: true });
        setSuppliers((prev) =>
          prev.some((s) => s.id === res.supplier.id) ? prev : [...prev, res.supplier]
        );
        return res.supplier.id;
      } catch (e: any) {
        pushToast(e?.message || 'خطا در افزودن تامین‌کننده', 'error');
        return null;
      }
    },
    [pushToast]
  );

  // G60-B2 — quick-add modal (name + optional phone/notes); refreshes the list.
  const handleQuickCreateFull = useCallback(
    async (data: { name: string; phone?: string | null; notes?: string | null }): Promise<string | null> => {
      try {
        const res = await createSupplier({ ...data, is_active: true });
        setSuppliers((prev) =>
          prev.some((s) => s.id === res.supplier.id) ? prev : [...prev, res.supplier]
        );
        pushToast(`تامین‌کنندهٔ «${res.supplier.name}» افزوده شد`, 'success');
        return res.supplier.id;
      } catch (e: any) {
        pushToast(e?.message || 'خطا در افزودن تامین‌کننده', 'error');
        return null;
      }
    },
    [pushToast]
  );

  /** One-click «ساخت تامین‌کننده از این نام» for a legacy row (this row only). */
  const handleCreateFromLegacy = useCallback(
    (name: string, index: number) => {
      void (async () => {
        const id = await handleQuickCreate(name);
        if (id) {
          setValue(`rows.${index}.supplier_id`, id, { shouldDirty: true, shouldValidate: true });
          pushToast(`تامین‌کنندهٔ «${name}» ساخته و انتخاب شد`, 'success');
        }
      })();
    },
    [handleQuickCreate, setValue, pushToast]
  );

  const localPreviews = useMemo(
    () => (watchedRows ?? []).map((r) => computePreview(r as any)),
    [watchedRows]
  );

  // G59-D — the single PUBLISH point of the live state (modes + preview). Declared
  // after localPreviews/view so all inputs exist (TDZ rule).
  const liveIsDirty = formState.isDirty;
  useEffect(() => {
    const previewFor = (i: number): DraftPreview => {
      const r = (watchedRows ?? [])[i] as any;
      const local = localPreviews[i];
      const viewVariant = isVariable
        ? view?.variants.find((x) => x.variant_id === targetIds[i])
        : view?.variants[0];
      const on = r?.sale_enabled === true;
      const driftAny = viewVariant?.drift?.any === true || liveIsDirty;
      // G59-D — 3-state chip: a dirty form or engine/stored drift is «پیش‌نمایش»,
      // an (applied, drift-free) sale that starts in the future is «زمان‌بندی‌شده»,
      // everything else is «اعمال‌شده». The server `state` is the source of truth.
      const startsAt = viewVariant?.stored?.starts_at ?? null;
      const state = driftAny
        ? 'pending'
        : viewVariant?.state === 'scheduled'
          ? 'scheduled'
          : 'applied';
      return {
        sale_enabled: on,
        special_toman: on ? (local?.specialToman ?? null) : null,
        special_percent: on ? (local?.specialPercent ?? null) : null,
        drift_any: driftAny,
        starts_at: startsAt,
        state,
      };
    };
    if (isVariable) {
      const modes: Record<string, PricingMode> = {};
      const previewVariants: Record<string, ReturnType<typeof previewFor>> = {};
      (watchedRows ?? []).forEach((r, i) => {
        const vid = targetIds[i];
        if (!vid) return;
        modes[vid] = (r as any)?.pricing_mode === 'manual' ? 'manual' : 'auto';
        previewVariants[vid] = previewFor(i);
      });
      setDraftPricingMode({
        productLevel: null,
        variants: modes,
        preview: { productLevel: null, variants: previewVariants },
      });
    } else {
      const mode: PricingMode =
        (watchedRows?.[0] as any)?.pricing_mode === 'manual' ? 'manual' : 'auto';
      setDraftPricingMode({
        productLevel: mode,
        variants: {},
        preview: { productLevel: previewFor(0), variants: {} },
      });
    }
  }, [watchedRows, isVariable, targetIds, localPreviews, view, liveIsDirty]);

  const previewVariantId = isVariable ? (rowFields[previewIndex]?.variant_id ?? null) : null;
  const previewVariantView = previewVariantId
    ? view?.variants.find((v) => v.variant_id === previewVariantId)
    : view?.variants[0];
  const serverComputed = previewVariantView?.computed ?? null;
  const localResult = localPreviews[previewIndex] ?? null;
  const isDirty = formState.isDirty;
  const shownResult = isDirty ? localResult : serverComputed ?? localResult;
  const authoritative = !isDirty && serverComputed !== null;
  const realPercent = realPercentFromLive(previewVariantView?.live);

  const hasEngineErrors = useMemo(() => {
    const localErr = (watchedRows ?? []).some(
      (r) => computePreview(r as any).errors.length > 0
    );
    return localErr || (view?.totals.with_errors ?? 0) > 0;
  }, [watchedRows, view]);

  const orphanCount = view?.orphan_cost_rows.length ?? 0;
  const drifted = view?.totals.drifted ?? 0;

  /** Copy row 0's cost/profit/rounding into every other row — CLIENT-SIDE only. */
  const fillAllVariants = useCallback(() => {
    const rows = getValues('rows');
    if (rows.length < 2) return;
    const src = rows[0];
    replace(
      rows.map((r, i) =>
        i === 0
          ? r
          : {
              ...r,
              supplier_name: src.supplier_name,
              supplier_cost_toman: src.supplier_cost_toman,
              shipping_cost_toman: src.shipping_cost_toman,
              profit_mode: src.profit_mode,
              profit_percent: src.profit_percent,
              profit_fixed_toman: src.profit_fixed_toman,
              special_profit_mode: src.special_profit_mode,
              special_profit_percent: src.special_profit_percent,
              special_profit_fixed_toman: src.special_profit_fixed_toman,
              rounding: src.rounding,
              sale_enabled: src.sale_enabled,
            }
      )
    );
    pushToast('هزینهٔ ردیف اول روی بقیهٔ واریانت‌ها کپی شد (تا ذخیره نشود اعمال نمی‌شود)', 'success');
  }, [getValues, replace, pushToast]);

  /** Save -> authoritative dry-run -> confirm dialog (never applies automatically). */
  const runApply = useCallback(async () => {
    if (!productId) return;
    if (hasDateErrors) {
      pushToast('بازهٔ فروش ویژه نامعتبر است؛ تاریخ پایان باید بعد از تاریخ شروع باشد', 'error');
      return;
    }
    setApplying(true);
    try {
      const rows = getValues('rows');
      await saveRows(rows);
      reset({ rows });
      const dryRes = await refreshDryRun();
      if ((dryRes?.errors ?? []).length > 0 || hasEngineErrors) {
        pushToast('محاسبهٔ قیمت خطا دارد؛ ابتدا خطاها را برطرف کنید', 'error');
        return;
      }
      const changes = dryRes?.changes ?? [];
      if (changes.length === 0) {
        pushToast('همهٔ قیمت‌ها با محاسبه هم‌خوان است؛ تغییری لازم نیست', 'success');
        return;
      }
      setConfirmOpen(true);
    } catch (e: any) {
      pushToast(e?.message || 'خطا در پیش‌نمایش سرور', 'error');
    } finally {
      setApplying(false);
    }
  }, [productId, getValues, saveRows, refreshDryRun, reset, hasEngineErrors, hasDateErrors, pushToast]);

  const confirmApply = useCallback(async () => {
    if (!productId) return;
    setApplying(true);
    try {
      const res = await applyPricing(productId, { dryRun: false, windows: buildWindows() });
      setConfirmOpen(false);
      pushToast(`قیمت‌ها اعمال شد (${res.applied_count ?? 0} واریانت)`, 'success');
      await load();
      // G59-B3: prices are now engine-owned -> refresh the form's lock state.
      bumpPricingStateVersion();
    } catch (e: any) {
      pushToast(e?.message || 'خطا در اعمال قیمت‌ها', 'error');
    } finally {
      setApplying(false);
    }
  }, [productId, load, buildWindows, pushToast]);

  const busy = saving || applying;
  const changes = dry?.changes ?? [];

  // G60-C 2b — sticky-strip values, derived ONLY from existing state (no new logic).
  const saleOn = shownResult?.profit_special != null && shownResult?.effective_price != null;
  const previewRow = (watchedRows ?? [])[previewIndex] as any;
  const previewMode: 'auto' | 'manual' = previewRow?.pricing_mode === 'manual' ? 'manual' : 'auto';
  const previewState: 'pending' | 'scheduled' | 'applied' =
    isDirty || previewVariantView?.drift?.any === true
      ? 'pending'
      : previewVariantView?.state === 'scheduled'
        ? 'scheduled'
        : 'applied';

  // The cost API is per-product: without an id there is nothing to load or write.
  if (!productId) {
    return (
      <EmptyState
        icon={<Calculator className="w-8 h-8 text-slate-400" />}
        title="ابتدا محصول را ذخیره کنید"
        description="ابتدا محصول را ذخیره کنید، سپس قیمت‌گذاری را تنظیم کنید."
      />
    );
  }
  if (loading && !view) return <CardSkeleton />;
  if (loadError && !view) {
    return (
      <ErrorState
        title="خطا در بارگذاری قیمت‌گذاری"
        message={loadError}
        onRetry={() => void load()}
      />
    );
  }

  return (
    <FormProvider {...methods}>
      <div className="space-y-4">
        {/* a) G60-C 2b.2 — price summary strip: NON-sticky (normal flow at the top of
            the pricing tab). Only the page header bar stays sticky now. */}
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          {shownResult ? (
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <div>
                  <div className="text-[11px] text-slate-400">قیمت لیست</div>
                  <div className="text-lg font-bold tabular-nums text-slate-800">{fmt(shownResult.listToman)}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">قیمت ویژه</div>
                  <div className="text-lg font-bold tabular-nums text-rose-600">
                    {shownResult.specialToman == null ? '—' : fmt(shownResult.specialToman)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">تخفیف٪</div>
                  <div className="text-lg font-bold tabular-nums text-indigo-600">
                    {shownResult.specialPercent == null
                      ? '—'
                      : `${toPersianDigits(Math.round(shownResult.specialPercent))}٪`}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 lg:mr-2 lg:border-r lg:border-slate-100 lg:pr-4">
                  <span>قیمت تمام‌شده <b className="tabular-nums text-slate-700">{fmt(shownResult.baseToman)}</b></span>
                  <span>سود <b className="tabular-nums text-slate-700">{fmt(saleOn ? shownResult.profit_special : shownResult.profit_list)}</b></span>
                  <span>حاشیه <b className="tabular-nums text-slate-700">{formatPercent1((saleOn ? shownResult.margin_special_percent : shownResult.margin_list_percent) ?? null)}</b></span>
                  <span>Markup <b className="tabular-nums text-slate-700">{formatPercent1((saleOn ? shownResult.markup_special_percent : shownResult.markup_list_percent) ?? null)}</b></span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                <span className={cn(
                  'text-[11px] font-medium px-2 py-1 rounded-full border',
                  previewMode === 'manual'
                    ? 'text-slate-600 bg-slate-50 border-slate-200'
                    : 'text-indigo-700 bg-indigo-50 border-indigo-200'
                )}>
                  {previewMode === 'manual' ? 'دستی' : 'خودکار'}
                </span>
                <span className={cn(
                  'inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full border',
                  previewState === 'applied'
                    ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                    : previewState === 'scheduled'
                      ? 'text-blue-700 bg-blue-50 border-blue-200'
                      : 'text-amber-700 bg-amber-50 border-amber-200'
                )}>
                  {previewState === 'applied' ? 'اعمال‌شده' : previewState === 'scheduled' ? 'زمان‌بندی‌شده' : 'پیش‌نمایش'}
                </span>
                {isDirty && (
                  <span title="تغییرات ذخیره‌نشده" className="inline-block w-2.5 h-2.5 rounded-full bg-amber-500" />
                )}
                <div className="flex flex-col items-end">
                  <button
                    type="button"
                    onClick={() => void runApply()}
                    disabled={busy || hasEngineErrors || hasDateErrors}
                    data-g59d="save-and-apply"
                    title={
                      hasEngineErrors
                        ? 'تا وقتی خطاهای محاسبه برطرف نشود، ذخیره و اعمال ممکن نیست.'
                        : hasDateErrors
                          ? 'بازهٔ فروش ویژه نامعتبر است؛ تاریخ پایان باید بعد از تاریخ شروع باشد.'
                          : 'ذخیره هزینه‌ها و اعمال قیمت‌های حالت خودکار پس از تأیید شما'
                    }
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-indigo-200 bg-white text-indigo-700 text-sm font-semibold hover:bg-indigo-50 hover:border-indigo-300 disabled:opacity-60 disabled:shadow-none min-h-10 focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:outline-offset-2"
                  >
                    {applying ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    ذخیره و اعمال
                  </button>
                  <span className="mt-1 text-[10px] text-slate-400">فقط هزینه‌ها و قیمت‌ها</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="h-9 w-40 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-9 w-28 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-9 w-24 animate-pulse rounded-lg bg-slate-100" />
              <div className="mr-auto h-9 w-32 animate-pulse rounded-lg bg-slate-100" />
            </div>
          )}
        </div>

        {orphanCount > 0 && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-300 bg-rose-50 p-4 flex items-start gap-3"
          >
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-rose-700">
                {toPersianDigits(orphanCount)} ردیف هزینهٔ «یتیم» یافت شد
              </p>
              <p className="text-xs text-rose-600 mt-1">
                شناسهٔ واریانت این ردیف‌ها دیگر وجود ندارد، چون هر بار ذخیرهٔ محصول واریانت‌ها
                بازسازی و شناسه‌هایشان عوض می‌شود. این ردیف‌ها روی هیچ قیمتی اثر ندارند و پس از
                ذخیرهٔ محصول به‌صورت خودکار جابجا می‌شوند.
              </p>
            </div>
          </div>
        )}

        {drifted > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 flex items-center justify-between gap-3">
            <p className="text-xs text-amber-700 flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0" />
              قیمت زنده با محاسبه هم‌خوان نیست ({toPersianDigits(drifted)} واریانت) — سایت هنوز به‌روز نشده است
            </p>
            <button
              type="button"
              onClick={() => void runApply()}
              disabled={busy}
              className="text-xs px-3 py-1.5 rounded-lg bg-amber-600 text-white font-medium disabled:opacity-60 shrink-0"
            >
              اعمال روی قیمت‌ها
            </button>
          </div>
        )}

        {/* G60-C 2b.2 — SINGLE column: the nested 12-col grid and the old
            «هزینه و محاسبهٔ قیمت» wrapper were removed; the summary strip above owns
            the preview + the single (secondary) «ذخیره و اعمال» CTA. */}
        <div className="space-y-4">
          {isVariable && rowFields.length > 1 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={fillAllVariants}
                className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5" />
                پرکردن همه واریانت‌ها از ردیف اول
              </button>
            </div>
          )}

          {isVariable ? (
            <div className="space-y-6">
              {rowFields.map((f, i) => {
                const v = variants.find((x) => x.id === f.variant_id);
                const label = v?.title || v?.sku || f.variant_id || `واریانت ${i + 1}`;
                return (
                  <div key={f.id} className="space-y-4" onFocusCapture={() => setPreviewIndex(i)}>
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-indigo-50 flex items-center justify-center">
                        <Calculator className="w-3.5 h-3.5 text-indigo-600" />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-800">{label}</h3>
                    </div>
                    <RowFields
                      index={i}
                      onAnyBlur={handleRowBlur}
                      suppliers={suppliers}
                      onQuickCreate={handleQuickCreate}
                      onCreateFromLegacy={(name) => handleCreateFromLegacy(name, i)}
                      onQuickCreateFull={handleQuickCreateFull}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div onFocusCapture={() => setPreviewIndex(0)}>
              <RowFields
                index={0}
                onAnyBlur={handleRowBlur}
                suppliers={suppliers}
                onQuickCreate={handleQuickCreate}
                onCreateFromLegacy={(name) => handleCreateFromLegacy(name, 0)}
                onQuickCreateFull={handleQuickCreateFull}
              />
            </div>
          )}

          <WarningsBanner result={shownResult} serverErrors={dry?.errors} />

          {/* Authoritative dry-run diff (per-variant before -> after) */}
          {changes.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                تغییرات پیش‌بینی‌شده ({toPersianDigits(changes.length)} واریانت) — از سرور
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-400">
                      <th className="text-right font-medium py-1">واریانت</th>
                      <th className="text-right font-medium py-1">قیمت فعلی</th>
                      <th className="text-right font-medium py-1">قیمت جدید</th>
                      <th className="text-right font-medium py-1">اقدام</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map((c) => (
                      <tr key={c.variant_id} className="border-t border-slate-50">
                        <td className="py-1.5 text-slate-600 truncate max-w-[8rem]">
                          {c.variant_title || c.sku || c.variant_id}
                        </td>
                        <td className="py-1.5 tabular-nums text-slate-500">
                          {fmt(c.before.list_toman)}
                          {c.before.special_toman != null && (
                            <span className="text-slate-400"> / {fmt(c.before.special_toman)}</span>
                          )}
                        </td>
                        <td className="py-1.5 tabular-nums font-medium text-slate-800">
                          {fmt(c.after.list_toman)}
                          {c.after.special_toman != null && (
                            <span className="text-indigo-600"> / {fmt(c.after.special_toman)}</span>
                          )}
                        </td>
                        <td className="py-1.5 text-slate-500">
                          {c.actions.map((a) => ACTION_LABELS[a] ?? a).join('، ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      <ToastViewport toasts={toasts} />

      {confirmOpen && (
        <ConfirmDialog
          title="اعمال قیمت‌ها روی محصول"
          message={
            `${toPersianDigits(changes.length)} واریانت تغییر می‌کند — قیمت فعلی → قیمت جدید: ` +
            changes
              .slice(0, 3)
              .map((c) => {
                const from =
                  `${fmt(c.before.list_toman)}${c.before.special_toman != null ? ` (ویژه ${fmt(c.before.special_toman)})` : ''}`;
                const to =
                  `${fmt(c.after.list_toman)}${c.after.special_toman != null ? ` (ویژه ${fmt(c.after.special_toman)})` : ''}`;
                // G59-C — a cleared special renders its own explicit segment
                const clear = c.actions.includes('clear_special')
                  ? ` — حذف فروش ویژه: ${fmt(c.before.special_toman)} → بدون تخفیف`
                  : '';
                // G59-D — a changed sale window shows before → after
                const datesSeg =
                  c.changed.dates === true
                    ? ` · بازهٔ فروش ویژه: ${fmtWindowIso(c.before.starts_at)} → ${fmtWindowIso(c.after.starts_at)} تا ${fmtWindowIso(c.after.ends_at)}`
                    : '';
                // G59-D — a future start keeps the list price until then
                const futureNote =
                  c.after.starts_at && Date.parse(c.after.starts_at) > Date.now()
                    ? ` (فروش ویژه از تاریخ ${isoToDateField(c.after.starts_at)} آغاز می‌شود و تا آن زمان قیمت لیست نمایش داده می‌شود)`
                    : '';
                return `${c.variant_title || c.sku || c.variant_id}: ${from} → ${to}${clear}${datesSeg}${futureNote}`;
              })
              .join(' · ') +
            (changes.length > 3 ? ' …' : '') +
            '. جدول «تغییرات پیش‌بینی‌شده» جزئیات را نشان می‌دهد. «ذخیره و اعمال» ابتدا هزینه‌ها را ذخیره می‌کند، سپس پیش‌نمایش سرور را می‌گیرد و فقط با تأیید شما قیمت لیست و قیمت ویژهٔ واریانت‌های حالت «خودکار» نوشته می‌شود؛ ردیف‌های «دستی» دست‌نخورده می‌مانند. ادامه می‌دهید؟'
          }
          confirmLabel="بله، اعمال کن"
          cancelLabel="انصراف"
          danger={false}
          loading={applying}
          onConfirm={() => void confirmApply()}
          onCancel={() => {
            setConfirmOpen(false);
            pushToast('هزینه‌ها ذخیره شد؛ قیمت‌ها اعمال نشد', 'success');
          }}
        />
      )}
    </FormProvider>
  );
}

export default ProductCostPricingTab;








