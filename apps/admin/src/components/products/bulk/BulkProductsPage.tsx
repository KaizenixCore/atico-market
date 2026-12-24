/**
 * G61-S4a — Bulk Product Table page: view + edit + review (DRY-RUN ONLY).
 *
 * ZERO WRITES by construction: the only backend calls are
 *   POST /admin/bulk-products/view (read)
 *   POST /admin/bulk-products/product?dry_run=1 (validate only)
 *   POST /admin/bulk-products/cost?dry_run=1    (validate only)
 * «ذخیره و اعمال» is visible but DISABLED (S4b enables it).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Loader2, RefreshCw, Search, CheckCircle2, AlertTriangle, ClipboardList,
  Save, LayoutGrid, Rows3, X, Info, AlignJustify, SlidersHorizontal, Plus,
  Trash2, RotateCcw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import { QuickProductModal } from './quick-product-modal';
import { isTypingTarget, shouldOpenQuickModal } from './quick-product-core';
import {
  getBrands, getCategories, getProducts, adminApiFetch,
  updateProductStatus, deleteProduct, restoreProduct, permanentlyDeleteProduct,
  type AdminBrand,
} from '@/lib/medusa-client';
import type { MedusaProduct } from '@/types/medusa';
import { listSuppliers } from '@/lib/suppliers-api';
import {
  BULK_COLUMNS,
  buildRowPayloads,
  chunkRows,
  diffPrices,
  faBulkError,
  lockInfo,
  REVIEW_CHUNK_SIZE,
  type BulkFieldKey,
  type BulkPatch,
  type BulkProductView,
} from '@/lib/bulk-table';
import { fetchBulkView, bulkProductDryRun, bulkCostDryRun, bulkCostApply } from '@/lib/bulk-table';
import {
  buildBulkRowDiff,
  buildProductUpdatePayload,
  formatBulkRowError,
  validateBulkRow,
  type BulkRowDiffEntry,
} from '@/lib/bulk-save-core';
import { runBulkWithConcurrency, DEFAULT_BULK_CONCURRENCY, type BulkFailure } from '@/lib/bulk-ops';
import { getTotalPages, buildPageItems, clampPageIndex } from '@/lib/pagination';
import {
  selectionState, summarizeBulkOutcome, formatGroupGuardFailure,
  dirtySelectedWarning, shouldWarnOnNav,
} from '@/lib/bulk-group-core';
import { ProductsBulkDeleteModal } from '@/components/products/ProductsBulkDeleteModal';
import {
  ACTIONS_COL_WIDTH, BULK_DISPLAY_COLUMNS, DEFAULT_PRESETS, DEFAULT_VISIBLE_KEYS,
  HINT_BY_KEY, PRESET_DISPLAY_KEYS, PRESET_ORDER, PRESETS,
  PRODUCT_COL_WIDTH, TOOLBAR_BTN, TOOLBAR_CHIP, headerOf, widthOf,
  type ColumnPresetId, type TableColumnDef,
} from './bulk-presets';
import { BulkRow } from './bulk-row';
import { BulkCard } from './bulk-card';
import { ColumnToggle, loadVisibleKeys } from './column-toggle';
import { isCellEditable, type BrandRow, type CategoryRow, type SupplierRow } from './bulk-cells';
import {
  buildNavGrid,
  moveArrow,
  stepRow,
  stepTab,
  type NavCell,
} from './use-grid-nav';
import { BULK_THEME_CSS, NAV_GUIDE } from './bulk-theme';
import { parseClipboardValue, readCellValue } from './bulk-editors';
import { BulkPickerModal, CategoryTreePickerModal, ImagePickerModal } from './bulk-picker-modal';
import { ProductFrameModal } from './bulk-product-frame-modal';
import { buildCategoryIndex, resolveBrandPaste, resolveCategoryPaste, resolveStatusPaste, type CatItem, type CategoryIndex } from './bulk-picker-core';
import { getProductById } from '@/lib/medusa-client';
import { absoluteUrl } from '@/lib/routes-paths';
import { toggleRowSelection } from './bulk-selection';

interface ReviewDiff {
  oldList: number | null; oldSpecial: number | null; oldPercent: number | null;
  newList: number | null; newSpecial: number | null; newPercent: number | null;
}

interface ReviewEntry {
  ok: boolean;
  errors: string[];
  diff: ReviewDiff | null;
  fieldDiffs: BulkRowDiffEntry[];
  fingerprint: string;
  time: number;
}

interface ActiveCell {
  productId: string;
  colKey: string;
  rowIndex: number;
}

type StatusFilter = 'all' | string;

/** Convert a flat category tree to a flat option list. */
function flattenCategories(cats: any[]): CategoryRow[] {
  const out: CategoryRow[] = [];
  const walk = (list: any[]) => {
    for (const c of list || []) {
      if (c?.id && c?.name) out.push({ id: c.id, name: c.name, handle: c.handle ?? '' });
      if (Array.isArray(c?.category_children)) walk(c.category_children);
    }
  };
  walk(cats);
  return out.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
}

function diffFromDryRun(row: BulkProductView, patch: BulkPatch, computed?: any): ReviewDiff {
  if (computed && typeof computed === 'object') {
    const num = (v: unknown) => (typeof v === 'number' ? v : null);
    return {
      oldList: row.variants[0]?.computed?.listToman ?? null,
      oldSpecial: row.variants[0]?.computed?.specialToman ?? null,
      oldPercent: row.variants[0]?.computed?.specialPercent ?? null,
      newList: num(computed.listToman),
      newSpecial: num(computed.specialToman),
      newPercent: num(computed.specialPercent),
    };
  }
  const d = diffPrices(row, patch);
  return d
    ? {
        oldList: d.oldList, oldSpecial: d.oldSpecial, oldPercent: d.oldPercent,
        newList: d.newList, newSpecial: d.newSpecial, newPercent: d.newPercent,
      }
    : { oldList: null, oldSpecial: null, oldPercent: null, newList: null, newSpecial: null, newPercent: null };
}

const fmtMoney = (v: number | null) => (v === null ? '—' : toPersianDigits(v.toLocaleString('en-US')));

function DiffBadge({ label, from, to }: { label: string; from: number | null; to: number | null }) {
  const same = from === to;
  return (
    <div className="flex items-center justify-between gap-2 text-[11px]">
      <span className="text-slate-400">{label}</span>
      <span className="flex items-center gap-1 font-bold">
        <span className="text-slate-500">{fmtMoney(from)}</span>
        <span className="text-slate-300">←</span>
        <span className={same ? 'text-slate-700' : 'text-indigo-600'}>{fmtMoney(to)}</span>
      </span>
    </div>
  );
}

/** G61-S4c-B2e-9a — a 400 from the bulk routes carries { message, errors:
 *  [{path, message}] }; adminApiFetch keeps `errors` on the thrown Error.
 *  Extract the FIRST field-level reason so the UI never shows the generic
 *  «دادهٔ … نامعتبر است» without saying what is wrong. */
function parseDryRunError(e: any): { field: string; message: string } {
  const errors = e?.errors;
  if (Array.isArray(errors) && errors.length > 0) {
    const first = errors[0];
    const path = String(first?.path ?? '').replace(/^rows\.\d+\.?/, '');
    return { field: path || 'ردیف', message: String(first?.message ?? '') };
  }
  return { field: 'ردیف', message: e?.message || 'خطای نامشخص.' };
}

const fmtDiffValue = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (Array.isArray(v)) return v.length === 0 ? '—' : v.join('، ');
  return String(v);
};

/** G61-S4c-B2e-9a — backend error code → the table cell that must turn red. */
const ERROR_FIELD_BY_CODE: Record<string, string> = {
  supplier_cost_required: 'supplier_cost_toman',
  supplier_cost_negative: 'supplier_cost_toman',
  shipping_cost_invalid: 'shipping_cost_toman',
  profit_percent_invalid: 'profit_percent',
  profit_fixed_toman_invalid: 'profit_fixed_toman',
  special_profit_percent_invalid: 'special_profit_percent',
  special_profit_fixed_toman_invalid: 'special_profit_fixed_toman',
  rounding_invalid: 'rounding',
  base_zero_percent_mode: 'profit_percent',
  list_price_non_positive: 'rounding',
  special_not_below_list: 'special_profit_percent',
  CATEGORY_NOT_FOUND: 'category_ids',
  STALE_ROW: 'status',
};

export function BulkProductsPage() {
  const { pushToast, toasts } = useToast();

  // ── server data ────────────────────────────────────────────────────────────
  const [rows, setRows] = useState<BulkProductView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [brands, setBrands] = useState<BrandRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);

  // G61-S4c-B2e-9b — server-side pagination + «حذف‌شده‌ها» + group operations.
  // The operations reuse the EXACT products-page API (updateProductStatus /
  // deleteProduct / restoreProduct / permanentlyDeleteProduct) via the same
  // runBulkWithConcurrency pool — no parallel logic.
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [totalCount, setTotalCount] = useState(0);
  const [deletedOnly, setDeletedOnly] = useState(false);
  const [deletedRows, setDeletedRows] = useState<MedusaProduct[]>([]);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkNotice, setBulkNotice] = useState<{
    success: number; failed: BulkFailure[];
    kind: 'publish' | 'draft' | 'delete' | 'restore' | 'permanent-delete';
  } | null>(null);
  const [showBulkDelete, setShowBulkDelete] = useState(false);
  const [permanentTargets, setPermanentTargets] = useState<MedusaProduct[] | null>(null);
  const headerCheckboxRef = useRef<HTMLInputElement | null>(null);

  const brandById = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands]);
  // G61-S4c-B2e-9a — keyed by BOTH id and name: the patch always carries the
  // brand ID (picker/select), while rows store the brand NAME in metadata.
  const brandByName = useMemo(() => {
    const m = new Map<string, { id: string; name: string; logo_url: string | null } | undefined>();
    for (const b of brands) {
      m.set(b.id, { id: b.id, name: b.name, logo_url: b.logo_url });
      m.set(b.name, { id: b.id, name: b.name, logo_url: b.logo_url });
    }
    return m;
  }, [brands]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      if (deletedOnly) {
        // G61-S4c-B2e-9b — «حذف‌شده‌ها» view: the SAME endpoint/params as the
        // products page (getProducts with onlyDeleted + server-side paging).
        const res = await getProducts({
          onlyDeleted: true, limit: pageSize, offset: pageIndex * pageSize,
        });
        setDeletedRows(res.data);
        setTotalCount(res.count);
        return;
      }
      const [view, brandRes, catRes, supRes] = await Promise.all([
        fetchBulkView({ limit: pageSize, offset: pageIndex * pageSize }),
        getBrands({ is_active: true }).catch(() => ({ data: [] as AdminBrand[] })),
        getCategories().catch(() => []),
        listSuppliers({ status: 'active', pageSize: 50 }).catch(() => ({ suppliers: [] })),
      ]);
      setRows(view.products ?? []);
      setTotalCount(view.count ?? 0);
      setBrands((brandRes.data as AdminBrand[]).map((b) => ({
        id: b.id, name: b.name, logo_url: b.logo_url,
      })));
      setCategories(flattenCategories(catRes));
      const catIdx = buildCategoryIndex(catRes as CatItem[]);
      setCategoryPaths(catIdx.paths);
      catIndexRef.current = catIdx;
      setCatIndex(catIdx);
      setSuppliers((supRes.suppliers as { id: string; name: string }[]).map((s) => ({
        id: s.id, name: s.name,
      })));
    } catch (e: any) {
      setLoadError(e?.message || 'خطا در بارگذاری فهرست محصولات');
    } finally {
      setLoading(false);
    }
  }, [deletedOnly, pageSize, pageIndex]);

  useEffect(() => {
    void load();
  }, [load]);

  // ── edit / review state ────────────────────────────────────────────────────
  type EditOp = { productId: string; key: BulkFieldKey; prev: unknown; next: unknown };
  const [patches, setPatches] = useState<Record<string, BulkPatch>>({});
  const [reviews, setReviews] = useState<Record<string, ReviewEntry>>({});
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [reviewRunning, setReviewRunning] = useState(false);
  const [lastReview, setLastReview] = useState<{ time: number; ok: number; err: number } | null>(null);
  // G61-S4c-A — nav/edit modes, session undo/redo stack, ⌨ guide, grid container.
  const [editing, setEditing] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [history, setHistory] = useState<EditOp[]>([]);
  const [redoStack, setRedoStack] = useState<EditOp[]>([]);
  const gridRef = useRef<HTMLDivElement | null>(null);
  // G61-S4c-B1 — picker host + category breadcrumb paths + local thumbnail preview.
  const [categoryPaths, setCategoryPaths] = useState<Record<string, string[]>>({});
  const [pickerCell, setPickerCell] = useState<{ productId: string; colKey: string } | null>(null);
  const [catIndex, setCatIndex] = useState<CategoryIndex | null>(null);
  const [thumbPreview, setThumbPreview] = useState<Record<string, string>>({});
  // A3 — row selection (checkbox column / Shift-range / Ctrl+A) + paste feedback
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pasteIssues, setPasteIssues] = useState<Record<string, { tone: 'rose' | 'amber'; text: string }>>({});
  const lastSelRef = useRef<string | null>(null);
  const catIndexRef = useRef<CategoryIndex | null>(null);
  // latest committed patches, read by commitCell WITHOUT identity churn
  const patchesRef = useRef<Record<string, BulkPatch>>(patches);
  patchesRef.current = patches;

  const dirtyCount = Object.keys(patches).length;

  // G61-S4c-B2e-9a — save pipeline state: green ticks for saved rows, precise
  // per-cell red errors, and the in-flight flag for the «ذخیره و اعمال» button.
  const [saving, setSaving] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set());
  const [rowErrors, setRowErrors] = useState<Record<string, Record<string, string>>>({});

  const fieldLabel = useCallback(
    (key: string) => BULK_COLUMNS.find((c) => c.key === key)?.label ?? key,
    []
  );
  const bulkDeps = useMemo(
    () => ({ brands, categories, suppliers, brandByName, fieldLabel }),
    [brands, categories, suppliers, brandByName, fieldLabel]
  );

  const commitCell = useCallback((productId: string, key: BulkFieldKey, value: unknown) => {
    const prev = (patchesRef.current?.[productId] as BulkPatch | undefined)?.[key];
    setPatches((p) => ({
      ...p,
      [productId]: { ...(p[productId] ?? {}), [key]: value },
    }));
    // edit invalidates any previous review for this row
    setReviews((p) => {
      if (!(productId in p)) return p;
      const next = { ...p };
      delete next[productId];
      return next;
    });
    // G61-S4c-B2e-9a — a fresh edit clears the cell's red error + the saved tick
    setRowErrors((p) => {
      if (!(productId in p)) return p;
      const next = { ...p };
      const fields = { ...next[productId] };
      delete fields[key];
      if (Object.keys(fields).length === 0) delete next[productId];
      else next[productId] = fields;
      return next;
    });
    setSavedIds((p) => {
      if (!p.has(productId)) return p;
      const n = new Set(p);
      n.delete(productId);
      return n;
    });
    setHistory((h) => [...h.slice(-199), { productId, key, prev, next: value }]);
    setRedoStack([]);
  }, []);

  const applyPatchOp = useCallback((op: EditOp, forward: boolean) => {
    const value = forward ? op.next : op.prev;
    setPatches((p) => {
      const rowPatch = { ...(p[op.productId] ?? {}) };
      if (value === undefined) delete rowPatch[op.key];
      else rowPatch[op.key] = value;
      return { ...p, [op.productId]: rowPatch };
    });
    setReviews((p) => {
      if (!(op.productId in p)) return p;
      const next = { ...p };
      delete next[op.productId];
      return next;
    });
  }, []);

  const undoEdit = useCallback(() => {
    const last = history[history.length - 1];
    if (!last) {
      pushToast('چیزی برای لغو نیست', 'error');
      return;
    }
    setHistory((h) => h.slice(0, -1));
    setRedoStack((r) => [...r, last]);
    applyPatchOp(last, false);
  }, [history, applyPatchOp, pushToast]);

  const redoEdit = useCallback(() => {
    const last = redoStack[redoStack.length - 1];
    if (!last) {
      pushToast('چیزی برای اعمال مجدد نیست', 'error');
      return;
    }
    setRedoStack((r) => r.slice(0, -1));
    setHistory((h) => [...h, last]);
    applyPatchOp(last, true);
  }, [redoStack, applyPatchOp, pushToast]);

  const undoRow = useCallback((productId: string) => {
    setPatches((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    setReviews((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    setRowErrors((prev) => {
      if (!(productId in prev)) return prev;
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    setSavedIds((prev) => {
      if (!prev.has(productId)) return prev;
      const n = new Set(prev);
      n.delete(productId);
      return n;
    });
    setHistory((h) => h.filter((op) => op.productId !== productId));
    setRedoStack((r) => r.filter((op) => op.productId !== productId));
    setActiveCell((c) => (c?.productId === productId ? null : c));
  }, []);

  const clearAll = useCallback(() => {
    setPatches({});
    setReviews({});
    setRowErrors({});
    setSavedIds(new Set());
    setActiveCell(null);
    setLastReview(null);
    setHistory([]);
    setRedoStack([]);
    setEditing(false);
  }, []);

  // (cancelEdit — the Esc handler — is defined further down after cols/filteredRows.)

  // ── filters ────────────────────────────────────────────────────────────────
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const [visibleKeys, setVisibleKeys] = useState<string[]>(() => loadVisibleKeys(DEFAULT_VISIBLE_KEYS));
  // G61-S4b (UI only): column preset tabs (default «پایه + قیمت»), density toggle,
  // mobile filter drawer and «ویرایش کامل» navigation (changes #2/#5/#6/#8).
  const [activePresets, setActivePresets] = useState<ColumnPresetId[]>(DEFAULT_PRESETS);
  const [dense, setDense] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const navigate = useNavigate();
  // G61-S4c-B2d-B — Full-Product iframe modal state (create when id === null).
  const [frame, setFrame] = useState<{ id: string | null; tab: string | null; dirty: boolean; values?: Record<string, any> | null } | null>(null);
  /** G61-S4c-B3 — Quick-Create modal (Alt+N). */
  const [quickOpen, setQuickOpen] = useState(false);
  /** G61-S4c-B2e-9c — quick-EDIT modal target (row pencil / card button). */
  const [quickEdit, setQuickEdit] = useState<{ id: string; title: string } | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  void navigate; // kept for in-app links; the row action now opens the modal instead
  const togglePreset = useCallback((id: ColumnPresetId) => {
    // exactly ONE active preset (radio); clicking it again → manual «ستون‌ها» mode
    if (activePresets.length === 1 && activePresets[0] === id) {
      setActivePresets([]);
      return;
    }
    setVisibleKeys(PRESET_DISPLAY_KEYS[id].filter((k) => DEFAULT_VISIBLE_KEYS.includes(k)));
    setActivePresets([id]);
  }, [activePresets]);
  // <768px → automatic card view (change #8); nothing may overflow at 360px.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => { if (window.innerWidth < 768) setViewMode('cards'); };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const filteredRows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && !r.categories.some((c) => c.id === categoryFilter)) return false;
      if (brandFilter !== 'all') {
        const id = r.content?.brand_name;
        if (typeof id !== 'string' || !brandByName.has(id)) return false;
      }
      if (incompleteOnly && r.completeness?.missing?.length === 0) return false;
      if (needle) {
        const hay = `${r.title ?? ''} ${r.handle ?? ''} ${(r.variants[0]?.sku) ?? ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [rows, q, statusFilter, categoryFilter, brandFilter, incompleteOnly, brandByName]);

  const cols = useMemo(() => BULK_DISPLAY_COLUMNS.filter((c) => visibleKeys.includes(c.key)), [visibleKeys]);

  // ── G61-S4c-A keyboard nav: pure grid core (use-grid-nav.ts) ──────────────
  const navGrid = useMemo(
    () =>
      buildNavGrid(filteredRows.length, cols.length, (r, c) =>
        isCellEditable(filteredRows[r], cols[c], patches[filteredRows[r].id])
      ),
    [filteredRows, cols, patches]
  );

  const cellIndexOf = useCallback(
    (cell: ActiveCell): NavCell | null => {
      const r = filteredRows.findIndex((x) => x.id === cell.productId);
      const c = cols.findIndex((x) => x.key === cell.colKey);
      return r === -1 || c === -1 ? null : { row: r, col: c };
    },
    [filteredRows, cols]
  );

  const makeCell = useCallback(
    (next: NavCell): ActiveCell | null => {
      const row = filteredRows[next.row];
      const col = cols[next.col];
      return row && col ? { productId: row.id, colKey: col.key, rowIndex: next.row } : null;
    },
    [filteredRows, cols]
  );

  const beginEdit = useCallback((productId: string, colKey: string) => {
    setActiveCell((cur) => ({
      productId, colKey,
      rowIndex: cur?.productId === productId ? cur.rowIndex : 0,
    }));
    setEditing(true);
  }, []);

  /** Click on a cell = select it (nav mode) without mounting an editor. */
  const navSelect = useCallback((productId: string, colKey: string) => {
    setActiveCell((cur) => ({
      productId, colKey,
      rowIndex: cur?.productId === productId ? cur.rowIndex : 0,
    }));
    setEditing(false);
  }, []);

  const toggleRow = useCallback((productId: string, shift: boolean) => {
    setSelectedIds((prev) => {
      const { next, last } = toggleRowSelection(
        prev, productId, shift, filteredRows.map((r) => r.id), lastSelRef.current
      );
      lastSelRef.current = last;
      return next;
    });
  }, [filteredRows]);

  const selState = selectionState(selectedIds, filteredRows.map((r) => r.id));
  const toggleAll = useCallback(() => {
    setSelectedIds(selState.allSelected ? new Set() : new Set(filteredRows.map((r) => r.id)));
  }, [selState.allSelected, filteredRows]);
  // G61-S4c-B2e-9b — header checkbox three-state (indeterminate = some selected)
  useEffect(() => {
    if (headerCheckboxRef.current) headerCheckboxRef.current.indeterminate = selState.indeterminate;
  }, [selState.indeterminate]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    lastSelRef.current = null;
  }, []);

  // ── G61-S4c-B2e-9b — dirty-guarded navigation (page / page-size / filter) ──
  const guardedNav = useCallback(
    (fn: () => void) => {
      if (shouldWarnOnNav(dirtyCount)) {
        // eslint-disable-next-line no-alert
        if (!window.confirm('تغییرات ذخیره‌نشده دارید. بدون ذخیره ادامه می‌دهید؟')) return;
      }
      fn();
    },
    [dirtyCount]
  );

  const totalPages = getTotalPages(totalCount, pageSize);
  const goToPage = useCallback(
    (next: number) => guardedNav(() => setPageIndex(clampPageIndex(next, totalPages))),
    [guardedNav, totalPages]
  );
  const changePageSize = useCallback(
    (next: number) => guardedNav(() => { setPageSize(next); setPageIndex(0); }),
    [guardedNav]
  );
  const guardedFilter = useCallback(
    (setter: (v: any) => void) => (v: any) => guardedNav(() => setter(v)),
    [guardedNav]
  );

  // ── G61-S4c-B2e-9b — group operations: EXACT products-page API + pool ──────
  const runGroupOp = useCallback(async (
    kind: 'publish' | 'draft' | 'delete' | 'restore' | 'permanent-delete',
    explicitIds?: string[]
  ) => {
    if (bulkRunning) return;
    const targetIds = explicitIds ?? [...selectedIds];
    if (targetIds.length === 0) return;
    if (!explicitIds) {
      // Dirty guard: a selected row with unsaved changes must be saved/cancelled first.
      const warn = dirtySelectedWarning(selectedIds, patches);
      if (warn) {
        pushToast(warn, 'error');
        return;
      }
    }
    const items = deletedOnly
      ? deletedRows.filter((p) => targetIds.includes(p.id)).map((p) => ({ id: p.id, name: p.title }))
      : rows.filter((r) => targetIds.includes(r.id)).map((r) => ({ id: r.id, name: r.title ?? r.id }));
    if (items.length === 0) return;
    const verb: Record<string, string> = {
      publish: 'انتشار', draft: 'غیرفعال‌سازی', delete: 'حذف',
      restore: 'بازیابی', 'permanent-delete': 'حذف دائمی',
    };
    setBulkRunning(true);
    setBulkProgress({ done: 0, total: items.length });
    setBulkNotice(null);
    try {
      const outcome = await runBulkWithConcurrency(
        items,
        async (item) => {
          if (kind === 'publish') await updateProductStatus(item.id, 'published');
          else if (kind === 'draft') await updateProductStatus(item.id, 'draft');
          else if (kind === 'delete') await deleteProduct(item.id);
          else if (kind === 'restore') await restoreProduct(item.id);
          else await permanentlyDeleteProduct(item.id);
        },
        DEFAULT_BULK_CONCURRENCY,
        (done, total) => setBulkProgress({ done, total })
      );
      if (outcome.failed.length === 0) {
        pushToast(`${verb[kind]} با موفقیت انجام شد`, 'success');
        setBulkNotice(null);
        setSelectedIds(new Set());
        lastSelRef.current = null;
      } else {
        setBulkNotice({ success: outcome.succeeded.length, failed: outcome.failed, kind });
        pushToast(summarizeBulkOutcome(outcome.succeeded.length, outcome.failed.length), 'error');
        // keep the blocked rows selected so «تلاش مجدد» can retry them
        setSelectedIds(new Set(outcome.failed.map((f) => f.id)));
      }
      if (deletedOnly) void load();
      else void load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطای نامشخص', 'error');
    } finally {
      setBulkRunning(false);
      setBulkProgress(null);
      setShowBulkDelete(false);
      setPermanentTargets(null);
    }
  }, [bulkRunning, selectedIds, patches, deletedOnly, deletedRows, rows, load, pushToast]);

  // ── G61-S4c-B2d-B: Full-Product modal (iframe) — open / navigate / react ───
  const openFrame = useCallback(
    (productId: string | null, tab: string | null = null, values?: Record<string, any> | null) => {
      setFrame((cur) => ({ id: productId, tab: tab ?? cur?.tab ?? null, dirty: false, values: values ?? null }));
      setActiveCell(null);
      setEditing(false);
    },
    []
  );
  /**
   * G61-S4c-B2e-9c — row pencil / card button → the QUICK modal in EDIT mode.
   * A dirty row is guarded with the same «اول ذخیره یا لغو کنید» warning; the
   * full form stays reachable from the modal's «فرم کامل» fallback (openFrame).
   */
  const goEdit = useCallback((productId: string) => {
    const p = patches[productId];
    if (p && Object.keys(p).length > 0) {
      if (!window.confirm('اول ذخیره یا لغو کنید — این ردیف تغییرات ذخیره‌نشده دارد.')) return;
    }
    const row = filteredRows.find((r) => r.id === productId);
    setQuickEdit({ id: productId, title: row?.title ?? '' });
  }, [patches, filteredRows]);

  /** update: refetch exactly ONE row through the existing read endpoint. */
  const refetchRow = useCallback(async (id: string) => {
    try {
      const v = await fetchBulkView({ ids: [id], limit: 1 });
      const fresh = v.products?.[0];
      if (fresh) setRows((prev) => prev.map((r) => (r.id === id ? fresh : r)));
    } catch {
      /* keep the old row on failure */
    }
  }, []);

  /** create: fetch the new product and PREPEND it. The FULL form keeps the frame
   *  modal on the created product; the QUICK modal passes openFrame:false so it
   *  never opens the big form after a quick save (G61-S4c-B2e-3a). */
  const insertRowTop = useCallback(async (id: string, opts?: { openFrame?: boolean }) => {
    try {
      const v = await fetchBulkView({ ids: [id], limit: 1 });
      const fresh = v.products?.[0];
      if (fresh) {
        setRows((prev) => [fresh, ...prev.filter((r) => r.id !== id)]);
        if (opts?.openFrame !== false) setFrame({ id, tab: null, dirty: false });
      }
    } catch {
      /* nothing inserted on failure */
    }
  }, []);

  const frameIndex = frame?.id ? filteredRows.findIndex((r) => r.id === frame.id) : -1;
  const framePrev = useCallback(() => {
    if (!frame || frameIndex <= 0) return;
    if (frame.dirty && !window.confirm('تغییرات ذخیره‌نشده دارید. بدون ذخیره به ردیف قبلی بروید؟')) return;
    setFrame({ id: filteredRows[frameIndex - 1].id, tab: frame.tab, dirty: false });
  }, [frame, frameIndex, filteredRows]);
  const frameNext = useCallback(() => {
    if (!frame || frameIndex === -1 || frameIndex >= filteredRows.length - 1) return;
    if (frame.dirty && !window.confirm('تغییرات ذخیره‌نشده دارید. بدون ذخیره به ردیف بعدی بروید؟')) return;
    setFrame({ id: filteredRows[frameIndex + 1].id, tab: frame.tab, dirty: false });
  }, [frame, frameIndex, filteredRows]);
  const closeFrame = useCallback(() => {
    if (frame?.dirty && !window.confirm('تغییرات ذخیره‌نشده دارید. بدون ذخیره ببندید؟')) return;
    setFrame(null);
  }, [frame]);

  // G61-S4c-B3 — Ctrl+N is reserved by Chrome (cannot be captured), so the
  // Quick-Create modal opens with Alt+N (event.code, works on fa/Mac layouts)
  // and with a bare "N" only while idle. Listener registered exactly once.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const open = shouldOpenQuickModal(
        { altKey: e.altKey, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey },
        { typing: isTypingTarget(document.activeElement), modalOpen: quickOpen || frame !== null || quickEdit !== null }
      );
      if (!open) return;
      e.preventDefault();
      setQuickOpen(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [quickOpen, frame, quickEdit]);

  const focusNavCell = useCallback(
    (next: NavCell) => {
      setActiveCell({ productId: filteredRows[next.row].id, colKey: cols[next.col].key, rowIndex: next.row });
      setEditing(false);
      requestAnimationFrame(() => {
        const el = gridRef.current?.querySelector?.(`[data-cell="${next.row}-${next.col}"]`) as HTMLElement | null;
        el?.focus();
      });
    },
    [filteredRows, cols]
  );

  /** Editor keys (Enter/Tab/Arrows inside the input) — editable-aware moves. */
  const moveEditor = useCallback(
    (dir: 'next' | 'prev' | 'down' | 'up') => {
      setActiveCell((cur) => {
        if (!cur) return null;
        const here = cellIndexOf(cur);
        if (!here) return cur;
        const next =
          dir === 'next'
            ? stepTab(navGrid, here, 1)
            : dir === 'prev'
              ? stepTab(navGrid, here, -1)
              : dir === 'down'
                ? stepRow(navGrid, here, 1)
                : stepRow(navGrid, here, -1);
        return next ? makeCell(next) ?? cur : cur;
      });
    },
    [cellIndexOf, navGrid, makeCell]
  );

  const fillDown = useCallback(() => {
    const cur = activeCell ? cellIndexOf(activeCell) : null;
    if (!cur || cur.row <= 0) {
      pushToast('ردیف بالایی وجود ندارد', 'error');
      return;
    }
    const col = cols[cur.col];
    const src = filteredRows[cur.row - 1];
    const target = filteredRows[cur.row];
    if (!col || !src || !target) return;
    const v = readCellValue(src, patches[src.id], col.key as BulkFieldKey);
    if (v === undefined || v === null || v === '') {
      pushToast('مقدار سلول بالایی خالی است', 'error');
      return;
    }
    if (!isCellEditable(target, col, patches[target.id])) {
      pushToast('سلول هدف قابل ویرایش نیست', 'error');
      return;
    }
    commitCell(target.id, col.key as BulkFieldKey, v);
  }, [activeCell, cellIndexOf, cols, filteredRows, patches, commitCell, pushToast]);

  /** Multi-cell TSV paste (Excel / Google Sheets). Invalid cells → Persian toast. */
  const pasteClipboard = useCallback(async () => {
    const cur = activeCell ? cellIndexOf(activeCell) : null;
    if (!cur) {
      pushToast('ابتدا یک سلول را انتخاب کنید', 'error');
      return;
    }
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      pushToast('دسترسی به کلیپ‌بورد نیست', 'error');
      return;
    }
    if (!text || text.trim() === '') return;
    const lines = text.replace(/\r/g, '').split('\n');
    let applied = 0;
    let invalid = 0;
    let truncated = false;
    const issues: Record<string, { tone: 'rose' | 'amber'; text: string }> = {};
    setPasteIssues({});
    for (let ri = 0; ri < lines.length; ri++) {
      const gridRow = cur.row + ri;
      if (gridRow >= filteredRows.length) {
        truncated = true;
        invalid += lines.length - ri;
        break;
      }
      const row = filteredRows[gridRow];
      const cells = lines[ri].split('\t');
      for (let ci = 0; ci < cells.length; ci++) {
        const gridCol = cur.col + ci;
        if (gridCol >= cols.length) {
          invalid++;
          continue;
        }
        const col = cols[gridCol];
        if (!isCellEditable(row, col, patches[row.id])) {
          invalid++;
          continue;
        }
        const cellKey = `${gridRow}-${gridCol}`;
        let value: unknown = null;
        let issue: { tone: 'rose' | 'amber'; text: string } | null = null;
        // picker columns: paste maps via normalization to ids (A3)
        if (col.kind === 'status') {
          const r = resolveStatusPaste(cells[ci]);
          if (r.ok === 'ok') value = r.value;
          else issue = { tone: r.ok === 'amb' ? 'amber' : 'rose', text: r.ok === 'amb' ? 'مبهم؛ با مسیر وارد کنید' : `پیدا نشد: ${cells[ci].trim()}` };
        } else if (col.kind === 'brand') {
          const r = resolveBrandPaste(cells[ci], brands);
          if (r.ok === 'ok') value = r.value;
          else issue = { tone: r.ok === 'amb' ? 'amber' : 'rose', text: r.ok === 'amb' ? 'مبهم؛ با مسیر وارد کنید' : `پیدا نشد: ${cells[ci].trim()}` };
        } else if (col.kind === 'supplier') {
          const r = resolveBrandPaste(cells[ci], suppliers);
          if (r.ok === 'ok') value = r.value;
          else issue = { tone: r.ok === 'amb' ? 'amber' : 'rose', text: r.ok === 'amb' ? 'مبهم؛ با مسیر وارد کنید' : `پیدا نشد: ${cells[ci].trim()}` };
        } else if (col.kind === 'chips') {
          const r = catIndexRef.current ? resolveCategoryPaste(cells[ci], catIndexRef.current) : { ok: 'miss', text: cells[ci] as 'miss' === undefined ? '' : cells[ci] } as unknown as ReturnType<typeof resolveCategoryPaste>;
          if (r.ok === 'ok') value = r.value;
          else issue = { tone: r.ok === 'amb' ? 'amber' : 'rose', text: r.ok === 'amb' ? 'مبهم؛ با مسیر وارد کنید' : `پیدا نشد: ${cells[ci].trim()}` };
        } else {
          const parsed = parseClipboardValue(row, col, cells[ci], brands, categories, suppliers);
          if (!parsed.ok) issue = { tone: 'rose', text: parsed.reason };
          else value = parsed.value;
        }
        if (issue) {
          issues[cellKey] = issue;
          invalid++;
          continue;
        }
        commitCell(row.id, col.key as BulkFieldKey, value);
        applied++;
      }
    }
    if (Object.keys(issues).length > 0) setPasteIssues(issues);
    if (applied > 0) pushToast(`${toPersianDigits(applied)} سلول چسبانده شد`, 'success');
    if (invalid > 0) pushToast(`${toPersianDigits(invalid)} سلول نامعتبر/غیرقابل‌ویرایش رد شد`, 'error');
    if (truncated) pushToast('برخی از ردیف‌ها بیرون جدول بودند', 'error');
  }, [activeCell, cellIndexOf, cols, filteredRows, patches, brands, categories, suppliers, commitCell, pushToast]);

  /** Grid-level keyboard: RTL arrows, Tab (skip read-only), Enter/F2, undo/redo, D, V. */
  const PICKER_KINDS = useCallback(
    (col: TableColumnDef) => col.kind === 'status' || col.kind === 'brand' || col.kind === 'supplier' || col.kind === 'chips',
    []
  );

  const openPickerFor = useCallback((productId: string, colKey: string) => {
    setActiveCell((cur) => ({ productId, colKey, rowIndex: cur?.productId === productId ? cur.rowIndex : 0 }));
    setPickerCell({ productId, colKey });
    setEditing(false);
  }, []);

  const pickerCommit = useCallback(
    (value: unknown) => {
      if (!pickerCell) return;
      if (pickerCell.colKey === '@thumbnail') {
        const url = String(value ?? '');
        if (url) {
          setThumbPreview((prev) => ({ ...prev, [pickerCell.productId]: url }));
          pushToast('تصویر شاخص فقط پیش‌نمایش است؛ ثبت نهایی در S4c-B2', 'success');
        }
        setPickerCell(null);
        return;
      }
      commitCell(pickerCell.productId, pickerCell.colKey as BulkFieldKey, value);
      setPickerCell(null);
    },
    [pickerCell, commitCell, pushToast]
  );

  /** Multi-select toggle for category_ids — keeps the picker open. */
  const toggleCategory = useCallback(
    (value: unknown) => {
      if (!pickerCell || pickerCell.colKey !== 'category_ids') return;
      const id = String(value);
      const row = rows.find((r) => r.id === pickerCell.productId);
      const cur = (patches[pickerCell.productId]?.category_ids as string[] | undefined) ?? row?.categories.map((c) => c.id) ?? [];
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      commitCell(pickerCell.productId, 'category_ids', next);
    },
    [pickerCell, rows, patches, commitCell]
  );

  /** Thumbnail gallery options — existing GET only (getProductById → *images). */
  const [thumbOptions, setThumbOptions] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    if (!pickerCell || pickerCell.colKey !== '@thumbnail') {
      setThumbOptions([]);
      return;
    }
    let alive = true;
    const productId = pickerCell.productId;
    void (async () => {
      const row = rows.find((r) => r.id === productId);
      const urls: string[] = [];
      if (row?.thumbnail) urls.push(row.thumbnail);
      try {
        const p = await getProductById(productId);
        const imgs = (p as unknown as { images?: { url?: string }[] }).images ?? [];
        for (const im of imgs) if (im?.url) urls.push(im.url);
      } catch {
        /* keep whatever we already have (thumbnail only) */
      }
      const uniq = urls.filter((u, i) => urls.indexOf(u) === i);
      if (alive) setThumbOptions(uniq.map((u) => ({ value: u, label: u.split('/').pop() || u })));
    })();
    return () => {
      alive = false;
    };
  }, [pickerCell, rows]);

  const onGridKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod || e.altKey) {
        if (mod) {
          const k = e.key.toLowerCase();
          if (k === 'z' && !e.shiftKey) { e.preventDefault(); undoEdit(); return; }
          if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redoEdit(); return; }
          if (k === 'd') { e.preventDefault(); fillDown(); return; }
          if (k === 'v') { e.preventDefault(); void pasteClipboard(); return; }
          if (k === 'a' && !e.shiftKey) { e.preventDefault(); toggleAll(); return; }
        }
        return;
      }
      if (editing) return; // the mounted editor owns its keys
      const cur = activeCell ? cellIndexOf(activeCell) : null;
      if (!cur) return;
      let next: NavCell | null = null;
      switch (e.key) {
        case 'ArrowLeft': next = moveArrow(navGrid, cur, 'left'); break;
        case 'ArrowRight': next = moveArrow(navGrid, cur, 'right'); break;
        case 'ArrowUp': next = moveArrow(navGrid, cur, 'up'); break;
        case 'ArrowDown': next = moveArrow(navGrid, cur, 'down'); break;
        case 'Tab': next = stepTab(navGrid, cur, e.shiftKey ? -1 : 1); break;
        case 'Enter':
        case 'F2':
          e.preventDefault();
          if (PICKER_KINDS(cols[cur.col])) {
            const btn = gridRef.current?.querySelector?.(`[data-cell="${cur.row}-${cur.col}"]`) as HTMLElement | null;
            if (btn && activeCell) openPickerFor(activeCell.productId, cols[cur.col].key);
          } else {
            setEditing(true);
          }
          return;
        default:
          if (e.key.length === 1 && !e.shiftKey) {
            if (PICKER_KINDS(cols[cur.col])) return; // direct typing disabled on picker columns
            // type-to-edit: keep the typed character by seeding the fresh input
            e.preventDefault();
            setEditing(true);
            requestAnimationFrame(() => {
              const input = gridRef.current?.querySelector?.('.bulk-edit-input') as HTMLInputElement | null;
              if (input) {
                const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
                if (setter) setter.call(input, e.key);
                input.focus();
                input.dispatchEvent(new Event('input', { bubbles: true }));
              }
            });
          }
          return;
      }
      e.preventDefault();
      if (next && (next.row !== cur.row || next.col !== cur.col)) focusNavCell(next);
    },
    [editing, activeCell, cellIndexOf, navGrid, moveArrow, stepTab, focusNavCell, undoEdit, redoEdit, fillDown, pasteClipboard, PICKER_KINDS, openPickerFor, toggleAll]
  );

  /** Esc exits the editor and returns focus to the cell button (value kept). */
  const cancelEdit = useCallback(() => {
    setEditing(false);
    requestAnimationFrame(() => {
      let target: HTMLElement | null = null;
      if (activeCell !== null) {
        const r = filteredRows.findIndex((x) => x.id === activeCell.productId);
        const c = cols.findIndex((x) => x.key === activeCell.colKey);
        if (r !== -1 && c !== -1) {
          target = gridRef.current?.querySelector?.(`[data-cell="${r}-${c}"]`) as HTMLElement | null;
        }
      }
      target?.focus();
    });
  }, [activeCell, filteredRows, cols]);

  // clear the active cell when the filter/view changes so the editor never
  // points at a row that left the grid
  useEffect(() => {
    setActiveCell((c) => {
      if (!c) return c;
      const still = filteredRows.some((r) => r.id === c.productId);
      return still ? c : null;
    });
  }, [filteredRows]);

  // unsaved-changes guards (NO useBlocker — the app uses <BrowserRouter>, a
  // classic router; useBlocker requires a data router and THROWS at render
  // time under BrowserRouter, which blank-screened /products/bulk in g61-s4a).
  // Guard 1: tab close / refresh (beforeunload).
  // Guard 2: in-app nav — block anchor clicks (sidebar NavLinks, internal
  // links) with a window.confirm; the codebase's established pattern.
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dirtyCount === 0 || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = (e.target as Element | null)?.closest?.('a');
      if (!target) return;
      const href = target.getAttribute('href') || '';
      if (!href || href.startsWith('#')) return;
      if (!window.confirm('تغییرات ذخیره‌نشده دارید. بدون ذخیره خارج می‌شوید؟')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('click', onDocClick, true);
    return () => document.removeEventListener('click', onDocClick, true);
  }, [dirtyCount]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirtyCount > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirtyCount]);

  // ── «بررسی» — LOCAL validate + chunked DRY-RUN + per-field diff panel ─────
  const runReview = useCallback(async () => {
    const dirtyIds = Object.keys(patches);
    if (dirtyIds.length === 0) {
      pushToast('اول یک سلول را ویرایش کنید', 'error');
      return;
    }
    const rowsById = new Map(rows.map((r) => [r.id, r]));
    const rowIndexById = new Map(filteredRows.map((r, i) => [r.id, i]));
    const payloads = dirtyIds.map((id) => {
      const row = rowsById.get(id)!;
      const { errors, normalized } = validateBulkRow(row, patches[id], bulkDeps);
      return { id, row, p: buildRowPayloads(row, normalized, brandByName), localErrors: errors };
    });

    setReviewRunning(true);
    const productRows = payloads.map((x) => x.p.product).filter((x): x is NonNullable<typeof x> => x !== null);
    const costRows = payloads.map((x) => x.p.cost).filter((x): x is NonNullable<typeof x> => x !== null);

    const errByProduct = new Map<string, string[]>();
    const computedByProduct = new Map<string, any>();

    try {
      // product dry-run (chunks of 50)
      for (const chunk of chunkRows(productRows, REVIEW_CHUNK_SIZE)) {
        try {
          const res = await bulkProductDryRun(chunk);
          for (const err of res.row_errors ?? []) {
            const pid = err.client_key ?? err.product_id ?? '';
            const list = errByProduct.get(pid) ?? [];
            const code = err.code ?? '';
            list.push(`${faBulkError(code)} (${code})`);
            (err.errors ?? []).forEach((c) => list.push(faBulkError(c)));
            errByProduct.set(pid, list);
          }
        } catch (e: any) {
          const parsed = parseDryRunError(e);
          chunk.forEach((r) => {
            const pid = r.product_id;
            const list = errByProduct.get(pid) ?? [];
            list.push(formatBulkRowError(rowIndexById.get(pid) ?? 0, fieldLabel(parsed.field), parsed.message));
            errByProduct.set(pid, list);
          });
        }
      }

      // cost dry-run (chunks of 50)
      for (const chunk of chunkRows(costRows, REVIEW_CHUNK_SIZE)) {
        try {
          const res = await bulkCostDryRun(chunk);
          for (const okRow of res.ok ?? []) {
            if (okRow.product_id) computedByProduct.set(okRow.product_id, okRow.computed);
          }
          for (const err of res.row_errors ?? []) {
            const pid = err.product_id ?? '';
            const list = errByProduct.get(pid) ?? [];
            const code = err.code ?? '';
            list.push(`${faBulkError(code)} (${code})`);
            (err.errors ?? []).forEach((c) => list.push(faBulkError(c)));
            errByProduct.set(pid, list);
          }
        } catch (e: any) {
          const parsed = parseDryRunError(e);
          for (const r of chunk) {
            const list = errByProduct.get(r.product_id) ?? [];
            list.push(formatBulkRowError(rowIndexById.get(r.product_id) ?? 0, fieldLabel(parsed.field), parsed.message));
            errByProduct.set(r.product_id, list);
          }
        }
      }
    } finally {
      setReviewRunning(false);
    }

    const nextReviews: Record<string, ReviewEntry> = {};
    const nextRowErrors: Record<string, Record<string, string>> = {};
    let okCount = 0;
    let errCount = 0;
    for (const { id, row, p, localErrors } of payloads) {
      const rowIndex = rowIndexById.get(id) ?? 0;
      const localMsgs = localErrors.map((le) => formatBulkRowError(rowIndex, fieldLabel(le.field), le.message));
      for (const le of localErrors) {
        nextRowErrors[id] = { ...(nextRowErrors[id] ?? {}), [le.field]: le.message };
      }
      const errs = [...localMsgs, ...(errByProduct.get(id) ?? [])];
      const ok = errs.length === 0;
      if (ok) okCount++;
      else errCount++;
      nextReviews[id] = {
        ok,
        errors: errs,
        diff: diffFromDryRun(row, patches[id], computedByProduct.get(id)),
        fieldDiffs: buildBulkRowDiff(row, patches[id], bulkDeps),
        fingerprint: p.fingerprint,
        time: Date.now(),
      };
    }
    setReviews(nextReviews);
    setRowErrors(nextRowErrors);
    setLastReview({ time: Date.now(), ok: okCount, err: errCount });
    pushToast(
      okCount > 0 && errCount === 0
        ? `بررسی انجام شد؛ ${toPersianDigits(okCount)} ردیف سالم (هیچ نوشته‌ای روی سرور انجام نشد)`
        : `${toPersianDigits(errCount)} ردیف خطا دارد`, okCount > 0 && errCount === 0 ? 'success' : 'error'
    );
  }, [patches, rows, filteredRows, brandByName, bulkDeps, fieldLabel, pushToast]);

  // ── «ذخیره و اعمال» — only DIRTY rows; product fields via the EXISTING
  //    POST /admin/products/:id (8j format categories:[{id}]), cost fields via
  //    the EXISTING bulk cost route's apply=1. Success → green tick + dirty
  //    cleared + refetch; failure → «ردیف X — فیلد Y: دلیل» + red cells. ─────
  const applyChanges = useCallback(async () => {
    const dirtyIds = Object.keys(patches);
    if (dirtyIds.length === 0 || saving) return;
    setSaving(true);
    const rowsById = new Map(rows.map((r) => [r.id, r]));
    const rowIndexById = new Map(filteredRows.map((r, i) => [r.id, i]));

    const perRow = dirtyIds
      .map((id) => {
        const row = rowsById.get(id);
        if (!row) return null;
        const { errors, normalized } = validateBulkRow(row, patches[id], bulkDeps);
        return { id, row, errors, normalized };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const valid = perRow.filter((x) => x.errors.length === 0);
    const invalid = perRow.filter((x) => x.errors.length > 0);
    const nextRowErrors: Record<string, Record<string, string>> = {};
    for (const x of invalid) {
      for (const le of x.errors) {
        nextRowErrors[x.id] = { ...(nextRowErrors[x.id] ?? {}), [le.field]: le.message };
      }
    }

    const okIds: string[] = [];
    const failMessages: string[] = [];

    try {
      // 1) product identity/content fields → existing single-product endpoint
      const productItems = valid
        .map((x) => ({ id: x.id, row: x.row, payload: buildProductUpdatePayload(x.row, x.normalized, bulkDeps) }))
        .filter((x) => x.payload !== null);
      const productOutcome = await runBulkWithConcurrency(
        productItems.map((x) => ({ id: x.id, name: x.row.title ?? x.id })),
        async (item) => {
          const x = productItems.find((p) => p.id === item.id)!;
          await adminApiFetch(`/admin/products/${item.id}`, {
            method: 'POST',
            body: JSON.stringify(x.payload),
          });
        },
        4
      );

      // 2) cost fields → existing bulk cost apply endpoint (chunks of 50)
      const costRows = valid
        .map((x) => buildRowPayloads(x.row, x.normalized, brandByName).cost)
        .filter((x): x is NonNullable<typeof x> => x !== null);
      const costFailedById = new Map<string, string>();
      const costFailedFieldById = new Map<string, string>();
      if (costRows.length > 0) {
        for (const chunk of chunkRows(costRows, REVIEW_CHUNK_SIZE)) {
          try {
            const res = await bulkCostApply(chunk);
            for (const f of res.failed ?? []) {
              costFailedById.set(f.product_id, f.message || faBulkError(f.code));
              const field = ERROR_FIELD_BY_CODE[f.code];
              if (field) costFailedFieldById.set(f.product_id, field);
            }
          } catch (e: any) {
            const parsed = parseDryRunError(e);
            for (const r of chunk) {
              costFailedById.set(r.product_id, formatBulkRowError(rowIndexById.get(r.product_id) ?? 0, fieldLabel(parsed.field), parsed.message));
              if (parsed.field !== 'ردیف') costFailedFieldById.set(r.product_id, parsed.field);
            }
          }
        }
      }

      const failedById = new Map<string, string>();
      for (const f of productOutcome.failed) failedById.set(f.id, f.error);
      for (const [pid, msg] of costFailedById) failedById.set(pid, msg);

      for (const x of valid) {
        const rowIndex = rowIndexById.get(x.id) ?? 0;
        const fail = failedById.get(x.id);
        if (fail) {
          failMessages.push(formatBulkRowError(rowIndex, 'ردیف', fail));
        } else {
          okIds.push(x.id);
        }
      }
      for (const x of invalid) {
        const rowIndex = rowIndexById.get(x.id) ?? 0;
        failMessages.push(
          formatBulkRowError(
            rowIndex,
            x.errors.map((le) => fieldLabel(le.field)).join('، '),
            x.errors.map((le) => le.message).join('؛ ')
          )
        );
      }
      // server-side cost failures → red cells on the mapped field
      for (const [pid, field] of costFailedFieldById) {
        const reason = failedById.get(pid);
        if (reason) nextRowErrors[pid] = { ...(nextRowErrors[pid] ?? {}), [field]: reason };
      }
    } finally {
      setSaving(false);
    }

    if (okIds.length > 0) {
      setSavedIds((p) => new Set([...p, ...okIds]));
      setPatches((p) => {
        const next = { ...p };
        for (const id of okIds) delete next[id];
        return next;
      });
      setReviews((p) => {
        const next = { ...p };
        for (const id of okIds) delete next[id];
        return next;
      });
      // refetch so the table shows the REAL server values
      void load();
      setTimeout(() => {
        setSavedIds((p) => {
          const n = new Set(p);
          for (const id of okIds) n.delete(id);
          return n;
        });
      }, 6000);
      pushToast(`✅ ${toPersianDigits(okIds.length)} ردیف ذخیره و اعمال شد`, 'success');
    }
    setRowErrors(nextRowErrors);
    if (failMessages.length > 0) {
      pushToast(failMessages.slice(0, 2).join(' | '), 'error');
    }
  }, [patches, rows, filteredRows, saving, brandByName, bulkDeps, fieldLabel, load, pushToast]);

  const refresh = useCallback(() => {
    if (dirtyCount > 0) {
      // eslint-disable-next-line no-alert
      if (!window.confirm('بازخوانی، همهٔ تغییرات نشده را پاک می‌کند. ادامه می‌دهید؟')) return;
    }
    clearAll();
    void load();
  }, [dirtyCount, clearAll, load]);

  const brandRowOf = useCallback(
    (row: BulkProductView) => {
      const name = typeof row.content?.brand_name === 'string' ? row.content.brand_name : '';
      if (!name) return null;
      const direct = brandById.get(name);
      if (direct) return direct;
      const found = brands.find((b) => b.name === name);
      return found ?? null;
    },
    [brandById, brands]
  );

  // ── render ─────────────────────────────────────────────────────────────────
  const hasActiveInRow = (id: string) => activeCell?.productId === id;

  return (
    <>
      <style>{BULK_THEME_CSS}</style>
      <div dir="rtl" className="bulk-root flex h-full min-h-0 flex-col gap-4 overflow-y-auto bg-slate-100 p-4">
      {/* header — card 1 (bug A4: refresh stays ONLY in the toolbar) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">ویرایش گروهی محصولات</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {toPersianDigits(totalCount)} محصول{deletedOnly ? ' (حذف‌شده‌ها)' : ''}
            {dirtyCount > 0 && ` · ${toPersianDigits(dirtyCount)} ردیف ویرایش‌شده`}
            {lastReview && ` · آخرین بررسی: ${toPersianDigits(lastReview.ok)} سالم / ${toPersianDigits(lastReview.err)} خطا`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!deletedOnly && (
          <div className="flex items-center rounded-xl bg-slate-100 p-0.5">
            <button
              onClick={() => setViewMode('table')}
              className={cn('flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold', viewMode === 'table' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500')}
            >
              <Rows3 className="h-3.5 w-3.5" /> جدول
            </button>
            <button
              onClick={() => setViewMode('cards')}
              className={cn('flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold', viewMode === 'cards' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500')}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> کارت
            </button>
          </div>
          )}
        </div>
      </div>

      {/* filters — card 2 */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5">
        <div className="relative shrink-0">
          <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو در عنوان / آدرس / کد…"
            className={cn(TOOLBAR_CHIP, 'w-56 pr-8 pl-3 text-slate-700 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-300')}
          />
        </div>
        <div className="hidden flex-wrap items-center gap-2 md:flex">
          <select value={statusFilter} onChange={guardedFilter((v) => setStatusFilter(v))} className={TOOLBAR_CHIP}>
            <option value="all">وضعیت: همه</option>
            <option value="draft">پیش‌نویس</option>
            <option value="proposed">پیشنهادی</option>
            <option value="published">منتشرشده</option>
            <option value="rejected">ردشده</option>
            <option value="archived">بایگانی‌شده</option>
          </select>
          <select value={categoryFilter} onChange={guardedFilter((v) => setCategoryFilter(v))} className={cn(TOOLBAR_CHIP, 'max-w-44')}>
            <option value="all">دسته: همه</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select value={brandFilter} onChange={guardedFilter((v) => setBrandFilter(v))} className={cn(TOOLBAR_CHIP, 'max-w-40')}>
            <option value="all">برند: همه</option>
            {brands.map((b) => (
              <option key={b.id} value={b.name}>{b.name}</option>
            ))}
          </select>
          <label className={cn(TOOLBAR_CHIP, 'inline-flex cursor-pointer items-center gap-1.5')}>
            <input type="checkbox" checked={incompleteOnly} onChange={(e) => guardedFilter(setIncompleteOnly)(e.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300" />
            فقط ناقص‌ها
          </label>
          <button
            type="button"
            onClick={() => guardedNav(() => { setDeletedOnly((d) => !d); setPageIndex(0); setSelectedIds(new Set()); lastSelRef.current = null; })}
            className={cn(TOOLBAR_CHIP, 'inline-flex cursor-pointer items-center gap-1.5', deletedOnly && 'bg-rose-600 text-white')}
            title="نمایش محصولات حذف‌شده (بازیابی / حذف دائمی)"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" /> حذف‌شده‌ها
          </button>
        </div>
        <div className="relative md:hidden">
          <button type="button" onClick={() => setFiltersOpen((o) => !o)} className={cn(TOOLBAR_BTN, filtersOpen && 'text-indigo-600 ring-indigo-300')}>
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" /> فیلترها
          </button>
          {filtersOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setFiltersOpen(false)} />
              <div className="absolute z-50 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <p className="mb-1.5 text-[10px] font-bold text-slate-400">فیلترها</p>
                <select value={statusFilter} onChange={guardedFilter((v) => setStatusFilter(v))} className={cn(TOOLBAR_CHIP, 'w-full')}>
                  <option value="all">وضعیت: همه</option>
                  <option value="draft">پیش‌نویس</option>
                  <option value="proposed">پیشنهادی</option>
                  <option value="published">منتشرشده</option>
                  <option value="rejected">ردشده</option>
                  <option value="archived">بایگانی‌شده</option>
                </select>
                <select value={categoryFilter} onChange={guardedFilter((v) => setCategoryFilter(v))} className={cn(TOOLBAR_CHIP, 'mt-1 w-full')}>
                  <option value="all">دسته: همه</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select value={brandFilter} onChange={guardedFilter((v) => setBrandFilter(v))} className={cn(TOOLBAR_CHIP, 'mt-1 w-full')}>
                  <option value="all">برند: همه</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.name}>{b.name}</option>
                  ))}
                </select>
                <label className={cn(TOOLBAR_CHIP, 'mt-1 inline-flex w-full cursor-pointer items-center gap-1.5')}>
                  <input type="checkbox" checked={incompleteOnly} onChange={(e) => guardedFilter(setIncompleteOnly)(e.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300" />
                  فقط ناقص‌ها
                </label>
                <button
                  type="button"
                  onClick={() => guardedNav(() => { setDeletedOnly((d) => !d); setPageIndex(0); setSelectedIds(new Set()); lastSelRef.current = null; })}
                  className={cn(TOOLBAR_CHIP, 'mt-1 inline-flex w-full cursor-pointer items-center gap-1.5', deletedOnly && 'bg-rose-600 text-white')}
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" /> حذف‌شده‌ها
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* toolbar — card 3 (preset segmented control + actions; refresh lives HERE only) */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-0.5" role="tablist" aria-label="نمای ستون‌ها">
          {PRESET_ORDER.map((id) => {
            const p = PRESETS.find((x) => x.id === id)!;
            const on = activePresets.indexOf(id) !== -1;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => togglePreset(id)}
                title={p.hint}
                className={cn(
                  'inline-flex h-8 items-center rounded-lg px-3 text-[11px] font-bold transition-colors',
                  on ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-white hover:text-indigo-600'
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        {/* (mobile filters live in card 2 above — no duplicate control here) */}

          <div className="ms-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickOpen(true)}
              title="محصول جدید (Alt+N)"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold text-white transition-colors hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">محصول جدید</span>
            </button>
            <button
              type="button"
              onClick={() => setDense((d) => !d)}
              title={dense ? 'حالت عادی (ردیف ۵۶px)' : 'حالت متراکم (ردیف ۴۴px)'}
              className={cn(TOOLBAR_BTN, dense && 'text-indigo-600 ring-indigo-300')}
            >
              <AlignJustify className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">متراکم</span>
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setGuideOpen((o) => !o)}
                title="میانبرهای کیبورد جدول"
                aria-expanded={guideOpen}
                className={cn(TOOLBAR_BTN, guideOpen && 'text-indigo-600 ring-indigo-300')}
              >
                ⌨
                <span className="hidden sm:inline">میانبرها</span>
              </button>
              {guideOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setGuideOpen(false)} />
                  <div className="absolute z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 text-right shadow-xl">
                    <p className="mb-1.5 text-[10px] font-bold text-slate-400">میانبرهای کیبورد جدول</p>
                    <ul className="space-y-1">
                      {NAV_GUIDE.map((g) => (
                        <li key={g.keys} className="flex items-center justify-between gap-2">
                          <kbd className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600" dir="ltr">{g.keys}</kbd>
                          <span className="text-[10px] text-slate-500">{g.desc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>
            <button type="button" onClick={refresh} disabled={loading} className={TOOLBAR_BTN}>
              <RefreshCw className={cn('h-3.5 w-3.5 shrink-0', loading && 'animate-spin')} />
              <span className="hidden sm:inline">تازه‌سازی</span>
            </button>
            <button type="button" onClick={clearAll} disabled={dirtyCount === 0} className={TOOLBAR_BTN} title="پاک‌کردن همهٔ تغییرات">
              <X className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">پاک‌کردن</span>
            </button>
          </div>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 border-b border-rose-100 bg-rose-50 px-5 py-2 text-xs font-bold text-rose-700">
          <AlertTriangle className="w-4 h-4" />
          {loadError}
        </div>
      )}

      {/* body — card 4 (sticky header; the horizontal scrollbar stays reachable at the top) */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {/* G61-S4c-B2e-9c — sticky ONE-ROW toolbar above the table: columns +
            review/apply + page info + pager (RTL; never wraps). */}
        <div className="overflow-x-auto">
          <div className="sticky top-0 z-20 flex flex-row flex-nowrap items-center gap-3 bg-white/95 backdrop-blur border-b px-3 py-2">
            <ColumnToggle
              columns={BULK_DISPLAY_COLUMNS}
              visible={visibleKeys}
              onChange={(next) => {
                setVisibleKeys(next);
                setActivePresets([]);
              }}
            />
            <button
              onClick={() => void runReview()}
              disabled={dirtyCount === 0 || reviewRunning}
              title={dirtyCount === 0 ? 'ابتدا چیزی را ویرایش کنید' : 'بررسی خشک — هیچ نوشته‌ای روی سرور انجام نمی‌شود'}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-600 px-3 text-sm font-bold text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
            >
              <ClipboardList className="h-3.5 w-3.5" /> بررسی
            </button>
            <button
              type="button"
              onClick={() => void applyChanges()}
              disabled={dirtyCount === 0 || saving || reviewRunning}
              title={dirtyCount === 0 ? 'ابتدا چیزی را ویرایش کنید' : 'ذخیره و اعمال روی سرور'}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-40"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} اعمال و ذخیره
            </button>
            <span className="h-6 w-px shrink-0 border-s border-slate-200" />
            <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm text-slate-500">
              <span>نمایش</span>
              <select
                value={pageSize}
                onChange={(e) => changePageSize(Number(e.target.value))}
                className={cn(TOOLBAR_CHIP, 'h-8 text-sm')}
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>{toPersianDigits(n)}</option>
                ))}
              </select>
              <span>ردیف در صفحه</span>
            </div>
            <span className="h-6 w-px shrink-0 border-s border-slate-200" />
            <span className="shrink-0 whitespace-nowrap text-sm text-slate-500">
              صفحه {toPersianDigits(pageIndex + 1)} از {toPersianDigits(Math.max(1, totalPages))}
            </span>
            <span className="shrink-0 whitespace-nowrap text-sm text-slate-500">
              {toPersianDigits(filteredRows.length)} ردیف نمایشی از {toPersianDigits(totalCount)} محصول
            </span>
            {dirtyCount > 0 && (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-sm font-bold text-amber-700">
                {toPersianDigits(dirtyCount)} ردیف تغییر کرده
              </span>
            )}
            {totalPages > 1 && (
              <>
                <span className="h-6 w-px shrink-0 border-s border-slate-200" />
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => goToPage(pageIndex - 1)}
                    disabled={pageIndex <= 0}
                    className={cn(TOOLBAR_BTN, 'h-8 whitespace-nowrap text-sm disabled:opacity-40')}
                  >
                    قبلی
                  </button>
                  {buildPageItems(pageIndex, totalPages).map((item) =>
                    item.type === 'gap' ? (
                      <span key={item.key} className="px-1 text-slate-400">…</span>
                    ) : (
                      <button
                        key={item.page}
                        onClick={() => goToPage(item.page - 1)}
                        className={cn(TOOLBAR_BTN, 'h-8 text-sm', pageIndex === item.page - 1 && 'bg-indigo-600 text-white ring-indigo-300')}
                      >
                        {toPersianDigits(item.page)}
                      </button>
                    )
                  )}
                  <button
                    onClick={() => goToPage(pageIndex + 1)}
                    disabled={pageIndex >= totalPages - 1}
                    className={cn(TOOLBAR_BTN, 'h-8 whitespace-nowrap text-sm disabled:opacity-40')}
                  >
                    بعدی
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
        <div
          ref={gridRef}
          role="grid"
          aria-label="ویرایش گروهی محصولات"
          aria-rowcount={filteredRows.length}
          aria-colcount={cols.length + 1}
          tabIndex={-1}
          onKeyDown={onGridKeyDown}
          className="min-h-0 flex-1 overflow-auto"
          style={{ maxHeight: 'calc(100vh - 22rem)', scrollPaddingTop: '40px', scrollPaddingInlineStart: '268px' }}
        >
        {deletedOnly ? (
          <div className="p-3">
            {deletedRows.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-slate-400">
                محصول حذف‌شده‌ای یافت نشد
              </div>
            ) : (
              <table className="w-full table-fixed border-separate border-spacing-0 text-right">
                <thead className="sticky top-0 z-20">
                  <tr className="bg-slate-100/95 backdrop-blur">
                    <th className="w-10 border-b border-slate-200 bg-slate-100 px-2 py-1.5">
                      <input
                        ref={headerCheckboxRef}
                        type="checkbox"
                        aria-label="انتخاب همهٔ حذف‌شده‌ها"
                        checked={selState.allSelected}
                        onChange={toggleAll}
                        className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-indigo-600"
                      />
                    </th>
                    <th className="border-b border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-bold text-slate-600">عنوان</th>
                    <th className="border-b border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-bold text-slate-600">شناسه</th>
                    <th className="w-48 border-b border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-bold text-slate-600">عملیات</th>
                  </tr>
                </thead>
                <tbody>
                  {deletedRows.map((p) => (
                    <tr key={p.id} className="group hover:bg-indigo-50/60">
                      <td className="border-b border-slate-100 px-2 py-2 align-middle">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(p.id)}
                          onChange={() => toggleRow(p.id, false)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                        />
                      </td>
                      <td className="border-b border-slate-100 px-2 py-2 text-xs font-bold text-slate-700">{p.title || '—'}</td>
                      <td className="border-b border-slate-100 px-2 py-2 text-xs text-slate-400" dir="ltr">{p.handle || p.id}</td>
                      <td className="border-b border-slate-100 px-2 py-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void runGroupOp('restore', [p.id])}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                          >
                            <RotateCcw className="h-3 w-3" /> بازیابی
                          </button>
                          <button
                            type="button"
                            onClick={() => setPermanentTargets([p])}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3 w-3" /> حذف دائمی
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : loading ? (
          <div className="flex flex-col items-center gap-3 px-5 py-6">
            <div className="space-y-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="flex h-9 animate-pulse items-center gap-2 rounded-lg bg-slate-100/80 px-2">
                  <div className="h-7 w-7 rounded-lg bg-slate-200" />
                  <div className="h-3 w-32 rounded bg-slate-200" />
                  <div className="h-3 w-20 rounded bg-slate-200" />
                  <div className="h-3 w-16 rounded bg-slate-200" />
                </div>
              ))}
            </div>
            <p className="flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> در حال بارگذاری محصولات…
            </p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-sm text-slate-400">
            محصولی یافت نشد
          </div>
        ) : viewMode === 'cards' ? (
          <div className="flex flex-wrap gap-4 p-5">
            {filteredRows.map((r) => (
              <BulkCard key={r.id} row={r} patch={patches[r.id]} onUndo={undoRow} onEdit={goEdit} />
            ))}
          </div>
        ) : (
          (() => {
            const tableCols = cols;
            const tableWidth =
              PRODUCT_COL_WIDTH + ACTIONS_COL_WIDTH + tableCols.reduce((a, c) => a + widthOf(c.key), 0);
            return (
              <table
                style={{ width: tableWidth, minWidth: '100%' }}
                className="table-fixed border-separate border-spacing-0 text-right"
              >
                <colgroup>
                  <col style={{ width: PRODUCT_COL_WIDTH }} />
                  {tableCols.map((c) => (
                    <col key={c.key} style={{ width: widthOf(c.key) }} />
                  ))}
                  <col style={{ width: ACTIONS_COL_WIDTH }} />
                </colgroup>
                <thead className="sticky top-0 z-20">
                  <tr className="bg-slate-100/95 backdrop-blur">
                    <th className="sticky right-0 z-40 border-b border-l border-slate-200 bg-slate-100 px-2 py-1.5 after:pointer-events-none after:absolute after:inset-y-0 after:left-0 after:w-2 after:content-[''] after:bg-gradient-to-l after:from-slate-900/[0.06] after:to-transparent">
                      <span className="flex items-center gap-1.5">
                        <input
                          ref={headerCheckboxRef}
                          type="checkbox"
                          aria-label="انتخاب همهٔ ردیف‌ها"
                          checked={selState.allSelected}
                          onChange={toggleAll}
                          className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-indigo-600"
                        />
                        <span className="text-[11px] font-bold text-slate-600">تصویر و نام</span>
                      </span>
                    </th>
                    {tableCols.map((c) => (
                      <th
                        key={c.key}
                        className="border-b border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] font-bold text-slate-600"
                        title={HINT_BY_KEY[c.key] ?? headerOf(c)}
                      >
                        <span className="inline-flex w-full items-center gap-1">
                          <span className="min-w-0 flex-1 truncate">{headerOf(c)}</span>
                          <Info className="h-3 w-3 shrink-0 cursor-help text-slate-400" />
                        </span>
                      </th>
                    ))}
                    <th className="sticky right-0 z-40 border-b border-slate-200 bg-slate-100 px-1 py-1.5 text-[11px] font-bold text-slate-600">
                      ویرایش
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r, rowIndex) => (
                    <BulkRow
                      key={r.id}
                      row={r}
                      patch={patches[r.id]}
                      brandRow={brandRowOf(r)}
                      brands={brands}
                      categories={categories}
                      suppliers={suppliers}
                      cols={tableCols}
                      isActive={hasActiveInRow(r.id)}
                      activeColKey={activeCell?.productId === r.id ? activeCell.colKey : null}
                      editingActive={activeCell?.productId === r.id && editing}
                      index={rowIndex}
                      dense={dense}
                      onBeginEdit={beginEdit}
                      onNavSelect={navSelect}
                      onOpenPicker={openPickerFor}
                      categoryPaths={categoryPaths}
                      onCommitCell={commitCell}
                      onCancelEdit={cancelEdit}
                      onMove={moveEditor}
                      onUndo={undoRow}
                      onEdit={goEdit}
                      thumbOverride={thumbPreview[r.id] ?? null}
                      selected={selectedIds.has(r.id)}
                      onToggleRow={toggleRow}
                      pasteIssues={pasteIssues}
                      highlight={highlightId === r.id}
                      errors={rowErrors[r.id]}
                      saved={savedIds.has(r.id)}
                    />
                  ))}
                </tbody>
              </table>
            );
          })()
        )}
      </div>
      </div>

      {/* review panel under the table */}
      {(Object.keys(reviews).length > 0 || reviewRunning) && (
        <div className="max-h-56 overflow-y-auto border-t border-slate-200 bg-white px-5 py-3">
          {reviewRunning && (
            <p className="flex items-center gap-2 text-xs font-bold text-indigo-600">
              <Loader2 className="w-4 h-4 animate-spin" /> در حال بررسی خشک (dry-run)…
            </p>
          )}
          {Object.entries(reviews).map(([id, rv]) => {
            const row = rows.find((x) => x.id === id);
            return (
              <div key={id} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-slate-700">
                    {rv.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 text-rose-500" />
                    )}
                    <span className="truncate">{row?.title ?? id}</span>
                  </p>
                  {rv.diff && rv.ok && (
                    <span className="flex items-center gap-0.5 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-600">
                      <ClipboardList className="w-3 h-3" /> بررسی خشک پذیرفته شد
                    </span>
                  )}
                </div>
                {rv.errors.length > 0 && (
                  <ul className="mt-1 space-y-0.5 pr-1">
                    {rv.errors.map((e, i) => (
                      <li key={i} className="text-[11px] font-medium text-rose-600">• {e}</li>
                    ))}
                  </ul>
                )}
                {rv.fieldDiffs.length > 0 && (
                  <div className="mt-1.5 space-y-1 rounded-lg bg-white p-2 ring-1 ring-slate-100">
                    {rv.fieldDiffs.map((d) => (
                      <div key={d.field} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-slate-500">{d.label}</span>
                        <span className="flex min-w-0 items-center gap-1 font-medium text-slate-600">
                          <span className="truncate text-slate-400">{fmtDiffValue(d.prev)}</span>
                          <span className="shrink-0 text-slate-300">←</span>
                          <span className="truncate text-indigo-600">{fmtDiffValue(d.next)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {rv.diff && rv.ok && (
                  <div className="mt-1.5 grid grid-cols-1 gap-1 rounded-lg bg-white p-2 ring-1 ring-slate-100 sm:grid-cols-3">
                    <DiffBadge label="قیمت لیست" from={rv.diff.oldList} to={rv.diff.newList} />
                    <DiffBadge label="قیمت ویژه" from={rv.diff.oldSpecial} to={rv.diff.newSpecial} />
                    <DiffBadge label="تخفیف" from={rv.diff.oldPercent} to={rv.diff.newPercent} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* G61-S4c-B2e-9b — partial-failure notice with a precise retry path */}
      {bulkNotice && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="font-medium text-rose-700">
              {toPersianDigits(bulkNotice.success)} موفق / {toPersianDigits(bulkNotice.failed.length)} ناموفق
            </p>
            <button
              onClick={() => void runGroupOp(bulkNotice.kind)}
              disabled={bulkRunning}
              className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors disabled:opacity-50"
            >
              تلاش مجدد برای ناموفق‌ها
            </button>
          </div>
          <ul className="mt-2 space-y-1">
            {bulkNotice.failed.map((f) => (
              <li key={f.id} className="text-xs text-slate-600 flex items-start gap-2">
                <span className="font-medium text-rose-500 flex-shrink-0">
                  {bulkNotice.kind === 'delete' || bulkNotice.kind === 'permanent-delete'
                    ? formatGroupGuardFailure(f.name, f.error)
                    : `${f.name}: ${f.error}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* G61-S4c-B2e-9b — bulk action bar (fixed bottom, appears only with ≥1 selection) */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-slate-900 px-5 py-3 text-white shadow-2xl max-w-[96vw]">
          <span className="text-sm font-medium">
            {toPersianDigits(selectedIds.size)} ردیف انتخاب شده
          </span>
          {bulkProgress && (
            <span className="text-xs text-slate-300 font-mono">
              {toPersianDigits(bulkProgress.done)} از {toPersianDigits(bulkProgress.total)} انجام شد
            </span>
          )}
          <div className="flex items-center gap-2">
            {deletedOnly ? (
              <>
                <button
                  onClick={() => void runGroupOp('restore')}
                  disabled={bulkRunning}
                  className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5 inline-block me-1" /> بازیابی
                </button>
                <button
                  onClick={() => setPermanentTargets(deletedRows.filter((p) => selectedIds.has(p.id)))}
                  disabled={bulkRunning}
                  className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5 inline-block me-1" /> حذف دائمی
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => void runGroupOp('publish')}
                  disabled={bulkRunning}
                  className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  فعال‌سازی
                </button>
                <button
                  onClick={() => void runGroupOp('draft')}
                  disabled={bulkRunning}
                  className="px-3 py-1.5 text-xs bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors disabled:opacity-50"
                >
                  غیرفعال‌سازی
                </button>
                <button
                  onClick={() => setShowBulkDelete(true)}
                  disabled={bulkRunning}
                  className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5 inline-block me-1" /> حذف
                </button>
              </>
            )}
            <button
              onClick={clearSelection}
              disabled={bulkRunning}
              className="px-3 py-1.5 text-xs text-slate-300 hover:text-white transition-colors disabled:opacity-50"
            >
              لغو انتخاب
            </button>
          </div>
        </div>
      )}

      {/* G61-S4c-B2e-9c — pagination + page size now live in the sticky top toolbar */}

      {/* G61-S4c-B2e-9b — soft-delete confirmation (reused products-page modal) */}
      {showBulkDelete && (
        <ProductsBulkDeleteModal
          products={rows.filter((r) => selectedIds.has(r.id)) as unknown as MedusaProduct[]}
          running={bulkRunning}
          progress={bulkProgress}
          onConfirm={() => void runGroupOp('delete')}
          onClose={() => { if (!bulkRunning) setShowBulkDelete(false); }}
        />
      )}

      {/* G61-S4c-B2e-9b — irreversible delete confirmation (typed confirm) */}
      {permanentTargets && (
        <PermanentDeleteDialog
          titles={permanentTargets.map((p) => p.title)}
          running={bulkRunning}
          progress={bulkProgress}
          onConfirm={() => void runGroupOp('permanent-delete', permanentTargets.map((p) => p.id))}
          onClose={() => { if (!bulkRunning) setPermanentTargets(null); }}
        />
      )}

      {/* G61-S4c-B2e-9c — small bottom pager (prev/next); the full pager lives in the sticky toolbar */}
      <div className="flex items-center justify-between gap-3 px-1 py-1.5">
        <button
          onClick={() => goToPage(pageIndex - 1)}
          disabled={pageIndex <= 0}
          className={cn(TOOLBAR_BTN, 'h-8 whitespace-nowrap text-sm disabled:opacity-40')}
        >
          قبلی
        </button>
        <span className="text-[11px] text-slate-400">
          صفحه {toPersianDigits(pageIndex + 1)} از {toPersianDigits(Math.max(1, totalPages))}
        </span>
        <button
          onClick={() => goToPage(pageIndex + 1)}
          disabled={pageIndex >= totalPages - 1}
          className={cn(TOOLBAR_BTN, 'h-8 whitespace-nowrap text-sm disabled:opacity-40')}
        >
          بعدی
        </button>
      </div>

      {/* centered MODAL pickers (B2B): list / brand grid / category tree / image */}
      {pickerCell &&
        (() => {
          const row = rows.find((r) => r.id === pickerCell.productId);
          if (!row) return null;
          const key = pickerCell.colKey;
          const close = () => setPickerCell(null);
          if (key === '@thumbnail') {
            return (
              <ImagePickerModal
                images={thumbOptions}
                selected={thumbPreview[row.id] ?? null}
                onPick={(url) => pickerCommit(url)}
                onClose={close}
                onReload={() => void load()}
              />
            );
          }
          if (key === 'status') {
            return (
              <BulkPickerModal
                title="وضعیت انتشار"
                options={[
                  { value: 'draft', label: 'پیش‌نویس' },
                  { value: 'published', label: 'منتشرشده' },
                ]}
                selected={[String(patches[row.id]?.status ?? row.status ?? '')]}
                onToggle={(v) => commitCell(row.id, 'status', v)}
                onCommit={close}
                onClose={close}
              />
            );
          }
          if (key === 'brand_id') {
            return (
              <BulkPickerModal
                title="برند"
                variant="grid"
                searchPlaceholder="جستجوی برند…"
                options={[
                  { value: null, label: '— بدون برند —' },
                  ...brands.map((b) => ({ value: b.id, label: b.name, logoUrl: b.logo_url ?? null })),
                ]}
                selected={[String(patches[row.id]?.brand_id ?? '')]}
                onToggle={(v) => commitCell(row.id, 'brand_id', v)}
                onCommit={close}
                onClose={close}
                footerLeft={
                  <>
                    <a
                      href={absoluteUrl('/brands')}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-bold text-indigo-600 hover:underline"
                    >
                      مدیریت برندها ↗
                    </a>
                    <button type="button" onClick={() => void load()} className="text-[11px] font-bold text-slate-500 hover:text-indigo-600">
                      بارگذاری مجدد
                    </button>
                  </>
                }
              />
            );
          }
          if (key === 'supplier_id') {
            return (
              <BulkPickerModal
                title="تامین‌کننده"
                searchPlaceholder="جستجوی تامین‌کننده…"
                options={[
                  { value: null, label: '— بدون تامین‌کننده —' },
                  ...suppliers.map((s) => ({ value: s.id, label: s.name })),
                ]}
                selected={[String(patches[row.id]?.supplier_id ?? row.supplier?.id ?? '')]}
                onToggle={(v) => commitCell(row.id, 'supplier_id', v)}
                onCommit={close}
                onClose={close}
              />
            );
          }
          if (key === 'category_ids' && catIndex) {
            const cur = (patches[row.id]?.category_ids as string[] | undefined) ?? row.categories.map((c) => c.id);
            return (
              <CategoryTreePickerModal
                index={catIndex}
                selected={cur}
                onToggle={(id) => toggleCategory(id)}
                onCommit={close}
                onClose={close}
              />
            );
          }
          return null;
        })()}

      {/* G61-S4c-B2d-B — Full-Product modal: the existing form, in an iframe */}
      {frame && (
        <ProductFrameModal
          productId={frame.id}
          tab={frame.tab}
          title={
            frame.id
              ? rows.find((r) => r.id === frame.id)?.title ?? 'محصول'
              : 'محصول جدید'
          }
          hasPrev={frameIndex > 0}
          hasNext={frameIndex !== -1 && frameIndex < filteredRows.length - 1}
          onPrev={framePrev}
          onNext={frameNext}
          onSaved={(id, mode) => {
            if (mode === 'create') void insertRowTop(id);
            else void refetchRow(id);
            setHighlightId(id);
            setTimeout(() => setHighlightId((cur) => (cur === id ? null : cur)), 5000);
          }}
          onDirtyChange={(d) => setFrame((cur) => (cur ? { ...cur, dirty: d } : cur))}
          onClose={closeFrame}
          initialValues={frame.values ?? undefined}
        />
      )}

      {/* G61-S4c-B3 — Quick-Create (fast keyboard-first entry, Alt+N) — G61-S4c-B2e-2: compact REAL ProductForm */ }
      {quickOpen && (
        <QuickProductModal
          onClose={() => setQuickOpen(false)}
          onCreated={(id, keepOpen, title) => {
            void insertRowTop(id, { openFrame: false });
            setHighlightId(id);
            setTimeout(() => setHighlightId((cur) => (cur === id ? null : cur)), 5000);
            pushToast(`✅ محصول «${title || 'محصول'}» با موفقیت ثبت شد`, 'success');
            if (!keepOpen) setQuickOpen(false);
          }}
          onError={(msg) => pushToast(msg, 'error')}
        />
      )}

      {/* G61-S4c-B2e-9c — quick EDIT modal: same 5-tab modal, edit mode (pencil). */}
      {quickEdit && (
        <QuickProductModal
          key={`quick-edit-${quickEdit.id}`}
          mode="edit"
          productId={quickEdit.id}
          title={quickEdit.title}
          onClose={() => setQuickEdit(null)}
          onCreated={(id, keepOpen, title) => {
            // create never fires in edit mode; kept for the shared prop contract
            void insertRowTop(id, { openFrame: false });
            if (!keepOpen) setQuickEdit(null);
          }}
          onUpdated={(id) => {
            void refetchRow(id);
            setHighlightId(id);
            setTimeout(() => setHighlightId((cur) => (cur === id ? null : cur)), 5000);
            pushToast(`✅ محصول «${quickEdit.title}» با موفقیت ویرایش شد`, 'success');
            setQuickEdit(null);
          }}
          onOpenFull={(id) => {
            setQuickEdit(null);
            openFrame(id);
          }}
          onError={(msg) => pushToast(msg, 'error')}
        />
      )}

      <ToastViewport toasts={toasts} />
      </div>
    </>
  );
}
/** G61-S4c-B2e-9b — irreversible «حذف دائمی» confirmation (typed confirm,
 *  mirrors the products page's ProductsPermanentDeleteModal). */
function PermanentDeleteDialog({
  titles, running, progress, onConfirm, onClose,
}: {
  titles: string[];
  running: boolean;
  progress: { done: number; total: number } | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [confirmText, setConfirmText] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, []);

  const needsTyped = titles.length > 1;
  const expected = needsTyped ? 'حذف دائمی' : titles[0] ?? '';
  const confirmReady = !needsTyped || confirmText.trim() === expected;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!running) onClose(); }} />
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-rose-50">
              <Trash2 className="h-5 w-5 text-rose-500" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">حذف دائمی محصول</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {toPersianDigits(titles.length)} محصول برای همیشه حذف می‌شود — قابل بازیابی نیست.
              </p>
            </div>
          </div>
          <button onClick={() => { if (!running) onClose(); }} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="بستن">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-rose-100 bg-rose-50 p-3">
          <p className="text-xs leading-5 text-rose-800">
            اگر محصول در سفارش/فاکتور/سند استفاده شده باشد، سرور آن را رد می‌کند و دلیل را عیناً نشان می‌دهد.
          </p>
        </div>

        <div className="mt-4 max-h-32 overflow-y-auto divide-y divide-slate-50 rounded-xl border border-slate-100">
          {titles.map((t, i) => (
            <div key={`${t}-${i}`} className="truncate px-3 py-2 text-xs text-slate-600">{t || '—'}</div>
          ))}
        </div>

        {needsTyped && (
          <div className="mt-4">
            <label htmlFor="permanent-delete-confirm" className="text-xs text-slate-500">
              برای تأیید، عبارت <span className="font-semibold text-rose-600">حذف دائمی</span> را تایپ کنید
            </label>
            <input
              id="permanent-delete-confirm"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              disabled={running}
              placeholder="حذف دائمی"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:opacity-60"
            />
          </div>
        )}

        {progress && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> در حال حذف…
              </span>
              <span>{toPersianDigits(progress.done)} از {toPersianDigits(progress.total)} انجام شد</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-rose-500 transition-all duration-200" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
            </div>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={() => { if (!running) onClose(); }} disabled={running} className="rounded-xl px-4 py-2 text-sm text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50">
            انصراف
          </button>
          <button type="button" onClick={onConfirm} disabled={running || !confirmReady} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50">
            <Trash2 className="h-4 w-4" /> حذف دائمی
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
