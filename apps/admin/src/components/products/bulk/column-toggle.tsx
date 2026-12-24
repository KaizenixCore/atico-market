/**
 * G61-S4c-B2e-9b-fix — per-column visibility popover for the bulk table.
 * G61-S4c-B2e-9c-fix — the menu is PORTALLED to <body> with `position: fixed`
 * and z-index 1000 so the card's `overflow-hidden` / sticky-header z-stack can
 * never place it behind the table; re-measured on scroll/resize (capture:true);
 * the table container's overflow and the sticky toolbar are untouched.
 * G61-S4c-B2e-9c-fix2 — horizontal panel (3 column groups, 3-col grid) with a
 * one-row header and SMART placement via computePopoverPosition (down / flip-up
 * / clamped, maxHeight = chosen side, body-only scroll). One checkbox per column
 * (except the FIXED «تصویر و نام» and «ویرایش»), «نمایش همه», a «X/Y» counter,
 * persisted at localStorage `bulk-visible-columns:v2`. Pure logic in bulk-columns.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Columns3, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';
import { TOOLBAR_BTN } from './bulk-presets';
import type { TableColumnDef } from './bulk-presets';
import {
  BULK_VISIBLE_COLUMNS_KEY,
  computePopoverPosition,
  loadVisibleColumns,
  selectAllColumns,
  toggleColumnKey,
  visibleColumnsCount,
  type PopoverButtonRect,
  type PopoverPosition,
} from './bulk-columns';

/** Read the persisted visible-column keys (fallback = default set). */
export function loadVisibleKeys(fallback: readonly string[]): string[] {
  if (typeof window === 'undefined') return [...fallback];
  return loadVisibleColumns(window.localStorage.getItem(BULK_VISIBLE_COLUMNS_KEY), fallback);
}

export interface ColumnToggleProps {
  columns: TableColumnDef[];
  visible: string[];
  onChange: (next: string[]) => void;
}

/** Column groups rendered as labelled grid columns (mapped by EXISTING ids). */
const COLUMN_GROUPS: ReadonlyArray<{ title: string; keys: readonly string[] }> = [
  { title: 'خرید و هزینه', keys: ['supplier_id', 'supplier_cost_toman', 'shipping_cost_toman', 'pricing_mode'] },
  { title: 'سود و فروش', keys: ['profit_percent', 'special_profit_percent', 'rounding', 'sale_enabled'] },
  { title: 'انبار', keys: ['sku', 'inventory_quantity', 'manage_inventory', 'stock_status'] },
];

export function ColumnToggle({ columns, visible, onChange }: ColumnToggleProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PopoverPosition | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const btnRectRef = useRef<PopoverButtonRect | null>(null);
  // natural (un-capped) panel height captured on first measure — the body
  // max-height is applied only AFTER the position is computed.
  const naturalHeightRef = useRef(0);
  const allKeys = columns.map((c) => c.key);

  // Only render the groups that have at least one EXISTING column; any column
  // without a group lands in «سایر».
  const groups = useMemo(() => {
    const known = new Set(COLUMN_GROUPS.flatMap((g) => g.keys));
    const out = COLUMN_GROUPS.map((g) => ({
      title: g.title,
      items: columns.filter((c) => g.keys.includes(c.key)),
    })).filter((g) => g.items.length > 0);
    const other = columns.filter((c) => !known.has(c.key));
    if (other.length > 0) out.push({ title: 'سایر', items: other });
    return out;
  }, [columns]);

  // persist (fire-and-forget, never blocks render)
  useEffect(() => {
    try {
      window.localStorage.setItem(BULK_VISIBLE_COLUMNS_KEY, JSON.stringify(visible));
    } catch {
      /* storage may be unavailable (private mode) — ignore */
    }
  }, [visible]);

  const shown = visibleColumnsCount(visible, allKeys);
  const total = columns.length;

  // Recompute the placement from the button's rect + the panel's natural size.
  const recompute = () => {
    const br = btnRectRef.current;
    const panel = panelRef.current;
    if (!br || !panel) return;
    const w = panel.offsetWidth;
    const h = naturalHeightRef.current || Math.max(panel.offsetHeight, 1);
    naturalHeightRef.current = h;
    setPos(
      computePopoverPosition(br, { width: w, height: h }, { width: window.innerWidth, height: window.innerHeight })
    );
  };

  // While open: snapshot the button rect, measure the (hidden) panel once, then
  // re-measure on scroll (capture — catches the table's inner scroller too) and
  // resize; close on Escape or on any click OUTSIDE both the button and the menu.
  // Clicks INSIDE the menu never close it.
  useEffect(() => {
    if (!open) {
      setPos(null);
      naturalHeightRef.current = 0;
      return;
    }
    const el = btnRef.current;
    if (!el) return;
    const snap = () => {
      const r = el.getBoundingClientRect();
      btnRectRef.current = { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    snap();
    const onScroll = () => {
      snap();
      recompute();
    };
    const onResize = onScroll;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (btnRef.current?.contains(t)) return; // button re-click handled by its onClick
      if (panelRef.current?.contains(t)) return; // inside the menu — keep it open
      setOpen(false);
    };
    const raf = requestAnimationFrame(() => recompute());
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="نمایش/پنهان‌کردن ستون‌های جدول (تصویر و نام و ویرایش همیشه ثابت‌اند)"
        aria-expanded={open}
        className={cn(TOOLBAR_BTN, open && 'text-indigo-600 ring-indigo-300')}
      >
        <Columns3 className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">ستون‌ها</span>
        <span className="rounded-full bg-indigo-50 px-1.5 text-[10px] font-bold text-indigo-600">
          {toPersianDigits(shown)}/{toPersianDigits(total)}
        </span>
        <ChevronDown className={cn('w-3 h-3 shrink-0 transition-transform', open && 'rotate-180')} />
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="ستون‌های جدول"
            style={{
              position: 'fixed',
              zIndex: 1000,
              width: 'min(560px, calc(100vw - 24px))',
              visibility: pos ? 'visible' : 'hidden',
              ...(pos ? (pos.top !== null ? { top: pos.top } : { bottom: pos.bottom ?? 0 }) : { top: 0 }),
              right: pos ? pos.right : 0,
            }}
            className="rounded-xl border border-slate-200 bg-white p-2 text-right shadow-xl"
          >
            {/* one-row header (fixed — never scrolls with the body) */}
            <header className="mb-1.5 flex h-7 items-center gap-2 border-b border-slate-100 pb-1.5">
              <span className="text-[11px] font-bold text-slate-500">ستون‌های جدول</span>
              <span className="rounded-full bg-indigo-50 px-1.5 text-[10px] font-bold text-indigo-600">
                {toPersianDigits(shown)}/{toPersianDigits(total)}
              </span>
              <span className="ms-auto flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onChange(selectAllColumns(allKeys))}
                  className="rounded-lg px-1.5 py-0.5 text-[11px] font-bold text-indigo-600 hover:bg-indigo-50"
                >
                  نمایش همه
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="بستن"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            </header>

            {/* body — 3-col grid of groups; scrolls ONLY here (header stays) */}
            <div
              className="grid grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto sm:grid-cols-3"
              style={pos ? { maxHeight: pos.maxHeight } : undefined}
            >
              {groups.map((g) => (
                <div key={g.title} className="flex min-w-0 flex-col gap-y-1">
                  <h3 className="text-xs text-gray-500">{g.title}</h3>
                  {g.items.map((c) => (
                    <label
                      key={c.key}
                      title={c.label}
                      className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-1 whitespace-nowrap text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={visible.includes(c.key)}
                        onChange={() => onChange(toggleColumnKey(visible, c.key))}
                        className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-indigo-600"
                      />
                      <span className="min-w-0 truncate">{c.label}</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
