import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  Plus, RefreshCw, Search, MoreHorizontal, Edit, Trash2, X, FileText, ExternalLink,
  ChevronLeft, ChevronRight, ChevronDown, Archive, Undo2, Eraser, AlertTriangle, CheckCircle2, Loader2,
} from 'lucide-react';
import { getBlogPostUrl } from '@/lib/storefront';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Skeleton } from '@/components/shared/LoadingState';
import { BlogPostStatusBadge } from '@/components/content/blog/BlogPostStatusBadge';
import { BlogDeleteModal } from '@/components/content/blog/BlogDeleteModal';
import { BlogSubnav } from '@/components/content/blog/BlogSubnav';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import {
  getBlogPosts,
  getBlogCategories,
  bulkBlogPosts,
  restoreBlogPost,
  type BlogBulkAction,
  type BlogBulkResult,
} from '@/lib/medusa-client';
import { formatDateTime, toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AdminBlogCategory, AdminBlogPost } from '@/types/blog';

const ALLOWED_PAGE_SIZES = [10, 20, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 20;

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

type BlogTab = 'active' | 'deleted';

/** Text for the bulk-operation confirm dialogs. */
const BULK_LABELS: Record<BlogBulkAction, string> = {
  publish: 'انتشار',
  draft: 'انتقال به پیش‌نویس',
  delete: 'انتقال به حذف‌شده‌ها',
  restore: 'بازیابی',
  permanent: 'حذف دائمی',
};

/**
 * G48-4 — blog post list with the full products-style lifecycle:
 * checkbox selection (+indeterminate header), floating bulk bar (publish / draft
 * / soft-delete on the active tab; restore / hard-delete on the trash tab),
 * typed-confirm hard deletes, and a «حذف‌شده‌ها (n)» tab — all mirroring G30/G31.
 */
export function BlogPostsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast, toasts } = useToast();
  const navigate = useNavigate();

  // URL is the single source of truth (mirrors the products ?tab= pattern).
  const tab: BlogTab = searchParams.get('tab') === 'deleted' ? 'deleted' : 'active';
  const q = searchParams.get('q') || '';
  const status = searchParams.get('status') || 'all';
  const categoryId = searchParams.get('category') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const perPage = (ALLOWED_PAGE_SIZES as readonly number[]).includes(
    Number(searchParams.get('limit'))
  )
    ? Number(searchParams.get('limit'))
    : DEFAULT_PAGE_SIZE;

  const [qInput, setQInput] = useState(q);

  const [posts, setPosts] = useState<AdminBlogPost[]>([]);
  const [categories, setCategories] = useState<AdminBlogCategory[]>([]);
  const [count, setCount] = useState(0);
  const [deletedCount, setDeletedCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkFailed, setBulkFailed] = useState<{ id: string; error: string }[] | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ post: AdminBlogPost; permanent: boolean } | null>(null);
  // pending bulk action needing a typed «حذف» confirmation (delete/permanent)
  const [confirmBulk, setConfirmBulk] = useState<BlogBulkAction | null>(null);

  const pushParams = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (next.toString() !== searchParams.toString()) setSearchParams(next);
  };

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getBlogPosts({
        q: q || undefined,
        status: tab === 'active' && status !== 'all' ? status : undefined,
        categoryId: tab === 'active' ? categoryId || undefined : undefined,
        onlyDeleted: tab === 'deleted',
        page,
        limit: perPage,
      });
      setPosts(res.posts || []);
      setCount(res.count || 0);
      if (typeof res.deleted_count === 'number') setDeletedCount(res.deleted_count);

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
      setError(err instanceof Error ? err.message : 'خطا در دریافت پست‌ها');
    } finally {
      setLoading(false);
    }
  }, [q, tab, status, categoryId, page, perPage]);

  useEffect(() => { fetchPosts(); }, [fetchPosts]);

  // Debounced search → URL.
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

  useEffect(() => { setQInput(q); }, [q]);

  useEffect(() => {
    if (selectedIds.size > 0) setSelectedIds(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tab, status, categoryId, page, perPage]);

  useEffect(() => {
    getBlogCategories()
      .then((res) => setCategories(res.categories || []))
      .catch(() => setCategories([]));
  }, []);

  const clearSelection = () => setSelectedIds(new Set());
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const pageIds = posts.map((p) => p.id);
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

  const runBulk = async (action: BlogBulkAction) => {
    const ids = [...selectedIds];
    if (ids.length === 0 || bulkRunning) return;
    setBulkRunning(true);
    setBulkFailed(null);
    try {
      const res = await bulkBlogPosts(ids, action);
      if (res.failed.length > 0) {
        setBulkFailed(res.failed);
        pushToast(`${BULK_LABELS[action]}: ${toPersianDigits(res.success)} موفق، ${toPersianDigits(res.failed.length)} ناموفق`, 'error');
      } else {
        pushToast(`${BULK_LABELS[action]} انجام شد — ${toPersianDigits(res.success)} پست`, 'success');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطا در عملیات گروهی', 'error');
    } finally {
      setBulkRunning(false);
      clearSelection();
      fetchPosts();
    }
  };

  const handleBulkClick = (action: BlogBulkAction) => {
    if (action === 'delete' || action === 'permanent') {
      setConfirmBulk(action);
      return;
    }
    void runBulk(action);
  };

  const listQuery = () => {
    const sp = new URLSearchParams();
    if (tab === 'deleted') sp.set('tab', 'deleted');
    if (q) sp.set('q', q);
    if (status !== 'all' && tab === 'active') sp.set('status', status);
    if (categoryId && tab === 'active') sp.set('category', categoryId);
    if (page > 1) sp.set('page', String(page));
    if (perPage !== DEFAULT_PAGE_SIZE) sp.set('limit', String(perPage));
    const qs = sp.toString();
    return qs ? `?${qs}` : '';
  };

  const openCreate = () => navigate(`/content/blog/new${listQuery()}`);
  const openEdit = (id: string) => navigate(`/content/blog/${id}/edit${listQuery()}`);

  const categoryName = (id: string | null) =>
    id ? (categories.find((c) => c.id === id)?.title || '—') : '—';

  const handleSingleDeleteDone = () => {
    setDeleteTarget(null);
    clearSelection();
    fetchPosts();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="وبلاگ" subtitle={`${toPersianDigits(count)} پست${tab === 'deleted' ? ' · حذف‌شده‌ها' : ''}`}>
        <button
          onClick={fetchPosts}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
          aria-label="بارگذاری مجدد"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
        </button>
        {tab === 'active' && (
          <button
            onClick={openCreate}
            data-testid="create-blog-post-button"
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            ایجاد پست جدید
          </button>
        )}
      </PageHeader>

      <BlogSubnav />

      {/* Tabs — فعال / حذف‌شده‌ها (products-style) */}
      <div className="flex items-center gap-1 border-b border-slate-200">
        <button
          type="button"
          onClick={() => pushParams({ tab: undefined, page: undefined })}
          aria-pressed={tab === 'active'}
          className={cn(
            'relative px-4 py-2.5 text-sm font-medium transition-colors',
            tab === 'active' ? 'text-indigo-700' : 'text-slate-500 hover:text-slate-800'
          )}
        >
          فعال
          <span className={cn('absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 rounded-full', tab === 'active' ? 'scale-x-100' : 'scale-x-0')} />
        </button>
        <button
          type="button"
          onClick={() => pushParams({ tab: 'deleted', page: undefined })}
          aria-pressed={tab === 'deleted'}
          data-testid="blog-trash-tab"
          className={cn(
            'relative px-4 py-2.5 text-sm font-medium transition-colors',
            tab === 'deleted' ? 'text-indigo-700' : 'text-slate-500 hover:text-slate-800'
          )}
        >
          حذف‌شده‌ها
          <span className="mr-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-rose-100 px-1.5 text-[10px] font-bold text-rose-600">
            {toPersianDigits(deletedCount)}
          </span>
          <span className={cn('absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 rounded-full', tab === 'deleted' ? 'scale-x-100' : 'scale-x-0')} />
        </button>
      </div>

      {/* Search + (active only) status/category filters */}
      <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder={tab === 'deleted' ? 'جستجو در حذف‌شده‌ها...' : 'جستجو در عنوان یا slug...'}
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
        {tab === 'active' && (
          <>
            <select
              value={status}
              onChange={(e) => {
                const v = e.target.value;
                pushParams({ status: v === 'all' ? undefined : v, page: undefined });
              }}
              data-testid="blog-status-filter"
              aria-label="فیلتر وضعیت"
              className="px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-700 cursor-pointer border-slate-200 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <select
              value={categoryId}
              onChange={(e) => {
                const v = e.target.value;
                pushParams({ category: v || undefined, page: undefined });
              }}
              data-testid="blog-category-filter"
              aria-label="فیلتر دسته"
              className="px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-700 cursor-pointer border-slate-200 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20"
            >
              <option value="">همه دسته‌ها</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>{c.title}</option>
              ))}
            </select>
          </>
        )}
      </div>

      {bulkFailed && bulkFailed.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <p className="text-sm font-medium text-rose-700 mb-2">
            {toPersianDigits(bulkFailed.length)} مورد ناموفق بود:
          </p>
          <ul className="list-disc pr-4 space-y-1 text-xs text-rose-600">
            {bulkFailed.map((f) => (
              <li key={f.id}>{f.error.slice(0, 140)}</li>
            ))}
          </ul>
          <button onClick={() => setBulkFailed(null)} className="mt-2 text-xs text-slate-500 underline hover:text-slate-700">بستن</button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-100 bg-white overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-right">
              <th className="px-4 py-3 w-10" onClick={(e) => e.stopPropagation()}>
                <HeaderCheckboxIndeterminate
                  checked={allPageSelected}
                  indeterminate={somePageSelected && !allPageSelected}
                  disabled={pageIds.length === 0}
                  onChange={handleHeaderCheckbox}
                  ariaLabel={tab === 'deleted' ? 'انتخاب همهٔ حذف‌شده‌ها این صفحه' : 'انتخاب همهٔ پست‌های این صفحه'}
                />
              </th>
              <th className="px-4 py-3 text-xs font-semibold text-slate-500 pr-10">پست</th>
              <th className="px-4 py-3 text-xs font-semibold text-slate-500">دسته</th>
              <th className="px-4 py-3 text-xs font-semibold text-slate-500">وضعیت</th>
              <th className="px-4 py-3 text-xs font-semibold text-slate-500">آخرین ویرایش{tab === 'deleted' ? ' / حذف' : ''}</th>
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
              <tr><td colSpan={6} className="px-4 py-10"><ErrorState message={error} onRetry={fetchPosts} className="py-6" /></td></tr>
            ) : posts.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10"><EmptyState
                title={tab === 'deleted' ? 'چیزی در حذف‌شده‌ها نیست' : 'پستی یافت نشد'}
                description={q ? 'با این جستجو نتیجه‌ای نبود؛ جستجو را تغییر دهید.' : (tab === 'deleted' ? 'پست حذف‌شده‌ای ندارید.' : 'هنوز پستی ساخته نشده است. اولین پست را بسازید.')}
                action={tab === 'active' && !q ? <button data-testid="create-blog-post-button" onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"><Plus className="w-4 h-4" />ایجاد پست جدید</button> : undefined}
              /></td></tr>
            ) : (
              posts.map((post) => (
                <BlogPostRow
                  key={post.id}
                  post={post}
                  tab={tab}
                  isSelected={selectedIds.has(post.id)}
                  categoryName={categoryName(post.category_id)}
                  onToggleSelect={() => toggleSelect(post.id)}
                  onEdit={() => openEdit(post.id)}
                  onDelete={() => setDeleteTarget({ post, permanent: false })}
                  onRestore={async () => {
                    try {
                      await restoreBlogPost(post.id);
                      pushToast('پست بازیابی شد', 'success');
                    } catch (err) {
                      pushToast(err instanceof Error ? err.message : 'خطا در بازیابی', 'error');
                    }
                    fetchPosts();
                  }}
                  onPermanentDelete={() => setDeleteTarget({ post, permanent: true })}
                />
              ))
            )}
          </tbody>
        </table>

        {!loading && !error && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs text-slate-500">
              <span data-testid="blog-posts-summary">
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
                  aria-label="تعداد پست در هر صفحه"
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
              aria-label="صفحه‌بندی پست‌ها"
            >
              <button
                type="button"
                onClick={() => pushParams({ page: page - 1 <= 1 ? undefined : String(page - 1) })}
                disabled={page <= 1}
                aria-disabled={page <= 1}
                aria-label="صفحه قبلی"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
                قبلی
              </button>
              {buildPages(page, totalPages).map((p, i) =>
                p === '…' ? (
                  <span key={`gap-${i}`} className="px-1 text-slate-400">…</span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => pushParams({ page: p === 1 ? undefined : String(p) })}
                    aria-current={p === page ? 'page' : undefined}
                    aria-label={`صفحه ${toPersianDigits(p)}`}
                    className={cn(
                      'w-8 h-8 rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1',
                      p === page ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                    )}
                  >
                    {toPersianDigits(p)}
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => pushParams({ page: page + 1 >= totalPages ? String(totalPages) : String(page + 1) })}
                disabled={page >= totalPages}
                aria-disabled={page >= totalPages}
                aria-label="صفحه بعدی"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
              >
                بعدی
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            </nav>
          </div>
        )}
      </div>

      {/* Floating bulk bar (products-style) */}
      {selectedIds.size > 0 && !loading && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white rounded-2xl shadow-2xl px-5 py-3 flex flex-wrap items-center justify-center gap-4">
          <span className="text-sm font-medium">{toPersianDigits(selectedIds.size)} {tab === 'deleted' ? 'پست حذف‌شده' : 'پست'} انتخاب شده</span>
          <div className="flex items-center gap-2">
            {tab === 'active' ? (
              <>
                <button onClick={() => void handleBulkClick('publish')} disabled={bulkRunning} data-testid="bulk-publish" className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50">انتشار</button>
                <button onClick={() => void handleBulkClick('draft')} disabled={bulkRunning} data-testid="bulk-draft" className="px-3 py-1.5 text-xs bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors disabled:opacity-50">پیش‌نویس</button>
                <button onClick={() => void handleBulkClick('delete')} disabled={bulkRunning} data-testid="bulk-soft-delete" className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors disabled:opacity-50">انتقال به حذف‌شده‌ها</button>
              </>
            ) : (
              <>
                <button onClick={() => void handleBulkClick('restore')} disabled={bulkRunning} data-testid="bulk-restore" className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50">بازیابی</button>
                <button onClick={() => void handleBulkClick('permanent')} disabled={bulkRunning} data-testid="bulk-permanent-delete" className="px-3 py-1.5 text-xs bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors disabled:opacity-50">حذف دائمی</button>
              </>
            )}
            <button onClick={clearSelection} disabled={bulkRunning} className="px-3 py-1.5 text-xs text-slate-300 hover:text-white transition-colors disabled:opacity-50">لغو انتخاب</button>
          </div>
        </div>
      )}

      {confirmBulk && selectedIds.size > 0 && (
        <BulkConfirmDialog
          title={confirmBulk === 'permanent' ? 'حذف دائمی گروهی' : 'انتقال گروهی به حذف‌شده‌ها'}
          description={
            confirmBulk === 'permanent'
              ? 'این عمل بازگشت‌پذیر نیست و رکوردها به‌صورت نهایی پاک می‌شوند.'
              : 'پست‌ها به تب «حذف‌شده‌ها» منتقل می‌شوند و قابل بازیابی‌اند.'
          }
          count={selectedIds.size}
          confirmText={confirmBulk === 'permanent' ? 'حذف' : 'حذف'}
          running={bulkRunning}
          onCancel={() => setConfirmBulk(null)}
          onConfirm={() => {
            setConfirmBulk(null);
            void runBulk(confirmBulk);
          }}
        />
      )}

      {deleteTarget && (
        <BlogDeleteModal
          post={deleteTarget.post}
          permanent={deleteTarget.permanent}
          onClose={() => setDeleteTarget(null)}
          onDone={({ ok }) => {
            pushToast(
              ok ? (deleteTarget.permanent ? 'پست به‌صورت دائمی حذف شد' : 'پست به حذف‌شده‌ها منتقل شد') : 'حذف ناموفق بود',
              ok ? 'success' : 'error'
            );
            handleSingleDeleteDone();
          }}
        />
      )}

      <ToastViewport toasts={toasts} />
    </div>
  );
}

/** Header checkbox with the indeterminate state (React ref, like products). */
function HeaderCheckboxIndeterminate({
  checked,
  indeterminate,
  disabled,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  indeterminate: boolean;
  disabled: boolean;
  onChange: () => void;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      aria-label={ariaLabel}
      className="w-4 h-4 rounded border-slate-300 text-indigo-600 accent-indigo-600 cursor-pointer"
    />
  );
}

// ─── Row ──────────────────────────────────────────────────────────────────────
function BlogPostRow({
  post,
  tab,
  isSelected,
  categoryName,
  onToggleSelect,
  onEdit,
  onDelete,
  onRestore,
  onPermanentDelete,
}: {
  post: AdminBlogPost;
  tab: BlogTab;
  isSelected: boolean;
  categoryName: string;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRestore: () => void;
  onPermanentDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <tr
      onClick={tab === 'active' ? onEdit : onToggleSelect}
      className={`group border-b border-slate-50 hover:bg-slate-50/60 ${tab === 'active' ? 'cursor-pointer' : ''} ${tab === 'deleted' && isSelected ? 'bg-slate-100' : ''} transition-colors`}
    >
      <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={isSelected}
          onChange={onToggleSelect}
          aria-label={`انتخاب ${post.title}`}
          className="w-4 h-4 rounded border-slate-300 accent-indigo-600 cursor-pointer"
        />
      </td>
      <td className="px-4 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-12 h-8 rounded-md overflow-hidden bg-slate-100 shrink-0">
            {post.cover_image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={post.cover_image} alt="" className="object-cover w-full h-full" loading="lazy" />
            ) : (
              <span className="w-full h-full flex items-center justify-center text-slate-300">
                <FileText className="w-4 h-4" />
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className={`font-medium ${tab === 'deleted' ? 'text-slate-400 line-through ' : 'text-slate-800 '}text-sm truncate max-w-[220px]`}>{post.title}</p>
            <p className="text-xs text-slate-400 font-mono dir-ltr text-left truncate max-w-[220px]">/blog/{post.slug}</p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">{categoryName}</td>
      <td className="px-4 py-3.5"><BlogPostStatusBadge status={post.status} /></td>
      <td className="px-4 py-3.5 text-xs text-slate-400 whitespace-nowrap">
        {tab === 'deleted' && post.deleted_at
          ? `حذف: ${formatDateTime(post.deleted_at)}`
          : formatDateTime(post.updated_at)}
      </td>
      <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1">
          {tab === 'active' ? (
            post.status === 'published' && (
              <button
                onClick={(e) => { e.stopPropagation(); window.open(getBlogPostUrl(post.slug), '_blank', 'noopener,noreferrer'); }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition-colors"
                title={`مشاهده در سایت — /blog/${post.slug}`}
                aria-label="مشاهده در سایت"
              >
                <ExternalLink className="w-4 h-4" />
              </button>
            )
          ) : (
            <>
              <button
                onClick={onRestore}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                بازیابی
              </button>
              <button
                onClick={onPermanentDelete}
                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors"
                aria-label="حذف دائمی"
              >
                <Eraser className="w-4 h-4" />
              </button>
            </>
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
                <div className="absolute left-0 top-8 w-48 bg-white rounded-xl shadow-lg border border-slate-100 z-20 overflow-hidden">
                  {tab === 'active' && (
                    <div className="p-1">
                      <button
                        onClick={() => { onEdit(); setMenuOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
                      >
                        <Edit className="w-3.5 h-3.5 text-slate-400" />
                        ویرایش
                      </button>
                    </div>
                  )}
                  <div className="border-t border-slate-100 p-1">
                    {tab === 'active' ? (
                      <button
                        onClick={() => { onDelete(); setMenuOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        انتقال به حذف‌شده‌ها
                      </button>
                    ) : (
                      <button
                        onClick={() => { onRestore(); setMenuOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        بازیابی
                      </button>
                    )}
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

/** Typed-confirm modal for bulk delete / permanent (the «حذف» contract). */
function BulkConfirmDialog({
  title,
  description,
  count,
  confirmText,
  running,
  onCancel,
  onConfirm,
}: {
  title: string;
  description: string;
  count: number;
  confirmText: string;
  running: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState('');
  const ready = typed.trim() === confirmText;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!running) onCancel(); }} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-800">{title}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{toPersianDigits(count)} پست</p>
            </div>
          </div>
          <button onClick={() => { if (!running) onCancel(); }} aria-label="بستن" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 mt-4 leading-6">{description}</p>
        <p className="text-sm text-slate-600 mt-3">
          برای تأیید، عبارت <span className="font-mono font-bold text-rose-600">{confirmText}</span> را تایپ کنید:
        </p>
        <input
          dir="rtl"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          disabled={running}
          placeholder={confirmText}
          className="mt-2 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-slate-200 focus:border-rose-400 focus:ring-rose-500/20 disabled:opacity-60"
        />

        <div className="flex items-center justify-end gap-2 mt-5">
          <button onClick={onCancel} disabled={running} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50">انصراف</button>
          <button
            onClick={onConfirm}
            disabled={running || !ready}
            data-testid="bulk-confirm"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors disabled:opacity-50"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            تأیید
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
