import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus, Search, Filter, RefreshCw, Package, ChevronDown, X,
  Trash2, CheckCircle2, AlertTriangle, Loader2,
} from 'lucide-react';
import { ProductsTable } from '@/components/products/ProductsTable';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { getProducts, updateProductStatus, deleteProduct, restoreProduct, permanentlyDeleteProduct } from '@/lib/medusa-client';
import { toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import {
  runBulkWithConcurrency,
  describeBulkOutcome,
  isAbortError,
  DEFAULT_BULK_CONCURRENCY,
  type BulkFailure,
} from '@/lib/bulk-ops';
import { parsePageParam, toPageParam } from '@/lib/pagination';
import type { MedusaProduct } from '@/types/medusa';
import type { SortingState } from '@tanstack/react-table';

/**
 * G29 — Products page.
 *
 * Fixes, with the task's exact acceptance criteria:
 *  §1  deterministic pager (no duplicated page numbers / keys), clamp to a
 *      valid page, reset to page 1 on filter/search/sort changes.
 *  §1  41 products × page size 8 → exactly 6 pages; page 6 = «۲ ۳ ۴ ۵ ۶».
 *  §2  `limit: 1000` (no silent 50-item cap), stats from the SERVER count,
 *      yellow banner when `count > loaded length`.
 *  §3  AbortController + requestId — an expired response never rewrites state.
 *  §4  row selection keyed by product id, survives page changes, header
 *      checkbox = this page only (three states), cleared (with a toast) when
 *      the search/filter context changes.
 *  §5  bulk bar: publish / draft / soft-delete with typed confirmation
 *      (>5 items), manual 4-at-once pool, progress, partial-failure list
 *      with a "retry the failures" button, full refetch afterwards.
 *  §6  `?page=&q=&status=&sort=` in the URL; page hops use replaceState so
 *      Back does not stack every page; search/filter use pushState.
 */

type StatusFilter = 'all' | 'published' | 'draft';

/**
 * G30 — «فعال» (default, 100% the previous behaviour) vs «حذف‌شده‌ها»
 * (rows whose deleted_at is set). Mirrored in the URL as `?tab=deleted`.
 */
type ProductsTab = 'active' | 'deleted';

/**
 * G33 — default rows per page. Now selectable via the «ردیف در صفحه» dropdown
 * (10/20/50/100/1000) exactly like the G32-Fix2 orders table; 10 is the same
 * default orders uses (the old fixed 8 was never an option of the new select).
 */
const PAGE_SIZE = 10;
/** G29 §2 — lifts the previous 50-item cap (still client paging; server
 *  pagination itself is deliberately out of scope for this ticket). */
const LOAD_LIMIT = 1000;

function parseStatusFilter(raw: string | null): StatusFilter {
  return raw === 'published' || raw === 'draft' ? raw : 'all';
}

function parseTab(raw: string | null): ProductsTab {
  return raw === 'deleted' ? 'deleted' : 'active';
}

export function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast, toasts } = useToast();

  // ── URL is the single source of truth for page/search/filter/sort (§6) ──
  const q = searchParams.get('q') || '';
  const status = parseStatusFilter(searchParams.get('status'));
  const sortParam = searchParams.get('sort') || '';
  // G30 — active vs deleted tab (URL-owned, like every other filter on the page).
  const tab = parseTab(searchParams.get('tab'));
  // Parse generously first; DataTable clamps to a real page once totalPages is known.
  const pageIndex = parsePageParam(searchParams.get('page'), 100000);

  const sorting: SortingState = useMemo(() => {
    if (!sortParam) return [];
    const [id = '', dir = 'asc'] = sortParam.split(':');
    return id ? [{ id, desc: dir === 'desc' }] : [];
  }, [sortParam]);

  const [qInput, setQInput] = useState(q);
  const [products, setProducts] = useState<MedusaProduct[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [serverPublished, setServerPublished] = useState(0);
  const [serverDraft, setServerDraft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  // G33 — rows per page (client-side «ردیف در صفحه», mirrors G32-Fix2 orders).
  const [pageSize, setPageSize] = useState(PAGE_SIZE);

  // ── G29 §4 — selection (by product id, survives page changes) ──────────
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastClickedIdRef = useRef<string | null>(null);

  // ── G29 §5 — bulk operation UI state ────────────────────────────────────
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkNotice, setBulkNotice] = useState<{ success: number; failed: BulkFailure[]; kind: 'publish' | 'draft' | 'delete' | 'restore' | 'permanent-delete' } | null>(null);
  const [showBulkDelete, setShowBulkDelete] = useState(false);

  // ── G31 — «حذف دائمی» confirmation (typed product name / bulk phrase) ────
  const [permanentTargets, setPermanentTargets] = useState<MedusaProduct[] | null>(null);

  // ── G29 §3 — race-condition-safe fetch: abort the previous request AND
  // ignore any response that is no longer the latest (two independent guards).
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const fetchProducts = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestIdRef.current;

    setLoading(true);
    setError(null);
    try {
      const statusArr = status === 'all' ? undefined : [status];
      const [result, publishedCount, draftCount] = await Promise.all([
        getProducts({
          q: q || undefined,
          limit: LOAD_LIMIT,
          order: sortParam || undefined,
          status: statusArr,
          // G30 — «حذف‌شده‌ها» tab reads the deleted set through the SAME
          // endpoint (existing `with_deleted` + `deleted_at[$ne]=null` params).
          onlyDeleted: tab === 'deleted',
          signal: controller.signal,
        }),
        // G29 §2 — stats come from the SERVER counts, not the loaded array.
        getProducts({ limit: 1, status: ['published'], signal: controller.signal })
          .then((r) => r.count).catch(() => 0),
        getProducts({ limit: 1, status: ['draft'], signal: controller.signal })
          .then((r) => r.count).catch(() => 0),
      ]);

      if (requestId !== requestIdRef.current) return; // G29 §3 — expired response
      setProducts(result.data);
      setTotalCount(result.count);
      setServerPublished(publishedCount);
      setServerDraft(draftCount);
    } catch (err) {
      if (isAbortError(err) || requestId !== requestIdRef.current) return; // silent
      setError(err instanceof Error ? err.message : 'خطا در دریافت محصولات');
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [q, status, sortParam, tab]);

  // Refetch + clear the selection whenever the search/filter/sort context
  // changes (G29 §4 — the selection's reference set is gone). Page changes
  // intentionally do NOT clear the selection.
  useEffect(() => {
    setQInput(q);
    if (selectedIds.size > 0) {
      setSelectedIds(new Set());
      pushToast('انتخاب‌ها با تغییر جستجو یا فیلتر پاک شدند', 'success');
    }
    fetchProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status, sortParam, tab]);

  // Cancel any in-flight request when leaving the page.
  useEffect(() => () => abortRef.current?.abort(), []);

  // ── G29 §6 — URL helpers ────────────────────────────────────────────────
  const updateParams = useCallback(
    (patch: Record<string, string | undefined>, replace = false) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      if (next.toString() !== searchParams.toString()) {
        setSearchParams(next, { replace });
      }
    },
    [searchParams, setSearchParams]
  );

  const goToPage = useCallback(
    (nextPageIndex: number) => {
      // Page hops use replaceState so the Back button does not stack up
      // every page hop; search/filter still push meaningful history entries.
      updateParams({ page: nextPageIndex <= 0 ? undefined : toPageParam(nextPageIndex) }, true);
    },
    [updateParams]
  );

  // G33 — «ردیف در صفحه» change: a new page size makes the current page
  // number meaningless, so drop `page` from the URL (back to page 1) exactly
  // like search/filter/sort. The `key={pageSize}` remount on the ProductsTable
  // mirrors the G32-Fix2 orders behaviour (fresh internal table state).
  const handlePageSizeChange = useCallback(
    (next: number) => {
      setPageSize(next);
      updateParams({ page: undefined }, true);
    },
    [setPageSize, updateParams]
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    // Read the LIVE input value from the DOM — never a stale `qInput` closure:
    // a rapid fill('') + Enter submits the form before React re-renders with
    // the new state, and a stale closure would re-apply the old query (G29 §6 —
    // selection must clear when the search context changes).
    const form = e.currentTarget as HTMLFormElement;
    const raw = (form.querySelector('input')?.value ?? qInput).trim();
    setQInput(raw);
    if (raw === q) return;
    updateParams({ q: raw || undefined, page: undefined });
  };

  const handleClearSearch = () => {
    setQInput('');
    updateParams({ q: undefined, page: undefined });
  };

  const handleStatusFilter = (nextStatus: StatusFilter) => {
    updateParams({ status: nextStatus === 'all' ? undefined : nextStatus, page: undefined });
  };

  // G30 — فعال / حذف‌شده‌ها. Page resets like every other filter; the G29
  // selection is cleared by the context-change effect above.
  const handleTabChange = (nextTab: ProductsTab) => {
    if (nextTab === tab) return;
    updateParams({ tab: nextTab === 'deleted' ? 'deleted' : undefined, page: undefined });
  };

  const handleSortingChange = useCallback(
    (next: SortingState) => {
      const patch: Record<string, string | undefined> = { sort: undefined, page: undefined };
      if (next.length > 0) {
        patch.sort = `${next[0].id}:${next[0].desc ? 'desc' : 'asc'}`;
      }
      updateParams(patch);
    },
    [updateParams]
  );

  // ── حذف تکی از منوی «...» ردیف (رفتار قبلی + toast، بدون تغییر منطق) ──
  const handleDelete = async (product: MedusaProduct) => {
    if (!confirm(`آیا مطمئن هستید که می‌خواهید «${product.title}» را حذف کنید؟`)) {
      return;
    }
    try {
      await deleteProduct(product.id);
      await fetchProducts();
      pushToast('محصول حذف شد', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در حذف محصول';
      pushToast(`حذف ناموفق بود: ${msg}`, 'error');
    }
  };

  // ── G30 — بازیابی تکی از منوی «...» ردیفِ تب «حذف‌شده‌ها» ─────────────
  const handleRestore = async (product: MedusaProduct) => {
    if (!confirm(`آیا مطمئن هستید که «${product.title}» را بازیابی می‌کنید؟`)) {
      return;
    }
    try {
      await restoreProduct(product.id);
      await fetchProducts(); // the row leaves the deleted set right away
      pushToast('محصول بازیابی شد', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در بازیابی محصول';
      pushToast(`بازیابی ناموفق بود: ${msg}`, 'error');
    }
  };

  // ── G31 — «حذف دائمی»: the row/bulk buttons only open the typed
  //    confirmation modal; the actual call happens in runPermanentDelete. ────
  const handlePermanentDelete = (product: MedusaProduct) => {
    // Safety layer: the control is rendered on the «حذف‌شده‌ها» tab only, and
    // the backend refuses anything that is not soft-deleted anyway.
    if (tab !== 'deleted') return;
    setPermanentTargets([product]);
  };

  // ── G29 §4 — selection handlers (keyed by product id) ────────────────────
  const selectedProducts = useMemo(
    () => products.filter((p) => selectedIds.has(p.id)),
    [products, selectedIds]
  );

  const toggleRow = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    lastClickedIdRef.current = id;
  }, []);

  const shiftSelectRow = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const order = products.map((p) => p.id);
      const anchor =
        lastClickedIdRef.current && order.includes(lastClickedIdRef.current)
          ? lastClickedIdRef.current
          : order[0];
      const a = order.indexOf(anchor);
      const b = order.indexOf(id);
      if (a === -1 || b === -1) return prev;
      const from = Math.min(a, b);
      const to = Math.max(a, b);
      const next = new Set(prev);
      for (let i = from; i <= to; i++) next.add(order[i]);
      return next;
    });
    lastClickedIdRef.current = id;
  }, [products]);

  const togglePage = useCallback((ids: string[], select: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (select) ids.forEach((id) => next.add(id));
      else ids.forEach((id) => next.delete(id));
      return next;
    });
  }, []);

  const selectAllFiltered = useCallback(() => {
    if (products.length === 0) return;
    // G29 §4 — «انتخاب همهٔ N محصول فیلترشده» is explicit and deliberate;
    // it selects every currently-loaded (filtered) product, never the raw
    // `totalCount`, so the user sees exactly what they are selecting.
    setSelectedIds(new Set(products.map((p) => p.id)));
    pushToast(`${toPersianDigits(products.length)} محصول انتخاب شد`, 'success');
  }, [products, pushToast]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    lastClickedIdRef.current = null;
  }, []);

  // ── G29 §5 — bulk operations (manual 4-at-once pool; the core batch
  //    endpoint is deliberately NOT used; partial failures are never
  //    swallowed, they surface with a retry path) ──────────────────────────
  const runStatusOp = async (target: 'published' | 'draft', verb: string) => {
    if (bulkRunning || selectedProducts.length === 0) return;
    const items = selectedProducts.map((p) => ({ id: p.id, name: p.title }));
    setBulkRunning(true);
    setBulkProgress({ done: 0, total: items.length });
    setBulkNotice(null);
    try {
      const outcome = await runBulkWithConcurrency(
        items,
        async (item) => { await updateProductStatus(item.id, target); },
        DEFAULT_BULK_CONCURRENCY,
        (done, total) => setBulkProgress({ done, total })
      );
      if (outcome.failed.length === 0) {
        pushToast(`${verb} با موفقیت انجام شد`, 'success');
        setBulkNotice(null); // G29 §5-2 — a clean retry must dismiss the old partial-failure notice
        setSelectedIds(new Set());
        lastClickedIdRef.current = null;
      } else {
        // Partial failure — report it precisely; never a blanket success.
        setBulkNotice({ success: outcome.succeeded.length, failed: outcome.failed, kind: target === 'published' ? 'publish' : 'draft' });
        pushToast(
          `${toPersianDigits(outcome.succeeded.length)} مورد انجام شد، ${toPersianDigits(outcome.failed.length)} مورد ناموفق`,
          'error'
        );
        // Keep the failed items selected so «تلاش مجدد» has its targets.
        setSelectedIds(new Set(outcome.failed.map((f) => f.id)));
      }
      await fetchProducts(); // re-sync table + stats with the server
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطای نامشخص', 'error');
    } finally {
      setBulkRunning(false);
      setBulkProgress(null);
    }
  };

  const runDelete = async () => {
    if (bulkRunning || selectedProducts.length === 0) return;
    const items = selectedProducts.map((p) => ({ id: p.id, name: p.title }));
    setBulkRunning(true);
    setBulkProgress({ done: 0, total: items.length });
    try {
      const outcome = await runBulkWithConcurrency(
        items,
        async (item) => { await deleteProduct(item.id); },
        DEFAULT_BULK_CONCURRENCY,
        (done, total) => setBulkProgress({ done, total })
      );
      if (outcome.failed.length === 0) {
        pushToast('حذف با موفقیت انجام شد', 'success');
        setBulkNotice(null); // G29 §5-2 — a clean retry must dismiss the old partial-failure notice
        setSelectedIds(new Set());
        lastClickedIdRef.current = null;
      } else {
        setBulkNotice({ success: outcome.succeeded.length, failed: outcome.failed, kind: 'delete' });
        pushToast(
          `${toPersianDigits(outcome.succeeded.length)} مورد حذف شد، ${toPersianDigits(outcome.failed.length)} مورد ناموفق`,
          'error'
        );
        setSelectedIds(new Set(outcome.failed.map((f) => f.id)));
      }
      await fetchProducts();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطای نامشخص', 'error');
    } finally {
      setBulkRunning(false);
      setBulkProgress(null);
      setShowBulkDelete(false);
    }
  };

  // ── G30 — بازیابی دسته‌جمعی (همان الگوی G29 §5: pool ۴تایی، پیشرفت،
  //    گزارش دقیق شکست‌های جزئی + مسیر «تلاش مجدد»). ───────────────────
  const runRestore = async () => {
    if (bulkRunning || selectedProducts.length === 0 || tab !== 'deleted') return;
    const items = selectedProducts.map((p) => ({ id: p.id, name: p.title }));
    setBulkRunning(true);
    setBulkProgress({ done: 0, total: items.length });
    setBulkNotice(null);
    try {
      const outcome = await runBulkWithConcurrency(
        items,
        async (item) => { await restoreProduct(item.id); },
        DEFAULT_BULK_CONCURRENCY,
        (done, total) => setBulkProgress({ done, total })
      );
      if (outcome.failed.length === 0) {
        pushToast('بازیابی با موفقیت انجام شد', 'success');
        setBulkNotice(null); // a clean retry must dismiss the old partial-failure notice
        setSelectedIds(new Set());
        lastClickedIdRef.current = null;
      } else {
        // Partial failure — reported precisely; never swallowed as success.
        setBulkNotice({ success: outcome.succeeded.length, failed: outcome.failed, kind: 'restore' });
        pushToast(
          `${toPersianDigits(outcome.succeeded.length)} مورد بازیابی شد، ${toPersianDigits(outcome.failed.length)} مورد ناموفق`,
          'error'
        );
        // Keep the failed items selected so «تلاش مجدد» has its targets.
        setSelectedIds(new Set(outcome.failed.map((f) => f.id)));
      }
      await fetchProducts(); // re-sync the deleted list with the server
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطای نامشخص', 'error');
    } finally {
      setBulkRunning(false);
      setBulkProgress(null);
    }
  };

  // ── G31 — حذف دائمی (تکی یا دسته‌جمعی) با قفل یکپارچگی سفارش ─────────────
  //   همان الگوی G29/G30: pool چهارتایی، پیشرفت، و گزارش دقیقِ شکست‌های جزئی
  //   (محصولی که در سفارش است رد می‌شود و شمارهٔ سفارش داخل پیام می‌آید؛
  //    بقیهٔ انتخاب‌شده‌ها حذف می‌شوند و آن یکی دست‌نخورده می‌ماند).
  const runPermanentDelete = async (items: MedusaProduct[]) => {
    if (bulkRunning) return;
    const rows = items.filter((p) => !!p?.id).map((p) => ({ id: p.id, name: p.title }));
    if (rows.length === 0) return;
    setBulkRunning(true);
    setBulkProgress({ done: 0, total: rows.length });
    setBulkNotice(null);
    try {
      const outcome = await runBulkWithConcurrency(
        rows,
        async (item) => { await permanentlyDeleteProduct(item.id); },
        DEFAULT_BULK_CONCURRENCY,
        (done, total) => setBulkProgress({ done, total })
      );
      if (outcome.failed.length === 0) {
        pushToast('حذف دائمی با موفقیت انجام شد', 'success');
        setBulkNotice(null); // a clean retry must dismiss the old partial-failure notice
        setSelectedIds(new Set());
        lastClickedIdRef.current = null;
      } else {
        // The blocked products were NOT touched — their reason (order numbers)
        // is shown verbatim, and they stay selected so «تلاش مجدد» can retry
        // them after the user resolves the order manually.
        setBulkNotice({ success: outcome.succeeded.length, failed: outcome.failed, kind: 'permanent-delete' });
        pushToast(
          `${toPersianDigits(outcome.succeeded.length)} مورد حذف دائمی شد، ${toPersianDigits(outcome.failed.length)} مورد رد شد`,
          'error'
        );
        setSelectedIds(new Set(outcome.failed.map((f) => f.id)));
      }
      await fetchProducts(); // re-sync the deleted list with the server
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطای نامشخص', 'error');
    } finally {
      setBulkRunning(false);
      setBulkProgress(null);
      setPermanentTargets(null);
    }
  };

  // ── G29 §2 — stats come from the SERVER count (never the loaded array) ──
  const lowStockCount = useMemo(
    () => products.filter((p) =>
      (p.variants || []).some((v) => {
        if (v.manage_inventory !== true) return false;
        const items = v.inventory_items || [];
        let qty = 0;
        for (const item of items) {
          const levels = item?.inventory?.location_levels || [];
          for (const level of levels) {
            qty += Number(level?.stocked_quantity || 0) - Number(level?.reserved_quantity || 0);
          }
        }
        return qty > 0 && qty <= 5;
      })
    ).length,
    [products]
  );

  // G29 §2 — if the server reported more products than were loaded, the list
  // is partial and the user MUST know it (never silently missing data).
  const showLoadWarning = totalCount > products.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="محصولات"
        subtitle={`مدیریت ${toPersianDigits(totalCount)} محصول فروشگاه`}
      >
        <button
          onClick={() => fetchProducts()}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          title="بارگذاری مجدد"
          aria-label="بارگذاری مجدد"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
        </button>
        <Link
          to="/products/new"
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          محصول جدید
        </Link>
      </PageHeader>

      {/* G29 §2 — partial-load warning (never silently missing data) */}
      {showLoadWarning && (
        <div
          role="status"
          data-testid="partial-load-banner"
          className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3"
        >
          فقط {toPersianDigits(products.length)} محصول از {toPersianDigits(totalCount)} محصول بارگذاری شده است.
          برای مدیریت کامل، از جستجو یا فیلتر استفاده کنید.
        </div>
      )}

      {/* Quick Stats — G29 §2: totals straight from the SERVER count */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'کل محصولات', value: totalCount, color: 'text-slate-700' },
          { label: 'منتشر شده', value: serverPublished, color: 'text-emerald-700' },
          { label: 'پیش‌نویس', value: serverDraft, color: 'text-slate-500' },
          { label: 'موجودی کم', value: lowStockCount, color: 'text-amber-700' },
        ].map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl p-4 card-shadow text-center">
            <p className={cn('text-xl font-bold', stat.color)} data-testid={`stat-${stat.label}`}>
              {toPersianDigits(stat.value)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* G30 — فعال / حذف‌شده‌ها tab switch (URL-owned; the «فعال» tab keeps its
          exact previous behaviour — the fetch only narrows to the deleted set
          when this tab is «حذف‌شده‌ها»). */}
      <div className="flex items-center gap-2" role="tablist" aria-label="نمایش محصولات">
        {(['active', 'deleted'] as ProductsTab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => handleTabChange(t)}
            data-testid={t === 'deleted' ? 'products-tab-deleted' : 'products-tab-active'}
            className={cn(
              'px-4 py-2 text-sm font-medium rounded-xl transition-colors',
              tab === t
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            )}
          >
            {t === 'active' ? 'فعال' : 'حذف‌شده‌ها'}
          </button>
        ))}
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-2xl card-shadow overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Search */}
            <form onSubmit={handleSearch} className="flex-1">
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={qInput}
                  onChange={(e) => setQInput(e.target.value)}
                  placeholder="جستجو در نام، توضیحات یا شناسه محصول..."
                  data-testid="products-search-input"
                  className="w-full pr-10 pl-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-slate-50 placeholder:text-slate-400"
                />
              </div>
            </form>

            {/* Filters */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowFilters(!showFilters)}
                className={cn(
                  'inline-flex items-center gap-2 px-3 py-2 text-sm border rounded-xl transition-colors',
                  showFilters
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                )}
              >
                <Filter className="w-4 h-4" />
                فیلتر
                <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', showFilters && 'rotate-180')} />
              </button>

              {q && (
                <button
                  onClick={handleClearSearch}
                  className="px-3 py-2 text-xs text-slate-500 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  پاک کردن
                </button>
              )}
            </div>
          </div>

          {/* Filter Panel */}
          {showFilters && (
            <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
              <p className="text-xs text-slate-500 font-medium self-center">وضعیت:</p>
              {(['all', 'published', 'draft'] as StatusFilter[]).map((s) => (
                <button
                  key={s}
                  onClick={() => handleStatusFilter(s)}
                  className={cn(
                    'px-3 py-1.5 text-xs font-medium rounded-lg transition-colors',
                    status === s
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  )}
                >
                  {s === 'all' ? 'همه' : s === 'published' ? 'منتشر شده' : 'پیش‌نویس'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Table */}
        {error ? (
          <ErrorState message={error} onRetry={() => fetchProducts()} />
        ) : products.length === 0 && !loading ? (
          <EmptyState
            title="محصولی یافت نشد"
            description={
              q
                ? `محصولی با عنوان «${q}» پیدا نشد. جستجوی دیگری امتحان کنید.`
                : status !== 'all'
                  ? 'با این فیلتر محصولی یافت نشد. فیلتر را تغییر دهید.'
                  : 'هنوز محصولی اضافه نکرده‌اید. اولین محصول خود را ایجاد کنید.'
            }
            icon={<Package className="w-8 h-8 text-slate-400" />}
            action={
              !q && status === 'all' ? (
                <Link
                  to="/products/new"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  افزودن محصول
                </Link>
              ) : undefined
            }
          />
        ) : (
          <ProductsTable
            key={pageSize}
            products={products}
            isLoading={loading}
            onDelete={handleDelete}
            onRestore={tab === 'deleted' ? handleRestore : undefined}
            onPermanentDelete={tab === 'deleted' ? handlePermanentDelete : undefined}
            totalCount={totalCount}
            pageIndex={pageIndex}
            onPageIndexChange={goToPage}
            sorting={sorting}
            onSortingChange={handleSortingChange}
            pageSize={pageSize}
            onPageSizeChange={handlePageSizeChange}
            selection={{
              selectedIds,
              getRowId: (p) => p.id,
              getRowLabel: (p) => `انتخاب ${p.title}`,
              onToggleRow: toggleRow,
              onTogglePage: togglePage,
              onShiftToggleRow: shiftSelectRow,
            }}
          />
        )}
      </div>

      {/* G29 §5-2 — partial-failure notice with a precise retry path */}
      {bulkNotice && (
        <div
          role="alert"
          data-testid="bulk-notice"
          className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-sm"
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="font-medium text-rose-700">
              {bulkNotice.kind === 'permanent-delete' ? (
                <>
                  {toPersianDigits(bulkNotice.success)} مورد حذف دائمی شد،{' '}
                  {toPersianDigits(bulkNotice.failed.length)} مورد رد شد — محصولِ درون‌سفارش دست‌نخورده ماند
                </>
              ) : (
                <>
                  {toPersianDigits(bulkNotice.success)} مورد انجام شد،{' '}
                  {toPersianDigits(bulkNotice.failed.length)} مورد ناموفق
                </>
              )}
            </p>
            <button
              onClick={() => {
                if (bulkNotice.kind === 'delete') runDelete();
                else if (bulkNotice.kind === 'restore') runRestore();
                else if (bulkNotice.kind === 'permanent-delete') runPermanentDelete(selectedProducts);
                else runStatusOp(bulkNotice.kind === 'publish' ? 'published' : 'draft', bulkNotice.kind === 'publish' ? 'انتشار' : 'غیرفعال‌سازی');
              }}
              disabled={bulkRunning}
              className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors disabled:opacity-50"
            >
              تلاش مجدد برای ناموفق‌ها
            </button>
          </div>
          <ul className="mt-2 space-y-1">
            {bulkNotice.failed.map((f) => (
              <li key={f.id} className="text-xs text-slate-600 flex items-start gap-2">
                <span className="font-medium text-rose-500 flex-shrink-0">{f.name}</span>
                <span>{f.error}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* G29 §5 — bulk action bar (fixed bottom, appears only with ≥1 selection) */}
      {selectedIds.size > 0 && (
        <div
          data-testid="products-bulk-bar"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white rounded-2xl shadow-2xl px-5 py-3 flex flex-wrap items-center justify-center gap-3 max-w-[96vw]"
        >
          <span className="text-sm font-medium" data-testid="bulk-count">
            {toPersianDigits(selectedIds.size)} محصول انتخاب شده
          </span>

          {selectedIds.size < products.length && (
            <button
              onClick={selectAllFiltered}
              disabled={bulkRunning}
              className="text-xs text-indigo-300 hover:text-indigo-200 underline underline-offset-4 disabled:opacity-50 transition-colors"
            >
              انتخاب همهٔ {toPersianDigits(products.length)} محصول فیلترشده
            </button>
          )}

          {bulkProgress && (
            <span className="text-xs text-slate-300 font-mono" data-testid="bulk-progress">
              {toPersianDigits(bulkProgress.done)} از {toPersianDigits(bulkProgress.total)} انجام شد
            </span>
          )}

          <div className="flex items-center gap-2">
            {tab === 'deleted' ? (
              /* G30/G31 — on the «حذف‌شده‌ها» tab the bulk bar is «بازیابی» plus
                 «حذف دائمی» (publish/draft/delete have nothing to do here). */
              <div className="flex items-center gap-2">
                <button
                  onClick={runRestore}
                  disabled={bulkRunning}
                  data-testid="bulk-restore-button"
                  className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  بازیابی
                </button>
                {/* G31 — irreversible; the order lock is enforced server-side */}
                <button
                  onClick={() => setPermanentTargets(selectedProducts)}
                  disabled={bulkRunning}
                  data-testid="bulk-permanent-delete-button"
                  className="px-3 py-1.5 text-xs bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors disabled:opacity-50"
                >
                  حذف دائمی
                </button>
              </div>
            ) : (
              <>
                <button
                  onClick={() => runStatusOp('published', 'انتشار')}
                  disabled={bulkRunning}
                  className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  انتشار
                </button>
                <button
                  onClick={() => runStatusOp('draft', 'غیرفعال‌سازی')}
                  disabled={bulkRunning}
                  className="px-3 py-1.5 text-xs bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors disabled:opacity-50"
                >
                  پیش‌نویس
                </button>
                <button
                  onClick={() => setShowBulkDelete(true)}
                  disabled={bulkRunning}
                  className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  حذف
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
{/* G29 §5-1 — delete confirmation (soft-delete wording + typed confirm >5) */}
      {showBulkDelete && (
        <ProductsBulkDeleteModal
          count={selectedIds.size}
          requireTyped={selectedIds.size > 5}
          running={bulkRunning}
          progress={bulkProgress}
          onConfirm={runDelete}
          onClose={() => { if (!bulkRunning) setShowBulkDelete(false); }}
        />
      )}

      {/* G31 — irreversible delete confirmation (typed product name / phrase) */}
      {permanentTargets && (
        <ProductsPermanentDeleteModal
          titles={permanentTargets.map((p) => p.title)}
          running={bulkRunning}
          progress={bulkProgress}
          onConfirm={() => runPermanentDelete(permanentTargets)}
          onClose={() => { if (!bulkRunning) setPermanentTargets(null); }}
        />
      )}

      <ToastViewport toasts={toasts} />
    </div>
  );
}

/**
 * G29 §5-1 — bulk delete confirmation modal.
 * Soft-delete wording is explicit, default focus lands on «انصراف», and for
 * more than 5 items the user must type the word «حذف» before the button
 * enables (double guard against accidental mass deletion).
 */
function ProductsBulkDeleteModal({
  count,
  requireTyped,
  running,
  progress,
  onConfirm,
  onClose,
}: {
  count: number;
  requireTyped: boolean;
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
    cancelRef.current?.focus(); // G29 — default focus on «انصراف»
    return () => { document.body.style.overflow = prev; };
  }, []);

  const confirmReady = !requireTyped || confirmText.trim() === 'حذف';

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!running) onClose(); }} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-500" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">حذف گروهی محصولات</h3>
              <p className="text-xs text-slate-500 mt-0.5">{toPersianDigits(count)} محصول حذف می‌شود.</p>
            </div>
          </div>
          <button
            onClick={() => { if (!running) onClose(); }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 mt-4 leading-6">
          حذف قابل بازیابی است (حذف نرم) — محصولات از فروشگاه و پنل پنهان می‌شوند اما در پایگاه داده باقی می‌مانند.
        </p>

        {requireTyped && (
          <>
            <p className="text-sm text-slate-600 mt-3">
              برای تأیید، عبارت <span className="font-mono font-bold text-rose-600">حذف</span> را تایپ کنید:
            </p>
            <input
              dir="rtl"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              disabled={running}
              placeholder="حذف"
              className="mt-3 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-slate-200 focus:border-rose-400 focus:ring-rose-500/20 disabled:opacity-60"
            />
          </>
        )}

        {progress && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                در حال حذف...
              </span>
              <span>{toPersianDigits(progress.done)} / {toPersianDigits(progress.total)}</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-rose-500 rounded-full transition-all duration-200"
                style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 mt-5">
          <button
            ref={cancelRef}
            onClick={() => { if (!running) onClose(); }}
            disabled={running}
            className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50"
          >
            انصراف
          </button>
          <button
            onClick={onConfirm}
            disabled={running || !confirmReady}
            className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4" />
            حذف
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * G31 — «حذف دائمی» confirmation modal.
 *
 * This is the last gate before an IRREVERSIBLE purge, so it is deliberately
 * heavier than the G29 soft-delete modal:
 *   - the exact product title must be typed for a single product (the phrase
 *     «حذف دائمی» for a batch),
 *   - the wording states that there is no undo (unlike the soft delete),
 *   - it warns that a product used in any order/invoice will be refused and
 *     that the system never deletes an order itself.
 * Default focus still lands on «انصراف».
 */
function ProductsPermanentDeleteModal({
  titles,
  running,
  progress,
  onConfirm,
  onClose,
}: {
  titles: string[];
  running: boolean;
  progress: { done: number; total: number } | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [confirmText, setConfirmText] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);
  const single = titles.length === 1;
  const phrase = single ? titles[0] : 'حذف دائمی';
  const confirmReady = confirmText.trim() === phrase;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus(); // default focus on «انصراف»
    return () => { document.body.style.overflow = prev; };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!running) onClose(); }} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6" data-testid="permanent-delete-modal">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">حذف دائمی محصول{single ? '' : 'ات'}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {single ? titles[0] : `${toPersianDigits(titles.length)} محصول`}
              </p>
            </div>
          </div>
          <button
            onClick={() => { if (!running) onClose(); }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5 mt-4 leading-6">
          این عملیات <span className="font-bold">غیرقابل بازگشت</span> است: ردیف محصول، واریانت‌ها، قیمت‌ها، تصاویر و
          لینک‌های دسته‌بندی/تگ از پایگاه داده پاک می‌شوند.
        </p>

        <p className="text-xs text-slate-500 mt-3 leading-6">
          اگر محصول در هیچ سفارش/فاکتوری استفاده نشده باشد حذف می‌شود؛ در غیر این صورت رد می‌شود و شمارهٔ همان
          سفارش‌ها نمایش داده می‌شود. سیستم هیچ سفارشی را حذف نمی‌کند — تکلیف سفارش را دستی روشن کنید.
        </p>

        <p className="text-sm text-slate-600 mt-3">
          برای تأیید، {single ? 'نام دقیق محصول' : 'عبارت'}{' '}
          <span className="font-mono font-bold text-rose-600">{phrase}</span> را تایپ کنید:
        </p>
        <input
          dir="rtl"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          disabled={running}
          data-testid="permanent-delete-confirm-input"
          placeholder={phrase}
          className="mt-3 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-slate-200 focus:border-rose-400 focus:ring-rose-500/20 disabled:opacity-60"
        />

        {progress && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                در حال حذف دائمی...
              </span>
              <span>{toPersianDigits(progress.done)} / {toPersianDigits(progress.total)}</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-rose-600 rounded-full transition-all duration-200"
                style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 mt-5">
          <button
            ref={cancelRef}
            onClick={() => { if (!running) onClose(); }}
            disabled={running}
            className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50"
          >
            انصراف
          </button>
          <button
            onClick={onConfirm}
            disabled={running || !confirmReady}
            data-testid="permanent-delete-confirm-button"
            className="inline-flex items-center gap-2 px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4" />
            حذف دائمی
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

