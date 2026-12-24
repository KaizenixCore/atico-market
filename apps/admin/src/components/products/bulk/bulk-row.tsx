/**
 * G61-S4a — memoized bulk table row. Cells render as PLAIN TEXT; the ONLY
 * input mounted is the active cell's editor (performance rule #8). React.memo
 * with stable callbacks keeps 500 rows smooth.
 */
import React, { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pencil, Undo2, Images, ChevronDown, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';
import {
  effectiveCost,
  lockInfo,
  type BulkFieldKey,
  type BulkPatch,
  type BulkProductView,
} from '@/lib/bulk-table';
import { colDisplay, isCellEditable, saleDateRangeLabel, type BrandRow, type CategoryRow, type SupplierRow } from './bulk-cells';
import { SmartCellEditor } from './bulk-editors';
import { CELL_FOCUS_RING } from './bulk-theme';
import { categoryPathLabel, resolveLabelById, shortPath } from './bulk-picker-core';

const STATUS_KEY_CLS: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600',
  proposed: 'bg-amber-100 text-amber-700',
  published: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-rose-100 text-rose-700',
  archived: 'bg-slate-200 text-slate-600',
};
import {
  ACTIONS_COL_WIDTH, CONTENT_LIMITS, HEADER_BY_KEY, PRODUCT_COL_WIDTH, ROW_HEIGHT,
  isNumericKey, widthOf, type TableColumnDef,
} from './bulk-presets';

export interface BulkRowProps {
  row: BulkProductView;
  patch: BulkPatch | undefined;
  brandRow: BrandRow | null;
  brands: BrandRow[];
  categories: CategoryRow[];
  suppliers: SupplierRow[];
  cols: TableColumnDef[];
  isActive: boolean;
  activeColKey: string | null;
  /** true when this row's active cell should mount the editor (vs nav highlight). */
  editingActive: boolean;
  /** row index — drives the soft zebra while keeping the sticky cell opaque (change #1). */
  index: number;
  /** «متراکم» toggle: 52px normal / 40px dense. */
  dense: boolean;
  onBeginEdit: (productId: string, colKey: string) => void;
  /** focus a cell without opening an editor (nav mode). */
  onNavSelect: (productId: string, colKey: string) => void;
  /** open the centered MODAL picker for status/brand/supplier/category/@thumbnail. */
  onOpenPicker: (productId: string, colKey: string, rect?: DOMRect) => void;
  /** category id → breadcrumb path (root › child). */
  categoryPaths: Record<string, string[]>;
  /** row checkbox (A3). */
  selected: boolean;
  onToggleRow: (productId: string, shift: boolean) => void;
  /** paste mapping feedback per cell «row-col»: red = not found, orange = ambiguous (A3). */
  pasteIssues?: Record<string, { tone: 'rose' | 'amber'; text: string }>;
  /** flash highlight after a modal save (created / updated row). */
  highlight?: boolean;
  /** G61-S4c-B2e-9a — per-cell red errors (field key → Persian reason). */
  errors?: Record<string, string>;
  /** G61-S4c-B2e-9a — this row was just saved (green tick in the actions col). */
  saved?: boolean;
  /** preview-only thumbnail override (local, not committed — S4c-B2 writes it). */
  thumbOverride?: string | null;
  onCommitCell: (productId: string, key: BulkFieldKey, value: unknown) => void;
  onCancelEdit: () => void;
  onMove: (dir: 'next' | 'prev' | 'down' | 'up') => void;
  onUndo: (productId: string) => void;
  onEdit: (productId: string) => void;
}

/**
 * Long-text drawer (change #4): the cell shows a one-line preview only; clicking
 * it opens this drawer with a textarea + live character counter + تایید/انصراف.
 * Portalled to <body> so a `table-layout: fixed` cell (overflow: hidden) can
 * never clip it.
 */
function LongTextDrawer(props: {
  label: string;
  value: string;
  limit: number;
  onCommit: (v: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(props.value);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4" onClick={props.onClose}>
      <div dir="rtl" className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <p className="text-sm font-extrabold text-slate-800">{props.label}</p>
          <span className={cn('text-[11px] font-bold tabular-nums', draft.length > props.limit ? 'text-rose-600' : 'text-slate-400')}>
            {toPersianDigits(draft.length)} / {toPersianDigits(props.limit)}
          </span>
        </div>
        <div className="p-4">
          <textarea
            autoFocus
            dir="auto"
            rows={5}
            value={draft}
            maxLength={props.limit}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-6 text-slate-800 outline-none focus:ring-2 focus:ring-indigo-300"
          />
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-4 py-3">
          <button type="button" onClick={props.onClose} className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-500 ring-1 ring-slate-200">
            انصراف
          </button>
          <button
            type="button"
            onClick={() => {
              props.onCommit(draft);
              props.onClose();
            }}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-indigo-700"
          >
            تایید
          </button>
        </div>
      </div>
    </div>
  );
}

function toneCls(tone: string): string {
  switch (tone) {
    case 'muted':
      return 'text-slate-400';
    case 'amber':
      return 'text-amber-600';
    case 'rose':
      return 'text-rose-600';
    case 'emerald':
      return 'text-emerald-600';
    case 'badge':
      return 'inline-flex items-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700';
    default:
      return 'text-slate-700';
  }
}

/** Raw long-text value — read-only helper for the drawer (no logic change). */
function rawLongText(row: BulkProductView, patch: BulkPatch | undefined, key: string): string {
  if (patch && key in patch) return String(patch[key as BulkFieldKey] ?? '');
  if (key === 'short_description') return (row.content?.short_description as string) ?? '';
  if (key === 'meta_title') return row.seo?.meta_title ?? '';
  if (key === 'meta_description') return row.seo?.meta_description ?? '';
  return '';
}

function BulkRowInner(props: BulkRowProps) {
  const {
    row, patch, brandRow, brands, categories, suppliers, cols,
    isActive, activeColKey, editingActive, index, dense, categoryPaths, thumbOverride,
    selected, onToggleRow, pasteIssues, highlight, errors, saved,
    onBeginEdit, onNavSelect, onOpenPicker, onCommitCell, onCancelEdit, onMove, onUndo, onEdit,
  } = props;
  const locked = lockInfo(row);
  const noCost = effectiveCost(row) === null;
  const [drawerKey, setDrawerKey] = useState<string | null>(null);
  // last click's shift state — read by onChange so the toggle stays in onChange
  // while onClick only stopPropagation (no preventDefault, no double toggle).
  const shiftRef = useRef(false);

  const commit = useCallback(
    (key: BulkFieldKey, value: unknown) => onCommitCell(row.id, key, value),
    [onCommitCell, row.id]
  );
  const undo = useCallback(() => onUndo(row.id), [onUndo, row.id]);
  const edit = useCallback(() => onEdit(row.id), [onEdit, row.id]);

  const dirty = Boolean(patch && Object.keys(patch).length > 0);
  const zebra = index % 2 === 1;
  const bg = dirty ? 'bg-amber-50' : zebra ? 'bg-slate-50' : 'bg-white';
  const thumbSrc = thumbOverride ?? row.thumbnail;

  return (
    <tr
      role="row"
      style={{ height: dense ? ROW_HEIGHT.dense : ROW_HEIGHT.normal }}
      className={cn(
        'group transition-colors',
        dirty ? 'bg-amber-50/60' : zebra ? 'bg-slate-50/50' : 'bg-white',
        'hover:bg-indigo-50/60',
        highlight && 'bg-emerald-50/40 ring-2 ring-emerald-400',
        locked.locked && 'bg-slate-50/80'
      )}
    >
      {/* sticky product column (inset-inline-start) — 36px thumb + one-line title + handle */}
      <td
        role="gridcell"
        style={{ insetInlineStart: 0, width: PRODUCT_COL_WIDTH }}
        className={cn(
          'sticky z-10 overflow-hidden border-b border-l border-slate-200 px-2 align-middle',
          "after:pointer-events-none after:absolute after:inset-y-0 after:left-0 after:w-2 after:content-['']",
          'after:bg-gradient-to-l after:from-slate-900/[0.07] after:to-transparent',
          bg,
          'group-hover:bg-indigo-50'
        )}
      >
        <div className="flex items-center gap-1.5">
          <input
            type="checkbox"
            aria-label="انتخاب ردیف"
            checked={selected}
            onChange={() => onToggleRow(row.id, shiftRef.current)}
            onClick={(e) => {
              shiftRef.current = e.shiftKey;
              e.stopPropagation();
            }}
            className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-indigo-600"
          />
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200/70">
            {thumbSrc ? (
              <img src={thumbSrc} alt="" className="h-full w-full object-cover" loading="lazy" />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Images className="h-4 w-4 text-slate-300" />
              </div>
            )}
            <button
              type="button"
              title="انتخاب تصویر شاخص"
              onClick={(e) => {
                e.stopPropagation();
                onOpenPicker(row.id, '@thumbnail', e.currentTarget.getBoundingClientRect());
              }}
              className="absolute inset-0 hidden items-center justify-center bg-slate-900/40 text-white transition-colors hover:bg-slate-900/60 group-hover:flex"
            >
              <Images className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="min-w-0 flex-1">
            {isActive && editingActive && activeColKey === 'title' ? (
              <SmartCellEditor
                row={row}
                col={{ key: 'title', label: 'عنوان', group: 'identity', kind: 'text' as const }}
                patch={patch}
                brands={brands}
                categories={categories}
                suppliers={suppliers}
                onCommit={commit}
                onCancel={onCancelEdit}
                onMove={onMove}
              />
            ) : (
              <button
                type="button"
                onClick={() => onBeginEdit(row.id, 'title')}
                className="min-w-0 flex-1 text-left text-[12px] font-bold leading-5 text-slate-800 hover:text-indigo-700"
                title={row.title ?? ''}
              >
                <span className="line-clamp-2">{row.title || '—'}</span>
              </button>
            )}
            <div className="flex items-center gap-1">
              <p className="min-w-0 flex-1 truncate text-[10px] text-slate-400" dir="ltr" title={row.handle ?? ''}>
                {row.handle}
              </p>
              {dirty && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" title="ویرایش‌شده" />}
            </div>
          </div>
        </div>
      </td>

      {cols.map((col, colIndex) => {
        const editable = isCellEditable(row, col, patch);
        const active = isActive && activeColKey === col.key;
        const cellDirty = patch !== undefined && col.key in patch && col.kind !== 'price' && col.kind !== 'jalali';
        const cellError = errors?.[col.key];
        const v = colDisplay(row, col, patch, brandRow);
        const saleRange = col.key === 'sale_enabled' ? saleDateRangeLabel(row) : '';
        const noCostHere = noCost && (col.key === 'pricing_mode' || col.key === 'supplier_cost_toman');
        const numeric = isNumericKey(col.key);
        const longText = col.kind === 'popover';
        const showUnit =
          numeric && v.text !== '—' && !/تومان/.test(v.text) &&
          col.key !== 'profit_percent' && col.key !== 'special_profit_percent';
        const pickerKind = col.kind === 'status' || col.kind === 'brand' || col.kind === 'supplier' || col.kind === 'chips';

        // ── picker columns: nav-select on click, Picker opens on dblclick / Enter / F2
        if (pickerKind) {
          const openP = (rect: DOMRect) => onOpenPicker(row.id, col.key, rect);
          const statusRaw = String(patch && 'status' in patch ? patch.status : row.status ?? '');
          const statusCls = STATUS_KEY_CLS[statusRaw] ?? 'bg-slate-100 text-slate-600';
          const brandLabel =
            v.text === '—' ? '—' : brands.some((b) => b.name === v.text) ? v.text : resolveLabelById(brands, v.text);
          const supLabel = v.text === '—' ? '—' : resolveLabelById(suppliers, v.text);
          const catIds =
            col.key === 'category_ids'
              ? (patch && 'category_ids' in patch ? (patch.category_ids as string[]) : row.categories.map((c) => c.id))
              : [];
          const displayLabel = col.key === 'supplier_id' ? supLabel : col.key === 'brand_id' ? brandLabel : v.text;
          const isEmpty =
            displayLabel === '—' ||
            displayLabel === 'نامشخص' ||
            (col.key === 'category_ids' && catIds.length === 0);
          const pasteIssue = pasteIssues?.[`${index}-${colIndex}`];
          const issueTone = pasteIssue?.tone === 'amber' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700';
          return (
            <td
              key={col.key}
              style={{ width: widthOf(col.key) }}
              className="overflow-hidden border-b border-slate-100 px-2 align-middle"
            >
              <button
                role="gridcell"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                data-cell={`${index}-${colIndex}`}
                onClick={(e) => openP(e.currentTarget.getBoundingClientRect())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'F2') {
                    e.preventDefault();
                    e.stopPropagation();
                    openP(e.currentTarget.getBoundingClientRect());
                  }
                }}
                title={
                  cellError
                    ? cellError
                    : pasteIssue
                      ? pasteIssue.text
                      : col.key === 'category_ids'
                        ? catIds.map((id) => categoryPathLabel(categoryPaths, id) || resolveLabelById(categories, id)).join('، ') ||
                          'دسته‌بندی را انتخاب کنید'
                        : displayLabel
                }
                className={cn(
                  'relative block w-full max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded-md px-1.5 py-1 text-right text-xs leading-5 transition-colors',
                  col.key === 'status'
                    ? cn(statusCls, 'inline-flex w-auto max-w-full items-center rounded-full px-2 py-0.5 b-chip font-bold')
                    : 'text-slate-700',
                  isEmpty && 'text-slate-400',
                  pasteIssue && issueTone,
                  isActive && 'bg-indigo-50/80 text-indigo-800',
                  cellDirty && 'rounded-md bg-amber-200/60 ring-1 ring-amber-400',
                  cellError && 'bg-rose-100 text-rose-700 ring-1 ring-rose-400',
                  isActive && CELL_FOCUS_RING,
                  'cursor-pointer hover:bg-indigo-50'
                )}
              >
                {cellDirty && (
                  <span className="pointer-events-none absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500" title="تغییر کرده" />
                )}
                {cellError && (
                  <span className="pointer-events-none absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-rose-500" title={cellError} />
                )}
                {col.key === 'category_ids' ? (
                  catIds.length === 0 ? (
                    <span className="text-slate-400">انتخاب کنید</span>
                  ) : (
                    <span className="flex items-center gap-1">
                      {catIds.slice(0, 2).map((id) => {
                        const full = categoryPathLabel(categoryPaths, id) || resolveLabelById(categories, id);
                        return (
                          <span
                            key={id}
                            className="b-chip max-w-24 whitespace-nowrap rounded-full bg-slate-100 px-1.5 py-0.5 text-slate-600"
                            title={full}
                          >
                            {shortPath(full.split(' › '), 2)}
                          </span>
                        );
                      })}
                      {catIds.length > 2 && (
                        <span className="b-chip text-slate-400">+{toPersianDigits(catIds.length - 2)}</span>
                      )}
                    </span>
                  )
                ) : (
                  <>
                    <span className={cn('inline-block min-w-0 max-w-full truncate', isEmpty && 'text-slate-400')}>
                      {isEmpty ? 'انتخاب کنید' : displayLabel}
                    </span>
                    <ChevronDown className="ms-0.5 h-3 w-3 shrink-0 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100" />
                  </>
                )}
              </button>
            </td>
          );
        }
        return (
          <td
            key={col.key}
            style={{ width: widthOf(col.key) }}
            className="overflow-hidden border-b border-slate-100 px-2 align-middle"
          >
            {active && editingActive ? (
              <SmartCellEditor
                row={row}
                col={col}
                patch={patch}
                brands={brands}
                categories={categories}
                suppliers={suppliers}
                onCommit={commit}
                onCancel={onCancelEdit}
                onMove={onMove}
              />
            ) : (
              <button
                role="gridcell"
                aria-selected={isActive}
                aria-disabled={!editable && !longText}
                tabIndex={isActive ? 0 : -1}
                data-cell={`${index}-${colIndex}`}
                onClick={() => {
                  if (longText && editable) setDrawerKey(col.key);
                  else if (editable) onBeginEdit(row.id, col.key);
                }}
                disabled={!editable && !longText}
                title={cellError || ((!editable && locked.locked ? (locked.reason ?? undefined) : v.note) || v.text || undefined)}
                className={cn(
                  'relative block w-full max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded-md px-1.5 py-1 text-right text-xs leading-5 transition-colors',
                  toneCls(v.tone),
                  numeric && 'tabular-nums',
                  isActive && 'bg-indigo-50/80 text-indigo-800',
                  cellDirty && 'rounded-md bg-amber-200/60 ring-1 ring-amber-400',
                  cellError && 'bg-rose-100 text-rose-700 ring-1 ring-rose-400',
                  isActive && CELL_FOCUS_RING,
                  (editable || longText) && 'cursor-pointer hover:bg-indigo-50',
                  locked.locked && 'cursor-default'
                )}
              >
                {noCostHere && (
                  <span className="me-1 inline-flex items-center rounded-full bg-indigo-100 px-1.5 py-px text-[9px] font-bold text-indigo-600">
                    جدید
                  </span>
                )}
                {cellDirty && (
                  <span className="pointer-events-none absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500" title="تغییر کرده" />
                )}
                {cellError && (
                  <span className="pointer-events-none absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-rose-500" title={cellError} />
                )}
                <span className={cn(v.tone === 'badge' && 'inline-block')}>{v.text}</span>
                {saleRange && (
                  <span className="ms-1 text-[9px] font-medium text-slate-400" dir="rtl">({saleRange})</span>
                )}
                {showUnit && <span className="ms-1 text-[9px] font-medium text-slate-400">تومان</span>}
              </button>
            )}
          </td>
        );
      })}

      {/* «ویرایش کامل» — images, FAQ, strengths/weaknesses, related products, full text (change #5) */}
      <td
        role="gridcell"
        style={{ insetInlineEnd: 0, width: ACTIONS_COL_WIDTH }}
        className={cn(
          'sticky z-10 overflow-hidden border-b border-slate-100 px-1 align-middle',
          bg,
          'group-hover:bg-indigo-50'
        )}
      >
        <div className="flex items-center justify-center gap-1">
          {saved && (
            <span
              title="ذخیره شد"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
            </span>
          )}
          {dirty && !locked.locked && (
            <button
              type="button"
              onClick={undo}
              title="بازگردانی تغییرات این ردیف"
              className="rounded-lg bg-white p-1.5 text-slate-400 ring-1 ring-slate-200 transition-colors hover:text-rose-600 hover:ring-rose-200"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={edit}
            title="ویرایش کامل محصول (تصاویر، FAQ، نقاط قوت و ضعف، محصولات مرتبط، توضیحات کامل)"
            className="rounded-lg bg-white p-1.5 text-slate-500 ring-1 ring-slate-200 transition-colors hover:text-indigo-600 hover:ring-indigo-200"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
        {locked.locked && (
          <p className="mt-0.5 truncate text-center text-[9px] font-bold text-slate-400" title={locked.reason ?? ''}>
            🔒
          </p>
        )}
      </td>

      {drawerKey &&
        createPortal(
          <LongTextDrawer
            label={HEADER_BY_KEY[drawerKey] ?? 'متن'}
            value={rawLongText(row, patch, drawerKey)}
            limit={CONTENT_LIMITS[drawerKey] ?? 600}
            onCommit={(val) => commit(drawerKey as BulkFieldKey, val)}
            onClose={() => setDrawerKey(null)}
          />,
          document.body
        )}
    </tr>
  );
}

export const BulkRow = React.memo(BulkRowInner);
