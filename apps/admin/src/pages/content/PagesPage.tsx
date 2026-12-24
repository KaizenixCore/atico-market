import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Plus, RefreshCw, Search, MoreHorizontal, Edit, Trash2, PanelTop, PanelBottom, X, FileText, ExternalLink,
  ChevronLeft, ChevronRight,
} from 'lucide-react';
import { getPageUrl } from '@/lib/storefront';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Skeleton } from '@/components/shared/LoadingState';
import { PageStatusBadge } from '@/components/content/pages/PageStatusBadge';
import { PagesBulkDeleteModal } from '@/components/content/pages/PagesBulkDeleteModal';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import {
  getContentPages,
  deleteContentPage,
  bulkActivateContentPages,
  bulkDeactivateContentPages,
} from '@/lib/medusa-client';
import { formatDate, toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AdminPage, BulkOperationResult } from '@/types/pages';

/** Per-page choices for the list (server-side pagination via ?limit=). */
const ALLOWED_PAGE_SIZES = [10, 20, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 20;

/**
 * Fixed-size page-number window for the pager: 1 … (n-1, n, n+1) … last.
 * Keeps the control a constant width no matter how many pages exist.
 */
function buildPages(current: number, total: number): Array<number | '…'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const out: Array<number | '…'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) out.push('…');
  for (let p = start; p <= end; p++) out.push(p);
  if (end < total - 1) out.push('…');
  out.push(total);
  return out;
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'همه وضعیت‌ها' },
  { value: 'draft', label: 'پیش‌نویس' },
  { value: 'published', label: 'منتشر شده' },
  { value: 'unpublished', label: 'غیرفعال' },
] as const;

export function PagesPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast, toasts } = useToast();

  // URL is the single source of truth (mirrors ProductsPage's ?q= pattern).
  const q = searchParams.get('q') || '';
  const status = searchParams.get('status') || 'all';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  // Server-side page size lives in the URL too (?limit=10|20|50|100).
  const perPage = (ALLOWED_PAGE_SIZES as readonly number[]).includes(
    Number(searchParams.get('limit'))
  )
    ? Number(searchParams.get('limit'))
    : DEFAULT_PAGE_SIZE;

  const [qInput, setQInput] = useState(q);

  const [pages, setPages] = useState<AdminPage[]>([]);
  const [count, setCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<BulkOperationResult | null>(null);
  const [showBulkDelete, setShowBulkDelete] = useState(false);

  const pushParams = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (next.toString() !== searchParams.toString()) setSearchParams(next);
  };

  const fetchPages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getContentPages({
        q: q || undefined,
        status: status !== 'all' ? status : undefined,
        page,
        limit: perPage,
      });
      setPages(res.pages || []);
      setCount(res.count || 0);

      // Last-page clamp: if ?page= points past the real last page (the result
      // set shrank, or the per-page size grew) rewrite the URL to the last
      // valid page instead of leaving an empty table beside a live count.
      const last = Math.max(1, res.totalPages || 1);
      setTotalPages(last);
      if (page > last) {
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          if (last > 1) next.set('page', String(last));
          else next.delete('page');
          return next;
        });
        return;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت برگه‌ها');
    } finally {
      setLoading(false);
    }
  }, [q, status, page, perPage]);

  useEffect(() => { fetchPages(); }, [fetchPages]);

  // Debounced search → URL (server-side search; no round-trip per keystroke).
  useEffect(() => {
    const t = setTimeout(() => {
      if (qInput !== q) {
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          if (qInput.trim()) next.set('q', qInput.trim());
          else next.delete('q');
          next.delete('page');
          return next;
        });
      }
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qInput]);

  // Sync local input when URL changes externally (back/forward).
  useEffect(() => { setQInput(q); }, [q]);

  useEffect(() => {
    if (selectedIds.size > 0) setSelectedIds(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status, page, perPage]);

  const clearSelection = () => setSelectedIds(new Set());

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const pageIds = pages.map((p) => p.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const somePageSelected = pageIds.some((id) => selectedIds.has(id));

  const handleHeaderCheckbox = () => {
    if (allPageSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        pageIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        pageIds.forEach((id) => next.add(id));
        return next;
      });
    }
  };

  // ─── Bulk actions (Categories-style: server loops, {success,failed} back) ──
  const runBulk = async (
    fn: (ids: string[]) => Promise<BulkOperationResult>,
    verb: 'فعال‌سازی' | 'غیرفعال‌سازی'
  ) => {
    const ids = [...selectedIds];
    if (ids.length === 0 || bulkRunning) return;
    setBulkRunning(true);
    setBulkNotice(null);
    try {
      const res = await fn(ids);
      setBulkNotice(res);
      if (res.failed.length > 0) {
        pushToast(`${verb}: ${toPersianDigits(res.success)} موفق، ${toPersianDigits(res.failed.length)} ناموفق`, 'error');
      } else {
        pushToast(res.success > 1 ? `${verb} با موفقیت انجام شد` : `${verb} انجام شد`, 'success');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : `خطا در ${verb}`, 'error');
    } finally {
      setBulkRunning(false);
      clearSelection();
      fetchPages();
    }
  };

  const handleDeleteOne = async (page: AdminPage) => {
    if (!window.confirm(`برگهٔ «${page.title}» حذف شود؟ این عمل قابل بازگشت نیست.`)) return;
    try {
      await deleteContentPage(page.id);
      pushToast('برگه حذف شد', 'success');
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(page.id);
        return next;
      });
      fetchPages();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطا در حذف برگه', 'error');
    }
  };

  // Open the editor as a full-page route (/content/pages/new + /:id/edit),
  // carrying the current list query so returning keeps the filter state.
  const navigate = useNavigate();
  const listQuery = () => {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    if (status !== 'all') sp.set('status', status);
    if (page > 1) sp.set('page', String(page));
    // Keep the per-page choice across the editor round-trip (full URL state).
    if (perPage !== DEFAULT_PAGE_SIZE) sp.set('limit', String(perPage));
    const qs = sp.toString();
    return qs ? `?${qs}` : '';
  };

  const openCreate = () => navigate(`/content/pages/new${listQuery()}`);
  const openEdit = (id: string) => navigate(`/content/pages/${id}/edit${listQuery()}`);

  return (
    <div className="space-y-6">
      <PageHeader title="برگه‌ها" subtitle={`${toPersianDigits(count)} برگه`}>
        <button
          onClick={fetchPages}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
          aria-label="بارگذاری مجدد"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
        </button>
        <button
          onClick={openCreate}
          data-testid="create-page-button"
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          ایجاد برگه جدید
        </button>
      </PageHeader>

      {/* Search + status filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder="جستجو در عنوان یا slug..."
            className="w-full pl-4 pr-9 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20"
          />
          {qInput && (
            <button
              onClick={() => setQInput('')}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              aria-label="پاک‌کردن جستجو"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <select
          value={status}
          onChange={(e) => {
            const v = e.target.value;
            pushParams({ status: v === 'all' ? undefined : v, page: undefined });
          }}
          className="px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-700 cursor-pointer border-slate-200 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20"
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {/* Bulk partial-failure notice — partial failures are never swallowed */}
      {bulkNotice && bulkNotice.failed.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <p className="text-sm font-medium text-rose-700 mb-2">
            {toPersianDigits(bulkNotice.failed.length)} مورد ناموفق بود:
          </p>
          <ul className="space-y-1.5">
            {bulkNotice.failed.map((f) => (
              <li key={f.id} className="text-xs text-slate-600 flex items-start gap-2">
                <span className="font-mono text-rose-500 flex-shrink-0">{f.id.slice(0, 12)}…</span>
                <span>{f.error}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
{/* Table */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    ref={(el) => { if (el) el.indeterminate = somePageSelected && !allPageSelected; }}
                    onChange={handleHeaderCheckbox}
                    className="w-4 h-4 accent-indigo-600 cursor-pointer"
                    aria-label="انتخاب همه در این صفحه"
                  />
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500">عنوان</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500">وضعیت</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500">هدر / فوتر</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500">آخرین ویرایش</th>
                <th className="px-4 py-3 w-16" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b border-slate-50">
                    {[0, 1, 2, 3, 4, 5].map((j) => (
                      <td key={j} className="px-4 py-3.5"><Skeleton className="h-4 w-full" /></td>
                    ))}
                  </tr>
                ))
              ) : error ? (
                <tr><td colSpan={6} className="px-4 py-10"><ErrorState message={error} onRetry={fetchPages} className="py-6" /></td></tr>
              ) : pages.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10"><EmptyState
                  title="برگه‌ای یافت نشد"
                  description={q || status !== 'all' ? 'با این فیلتر نتیجه‌ای نبود؛ فیلتر را تغییر دهید.' : 'هنوز برگه‌ای ساخته نشده است. اولین برگه را بسازید.'}
                  action={<button data-testid="create-page-button" onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"><Plus className="w-4 h-4" />ایجاد برگه جدید</button>}
                /></td></tr>
              ) : (
                pages.map((p) => (
                  <PageRow
                    key={p.id}
                    page={p}
                    isSelected={selectedIds.has(p.id)}
                    onToggleSelect={() => toggleSelect(p.id)}
                    onEdit={() => openEdit(p.id)}
                    onDelete={() => handleDeleteOne(p)}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
{/* Pagination — ALWAYS visible so the per-page selector stays reachable */}
        {!loading && !error && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs text-slate-500">
              <span data-testid="pages-summary">
                {count === 0
                  ? `نمایش ${toPersianDigits(0)} از ${toPersianDigits(0)}`
                  : `نمایش ${toPersianDigits((page - 1) * perPage + 1)} تا ${toPersianDigits(
                      Math.min(page * perPage, count)
                    )} از ${toPersianDigits(count)}`}
              </span>
              <label className="flex items-center gap-1.5">
                <span>تعداد در هر صفحه</span>
                <select
                  value={String(perPage)}
                  onChange={(e) => pushParams({ limit: e.target.value, page: undefined })}
                  data-testid="pages-per-page"
                  aria-label="تعداد برگه در هر صفحه"
                  className="px-2 py-1 text-xs border rounded-lg bg-white text-slate-700 cursor-pointer border-slate-200 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20"
                >
                  {ALLOWED_PAGE_SIZES.map((n) => (
                    <option key={n} value={String(n)}>
                      {toPersianDigits(n)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <nav
              className="flex flex-wrap items-center justify-center gap-1 text-sm"
              aria-label="صفحه‌بندی برگه‌ها"
            >
              {/* RTL: «قبلی» sits on the RIGHT and its chevron points RIGHT. */}
              <button
                type="button"
                onClick={() =>
                  pushParams({ page: page - 1 <= 1 ? undefined : String(page - 1) })
                }
                disabled={page <= 1}
                aria-disabled={page <= 1}
                aria-label="صفحه قبلی"
                data-testid="pages-prev"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
                قبلی
              </button>

              {buildPages(page, totalPages).map((p, i) =>
                p === '…' ? (
                  <span key={`gap-${i}`} className="px-1 text-slate-400">
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => pushParams({ page: p === 1 ? undefined : String(p) })}
                    aria-current={p === page ? 'page' : undefined}
                    aria-label={`صفحه ${toPersianDigits(p)}`}
                    className={cn(
                      'w-8 h-8 rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1',
                      p === page
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    )}
                  >
                    {toPersianDigits(p)}
                  </button>
                )
              )}

              {/* RTL: «بعدی» sits on the LEFT and its chevron points LEFT. */}
              <button
                type="button"
                onClick={() =>
                  pushParams({
                    page: page + 1 >= totalPages ? String(totalPages) : String(page + 1),
                  })
                }
                disabled={page >= totalPages}
                aria-disabled={page >= totalPages}
                aria-label="صفحه بعدی"
                data-testid="pages-next"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
              >
                بعدی
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            </nav>
          </div>
        )}
      </div>

      {/* Bulk action bar — floating, only while something is selected */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white rounded-2xl shadow-2xl px-5 py-3 flex flex-wrap items-center justify-center gap-4">
          <span className="text-sm font-medium">{toPersianDigits(selectedIds.size)} برگه انتخاب شده</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => runBulk(bulkActivateContentPages, 'فعال‌سازی')}
              disabled={bulkRunning}
              className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50"
            >
              فعال‌سازی
            </button>
            <button
              onClick={() => runBulk(bulkDeactivateContentPages, 'غیرفعال‌سازی')}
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
              حذف
            </button>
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
{showBulkDelete && (
        <PagesBulkDeleteModal
          selected={pages.filter((p) => selectedIds.has(p.id))}
          onClose={() => setShowBulkDelete(false)}
          onDone={(result) => {
            setShowBulkDelete(false);
            if (result.failed.length > 0) {
              setBulkNotice({ success: result.success, failed: result.failed.map((f) => ({ id: f.name, error: f.error })) });
              pushToast(`حذف: ${toPersianDigits(result.success)} موفق، ${toPersianDigits(result.failed.length)} ناموفق`, 'error');
            } else {
              setBulkNotice(null);
              pushToast('برگه‌ها حذف شدند', 'success');
            }
            clearSelection();
            fetchPages();
          }}
        />
      )}

      <ToastViewport toasts={toasts} />
    </div>
  );
}

// ─── Row ──────────────────────────────────────────────────────────────────────
function PageRow({
  page,
  isSelected,
  onToggleSelect,
  onEdit,
  onDelete,
}: {
  page: AdminPage;
  isSelected: boolean;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <tr
      onClick={onEdit}
      className="group border-b border-slate-50 hover:bg-slate-50/60 cursor-pointer transition-colors"
    >
      <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={isSelected}
          onChange={onToggleSelect}
          className="w-4 h-4 accent-indigo-600 cursor-pointer"
          aria-label={`انتخاب ${page.title}`}
        />
      </td>
      <td className="px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
            <FileText className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="font-medium text-slate-800 text-sm truncate max-w-[220px]">{page.title}</p>
            <p className="text-xs text-slate-400 font-mono dir-ltr text-left truncate max-w-[220px]">/{page.slug}</p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3.5"><PageStatusBadge status={page.status} /></td>
      <td className="px-4 py-3.5">
        <div className="flex items-center gap-2">
          <span
            className={cn('inline-flex items-center', page.show_header ? 'text-slate-600' : 'text-slate-300')}
            title={page.show_header ? 'هدر نمایش داده می‌شود' : 'هدر مخفی است'}
          >
            <PanelTop className="w-4 h-4" />
          </span>
          <span
            className={cn('inline-flex items-center', page.show_footer ? 'text-slate-600' : 'text-slate-300')}
            title={page.show_footer ? 'فوتر نمایش داده می‌شود' : 'فوتر مخفی است'}
          >
            <PanelBottom className="w-4 h-4" />
          </span>
        </div>
      </td>
      <td className="px-4 py-3.5 text-xs text-slate-400 whitespace-nowrap">{formatDate(page.created_at)}</td>
      <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1">
          {page.status === 'published' && (
            <button
              onClick={(e) => { e.stopPropagation(); window.open(getPageUrl(page.slug), '_blank', 'noopener,noreferrer'); }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition-colors"
              title={`مشاهده در سایت — /${page.slug}`}
              aria-label="مشاهده در سایت"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
          )}
          <div className="relative opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={() => setMenuOpen((v) => !v)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="عملیات"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute left-0 top-8 w-44 bg-white rounded-xl shadow-lg border border-slate-100 z-20 overflow-hidden">
                <div className="p-1">
                  <button
                    onClick={() => { onEdit(); setMenuOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    <Edit className="w-3.5 h-3.5 text-slate-400" />
                    ویرایش
                  </button>
                </div>
                <div className="border-t border-slate-100 p-1">
                  <button
                    onClick={() => { onDelete(); setMenuOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    حذف
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
        </div>
      </td>
    </tr>
  );
}