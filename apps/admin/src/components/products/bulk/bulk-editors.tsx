/**
 * G61-S4c-A — smart active-cell editors in a NEW file (bulk-cells.tsx stays
 * frozen per the slice rules). Same commit contract as CellEditor:
 *
 *   onCommit(key, value) / onCancel() / onMove('next'|'prev'|'down'|'up')
 *
 * Also the pure helpers the page needs for fill-down (Ctrl+D) and multi-cell
 * TSV paste: readCellValue + parseClipboardValue.
 */
import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  effectiveCost,
  FA_PRICING_MODE,
  FA_STATUS,
  parseTomanInput,
  type BulkFieldKey,
  type BulkPatch,
  type BulkProductView,
} from '@/lib/bulk-table';
import type { TableColumnDef } from './bulk-presets';
import {
  CellEditor,
  rowBrandId,
  rowSupplierId,
  type BrandRow,
  type CategoryRow,
  type SupplierRow,
} from './bulk-cells';

export interface SmartCellEditorProps {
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

/** ۰-۹ (Arabic-Indic + Persian + Extended) → Latin digits. */
export function toLatinDigits(s: string): string {
  return s.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) =>
    String((d.charCodeAt(0) - (d.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)))
  );
}

/** Keep only digits + an optional trailing minus, group every 3 with «٬». */
export function formatThousands(raw: string): string {
  const latin = toLatinDigits(raw);
  const digits = latin.replace(/[^\d-]/g, '');
  const negative = digits.startsWith('-');
  const body = negative ? digits.slice(1) : digits;
  const grouped = body.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return negative ? `-${grouped}` : grouped;
}

/**
 * Read the CURRENT effective value of a field (patch first, else row) — used
 * by fill-down and by the paste parser. Read-only; zero mutation.
 */
export function readCellValue(
  row: BulkProductView,
  patch: BulkPatch | undefined,
  key: BulkFieldKey
): unknown {
  if (patch && key in patch) return patch[key];
  const cost = effectiveCost(row);
  switch (key) {
    case 'title':
      return row.title ?? null;
    case 'status':
      return row.status ?? null;
    case 'brand_id':
      return rowBrandId(row, undefined) ?? null;
    case 'supplier_id':
      return rowSupplierId(row, undefined) ?? null;
    case 'category_ids':
      return row.categories.map((c) => c.id);
    case 'short_description':
      return (row.content?.short_description as string) ?? null;
    case 'meta_title':
      return row.seo?.meta_title ?? null;
    case 'meta_description':
      return row.seo?.meta_description ?? null;
    case 'pricing_mode':
      return cost?.pricing_mode ?? 'auto';
    case 'sale_enabled':
      return cost?.sale_enabled === true;
    default: {
      const v = (cost as unknown as Record<string, unknown> | null)?.[key];
      return typeof v === 'number' ? v : null;
    }
  }
}

/** TSV cell → value for the column kind. Never throws; reports a Persian reason. */
export function parseClipboardValue(
  row: BulkProductView,
  col: TableColumnDef,
  raw: string,
  brands: BrandRow[],
  categories: CategoryRow[],
  suppliers: SupplierRow[]
): { ok: true; value: unknown } | { ok: false; reason: string } {
  const text = raw.trim();
  const kind = col.kind;
  if (kind === 'toman') {
    const n = parseTomanInput(text);
    if (n === null) return text === '' ? { ok: true, value: null } : { ok: false, reason: 'عدد نامعتبر' };
    return { ok: true, value: n };
  }
  if (kind === 'text' || kind === 'popover') return { ok: true, value: text };
  if (kind === 'status') {
    const lower = text.toLowerCase();
    const match = (['draft', 'proposed', 'published', 'rejected', 'archived'] as const).find((s) => s === lower || FA_STATUS[s] === text);
    if (!match) return { ok: false, reason: 'وضعیت نامعتبر' };
    return { ok: true, value: match };
  }
  if (kind === 'pricing-mode') {
    const lower = text.toLowerCase();
    if (lower === 'auto' || FA_PRICING_MODE.auto === text) return { ok: true, value: 'auto' };
    if (lower === 'manual' || FA_PRICING_MODE.manual === text) return { ok: true, value: 'manual' };
    return { ok: false, reason: 'حالت قیمت نامعتبر' };
  }
  if (kind === 'brand') {
    const b = brands.find((x) => x.id === text || x.name === text);
    if (!b && text !== '') return { ok: false, reason: 'برند یافت نشد' };
    return { ok: true, value: b ? b.id : null };
  }
  if (kind === 'supplier') {
    const s = suppliers.find((x) => x.id === text || x.name === text);
    return { ok: true, value: s ? s.id : null };
  }
  if (kind === 'toggle') {
    if (/^(true|1|فعال|بله)$/i.test(text)) return { ok: true, value: true };
    if (/^(false|0|غیرفعال|نه)$/i.test(text)) return { ok: true, value: false };
    return { ok: false, reason: 'مقدار روشن/خاموشی نامعتبر' };
  }
  if (kind === 'chips') {
    const ids = text.split(/[،,]/).map((x) => x.trim()).filter((x) => x !== '');
    const resolved: string[] = [];
    for (const id of ids) {
      const c = row.categories.find((x) => x.id === id) ?? categories.find((x) => x.id === id || x.name === id);
      if (!c) return { ok: false, reason: `دسته «${id}» یافت نشد` };
      resolved.push(c.id);
    }
    return { ok: true, value: resolved };
  }
  return { ok: false, reason: 'این ستون قابل چسباندن نیست' };
}

/** Plain-text / numeric input with live Persian-digit conversion + thousand separators. */
function SmartTextInput(props: SmartCellEditorProps) {
  const { col, patch, onCommit, onCancel, onMove } = props;
  const k = col.key as BulkFieldKey;
  const isToman = col.kind === 'toman';
  const cost = effectiveCost(props.row);
  const init = (): string => {
    if (isToman) {
      const cur = patch && k in patch ? patch[k] : (cost as unknown as Record<string, unknown> | null)?.[k];
      return typeof cur === 'number' ? formatThousands(String(cur)) : '';
    }
    const cur = patch && k in patch ? patch[k] : '';
    return typeof cur === 'string' ? cur : '';
  };
  const [draft, setDraft] = useState(init);
  const ref = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select?.();
  }, []);

  const commitCurrent = () => {
    if (isToman) {
      const n = parseTomanInput(toLatinDigits(draft).replace(/٬/g, ''));
      if (n === null) {
        if (draft.trim() === '') onCommit(k, null);
        return;
      }
      onCommit(k, n);
    } else {
      onCommit(k, draft);
    }
  };

  const keydown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitCurrent();
      onMove('down');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commitCurrent();
      onMove(e.shiftKey ? 'prev' : 'next');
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

  return (
    <input
      ref={ref}
      dir="auto"
      value={draft}
      maxLength={isToman ? 20 : 300}
      placeholder={isToman ? 'مثلاً ۱۲٬۵۰۰' : ''}
      inputMode={isToman ? 'numeric' : undefined}
      onChange={(e) => setDraft(isToman ? formatThousands(e.target.value) : e.target.value)}
      onKeyDown={keydown}
      className="bulk-edit-input w-full rounded-lg border border-indigo-400 bg-white px-1.5 py-1 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-indigo-300"
    />
  );
}

interface ComboOption {
  value: unknown;
  label: string;
}

function buildComboOptions(props: SmartCellEditorProps): ComboOption[] {
  const { col, brands, suppliers } = props;
  if (col.key === 'status') {
    return (['draft', 'proposed', 'published', 'rejected', 'archived'] as const).map((s) => ({
      value: s,
      label: FA_STATUS[s],
    }));
  }
  if (col.key === 'pricing_mode') {
    return [
      { value: 'auto', label: FA_PRICING_MODE.auto },
      { value: 'manual', label: FA_PRICING_MODE.manual },
    ];
  }
  if (col.key === 'brand_id') {
    return [{ value: null, label: '— بدون برند —' }, ...brands.map((b) => ({ value: b.id, label: b.name }))];
  }
  if (col.key === 'supplier_id') {
    return [{ value: null, label: '— بدون تامین‌کننده —' }, ...suppliers.map((s) => ({ value: s.id, label: s.name }))];
  }
  return [];
}

/** Combobox with type-to-search; Enter commits the highlighted option. */
function SmartCombobox(props: SmartCellEditorProps) {
  const { col, patch, onCommit, onCancel, onMove } = props;
  const k = col.key as BulkFieldKey;
  const raw: unknown =
    col.key === 'supplier_id'
      ? rowSupplierId(props.row, patch)
      : col.key === 'brand_id'
        ? rowBrandId(props.row, patch)
        : patch && k in patch
          ? patch[k]
          : col.key === 'pricing_mode'
            ? effectiveCost(props.row)?.pricing_mode ?? 'auto'
            : props.row.status ?? '';
  const options = buildComboOptions(props);
  const curIndex = Math.max(0, options.findIndex((o) => String(o.value) === String(raw)));
  const [query, setQuery] = useState(options[curIndex]?.label ?? '');
  const [hi, setHi] = useState(0);
  const [open, setOpen] = useState(true);
  const ref = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = q === '' ? options : options.filter((o) => o.label.toLowerCase().includes(q));
  const active = Math.min(hi, Math.max(filtered.length - 1, 0));

  const commit = (opt: ComboOption) => {
    onCommit(k, opt.value);
    setOpen(false);
  };

  const keydown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHi(Math.min(active + 1, Math.max(filtered.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setHi(Math.max(active - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const opt = filtered[Math.min(active, Math.max(filtered.length - 1, 0))];
      if (opt) {
        commit(opt);
        onMove('down');
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const opt = filtered[Math.min(active, Math.max(filtered.length - 1, 0))];
      if (opt) commit(opt);
      onMove(e.shiftKey ? 'prev' : 'next');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <div className="relative" dir="auto">
      <input
        ref={ref}
        value={query}
        inputMode="text"
        onChange={(e) => {
          setQuery(e.target.value);
          setHi(0);
        }}
        onKeyDown={keydown}
        onBlur={(e) => {
          const related = e.relatedTarget as HTMLElement | null;
          if (!(related && related.closest?.('.bulk-combo-list'))) onCancel();
        }}
        className="bulk-edit-input w-full rounded-lg border border-indigo-400 bg-white px-1.5 py-1 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-indigo-300"
      />
      {open && filtered.length > 0 && (
        <div className="bulk-combo-list absolute z-50 mt-1 w-full max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-xl">
          {filtered.map((o, i) => (
            <button
              type="button"
              key={`${o.label}-${i}`}
              onMouseDown={(e) => {
                e.preventDefault();
                commit(o);
              }}
              className={cn(
                'block w-full truncate rounded-md px-2 py-1 text-right text-[11px] transition-colors',
                i === active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50'
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Active-cell editor for S4c-A: smart combobox for select columns, smart
 * numeric/text input for typing, and the frozen CellEditor for everything else
 * (popover textarea / chips / toggle stay untouched).
 */
export const SmartCellEditor = React.memo(function SmartCellEditor(props: SmartCellEditorProps) {
  const { col } = props;
  if (col.kind === 'status' || col.kind === 'brand' || col.kind === 'supplier' || col.kind === 'pricing-mode') {
    return <SmartCombobox {...props} />;
  }
  if (col.kind === 'toman' || col.kind === 'text') {
    return <SmartTextInput {...props} />;
  }
  return <CellEditor {...props} />;
});