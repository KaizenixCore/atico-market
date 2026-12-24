import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  Plus, Search, X, Trash2, CheckCircle2, AlertTriangle, Loader2, Edit,
  MoreHorizontal, RotateCcw, Store, ExternalLink, Power,
} from 'lucide-react';
import { DataTable, type DataTableSelection } from '@/components/shared/DataTable';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import {
  getBrands,
  createBrand,
  updateBrand,
  deleteBrand,
  restoreBrand,
  permanentlyDeleteBrand,
  type AdminBrand,
} from '@/lib/medusa-client';
import { toPersianDigits, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import {
  runBulkWithConcurrency,
  isAbortError,
  DEFAULT_BULK_CONCURRENCY,
  type BulkFailure,
} from '@/lib/bulk-ops';
import { parsePageParam, toPageParam } from '@/lib/pagination';
import { createColumnHelper, type ColumnDef } from '@tanstack/react-table';

/**
 * G34 — «مدیریت برندها».
 *
 * Rewrites the simple card grid into the G29-G33 management-table pattern:
 * فعال/حذف‌شده‌ها URL-owned, toggle is_active, حذف نرم/بازیابی/حذف دائمی,
 * bulk bar with typed confirmation, create/edit modal (name/logo/description/slug/is_active).
 */

type BrandsTab = 'active' | 'deleted';

const PAGE_SIZE = 10;
const LOAD_LIMIT = 1000;

function parseTab(raw: string | null): BrandsTab {
  return raw === 'deleted' ? 'deleted' : 'active';
}

/**
 * G34 — create/edit modal. The «صفحهٔ اختصاصی» is driven by the optional
 * latin-kebab `slug`: empty = no dedicated /brands/:slug page yet.
 */
import { BrandFormFields, EMPTY_BRAND_VALUES, brandSlugValid, type BrandFormValues } from '@/components/brands/BrandFormFields';

function BrandFormModal({
  mode,
  brand,
  onClose,
  onSaved,
}: {
  mode: 'create' | 'edit';
  brand?: AdminBrand;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState<BrandFormValues>(
    brand
      ? {
          name: brand.name,
          description: brand.description ?? '',
          logoUrl: brand.logo_url ?? '',
          slug: brand.slug ?? '',
          sortOrder: brand.sort_order ?? 0,
          isActive: brand.is_active ?? true,
        }
      : { ...EMPTY_BRAND_VALUES }
  );
  const set = <K extends keyof BrandFormValues>(k: K, v: BrandFormValues[K]) =>
    setValues((prev) => ({ ...prev, [k]: v }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, []);

  const submit = async () => {
    const trimmedName = values.name.trim();
    if (!trimmedName) { setError('نام برند الزامی است'); return; }
    const trimmedSlug = values.slug.trim();
    if (trimmedSlug && !brandSlugValid(trimmedSlug)) {
      setError('slug فقط می‌تواند شامل حروف انگلیسی کوچک، اعداد و خط تیره (-) باشد.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: trimmedName,
        description: values.description.trim() || null,
        logo_url: values.logoUrl.trim() || null,
        slug: trimmedSlug || null,
        is_active: values.isActive,
        sort_order: Math.max(0, Math.floor(Number(values.sortOrder) || 0)),
      };
      if (mode === 'edit' && brand) await updateBrand(brand.id, payload);
      else await createBrand(payload);
      onSaved();
    } catch (e: any) {
      setError(e?.message || 'خطا در ذخیره برند');
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!saving) onClose(); }} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-xl p-6" data-testid="brand-form-modal">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center flex-shrink-0">
              <Store className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">{mode === 'edit' ? 'ویرایش برند' : 'افزودن برند جدید'}</h3>
              {mode === 'edit' && brand && <p className="text-xs text-slate-500 mt-0.5">{brand.name}</p>}
            </div>
          </div>
          <button onClick={() => { if (!saving) onClose(); }} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors" aria-label="بستن">
            <X className="w-4 h-4" />
          </button>
        </div>

        <BrandFormFields values={values} set={set} error={error} />

        <div className="flex gap-2 mt-5">
          <button type="button" onClick={submit} disabled={saving || !values.name.trim()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50">
            {saving ? (<><Loader2 className="w-4 h-4 animate-spin" />در حال ذخیره...</>) : (<><CheckCircle2 className="w-4 h-4" />{mode === 'edit' ? 'ذخیره تغییرات' : 'ساخت برند'}</>)}
          </button>
          <button ref={cancelRef} type="button" onClick={() => { if (!saving) onClose(); }} disabled={saving}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50 transition-colors disabled:opacity-50">
            انصراف
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Row «...» menu: active tab → ویرایش/حذف (soft); deleted tab → بازیابی/حذف دائمی. */
function BrandActionsMenu({
  brand, onEdit, onDelete, onRestore, onPermanentDelete,
}: {
  brand: AdminBrand;
  onEdit?: (b: AdminBrand) => void;
  onDelete?: (b: AdminBrand) => void;
  onRestore?: (b: AdminBrand) => void;
  onPermanentDelete?: (b: AdminBrand) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 w-44 bg-white rounded-xl shadow-lg border border-slate-100 z-20 overflow-hidden">
            <div className="p-1">
              <button onClick={(e) => { e.stopPropagation(); onEdit?.(brand); setOpen(false); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 rounded-lg transition-colors">
                <Edit className="w-3.5 h-3.5 text-slate-400" />
                ویرایش
              </button>
            </div>
            <div className="border-t border-slate-100 p-1">
              {onRestore ? (
                <>
                  <button onClick={(e) => { e.stopPropagation(); onRestore(brand); setOpen(false); }} data-testid="brand-restore-action"
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors">
                    <RotateCcw className="w-3.5 h-3.5" />
                    بازیابی
                  </button>
                  {onPermanentDelete && (
                    <>
                      <div className="border-t border-slate-100 my-1" />
                      <button onClick={(e) => { e.stopPropagation(); onPermanentDelete(brand); setOpen(false); }} data-testid="brand-permanent-delete-action"
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-lg transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                        حذف دائمی
                      </button>
                    </>
                  )}
                </>
              ) : (
                <button onClick={(e) => { e.stopPropagation(); onDelete?.(brand); setOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-lg transition-colors">
                  <Trash2 className="w-3.5 h-3.5" />
                  حذف
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** G29 §5-1 — bulk SOFT delete (typed confirm above 5 rows). */
function BrandsBulkDeleteModal({
  count, running, progress, onConfirm, onClose,
}: {
  count: number;
  running: boolean;
  progress: { done: number; total: number } | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [confirmText, setConfirmText] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);
  const needsTypedConfirm = count > 5;
  const confirmReady = !needsTypedConfirm || confirmText.trim() === 'حذف';
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, []);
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
              <h3 className="text-base font-semibold text-slate-800">حذف گروهی برندها</h3>
              <p className="text-xs text-slate-500 mt-0.5">{toPersianDigits(count)} برند حذف می‌شود.</p>
            </div>
          </div>
          <button onClick={() => { if (!running) onClose(); }} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors" aria-label="بستن">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="mt-4 rounded-xl bg-amber-50 border border-amber-100 p-3">
          <p className="text-xs text-amber-800 leading-5">حذف قابل بازیابی است (حذف نرم) — برندها از جدول فعال پنهان می‌شوند اما بازیابی آن‌ها از تب «حذف‌شده‌ها» ممکن است.</p>
        </div>
        {needsTypedConfirm && (
          <div className="mt-4">
            <label className="text-xs text-slate-500" htmlFor="brands-bulk-delete-confirm">برای تأیید، عبارت <span className="font-semibold text-rose-600">حذف</span> را تایپ کنید</label>
            <input id="brands-bulk-delete-confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} disabled={running} placeholder="حذف"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-slate-200 focus:border-rose-400 focus:ring-rose-500/20 disabled:opacity-60" />
          </div>
        )}
        {progress && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
              <span className="flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />در حال حذف...</span>
              <span>{toPersianDigits(progress.done)} از {toPersianDigits(progress.total)} انجام شد</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-rose-500 rounded-full transition-all duration-200" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
            </div>
          </div>
        )}
        <div className="flex items-center justify-end gap-2 mt-5">
          <button ref={cancelRef} type="button" onClick={() => { if (!running) onClose(); }} disabled={running}
            className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50">انصراف</button>
          <button type="button" onClick={onConfirm} disabled={running || !confirmReady}
            className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50">
            <Trash2 className="w-4 h-4" />حذف
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** G31 — «حذف دائمی» typed confirmation (single = brand name, batch = «حذف دائمی»). */
function BrandsPermanentDeleteModal({
  names, running, progress, onConfirm, onClose,
}: {
  names: string[];
  running: boolean;
  progress: { done: number; total: number } | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [confirmText, setConfirmText] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);
  const single = names.length === 1;
  const phrase = single ? names[0] : 'حذف دائمی';
  const confirmReady = confirmText.trim() === phrase;
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!running) onClose(); }} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6" data-testid="brand-permanent-delete-modal">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">حذف دائمی برند{single ? '' : 'ها'}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{single ? names[0] : `${toPersianDigits(names.length)} برند`}</p>
            </div>
          </div>
          <button onClick={() => { if (!running) onClose(); }} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors" aria-label="بستن">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5 mt-4 leading-6">
          این عملیات <span className="font-bold">غیرقابل بازگشت</span> است: ردیف برند از پایگاه داده پاک می‌شود.
          محصولات لینک مستقیم به برند ندارند (نام برند در metadata محصول است) و محذوف نمی‌شوند.
        </p>
        <p className="text-sm text-slate-600 mt-3">
          برای تأیید، {single ? 'نام دقیق برند' : 'عبارت'}{' '}
          <span className="font-mono font-bold text-rose-600">{phrase}</span> را تایپ کنید:
        </p>
        <input dir="rtl" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} disabled={running} placeholder={phrase} data-testid="brand-permanent-delete-confirm-input"
          className="mt-3 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-slate-200 focus:border-rose-400 focus:ring-rose-500/20 disabled:opacity-60" />
        {progress && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
              <span className="flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" />در حال حذف دائمی...</span>
              <span>{toPersianDigits(progress.done)} / {toPersianDigits(progress.total)}</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-rose-700 rounded-full transition-all duration-200" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
            </div>
          </div>
        )}
        <div className="flex items-center justify-end gap-2 mt-5">
          <button ref={cancelRef} type="button" onClick={() => { if (!running) onClose(); }} disabled={running}
            className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50">انصراف</button>
          <button type="button" onClick={onConfirm} disabled={running || !confirmReady}
            className="inline-flex items-center gap-2 px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50">
            <Trash2 className="w-4 h-4" />حذف دائمی
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

const columnHelper = createColumnHelper<AdminBrand>();

export function BrandsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast, toasts } = useToast();
  const q = searchParams.get('q') || '';
  const tab = parseTab(searchParams.get('tab'));
  const pageIndex = parsePageParam(searchParams.get('page'), 100000);

  const [qInput, setQInput] = useState(q);
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  // G34-Fix — per-tab badge counts, fetched independently from the active
  // list (which is limited to ONE tab per request): «فعال» = is_active=true,
  // «حذف‌شده‌ها» = deleted_at IS NOT NULL. Never share a single counter.
  const [activeCount, setActiveCount] = useState(0);
  const [deletedCount, setDeletedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastClickedIdRef = useRef<string | null>(null);

  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkNotice, setBulkNotice] = useState<{ success: number; failed: BulkFailure[]; kind: 'delete' | 'restore' | 'permanent-delete' } | null>(null);
  const [showBulkDelete, setShowBulkDelete] = useState(false);
  const [permanentTargets, setPermanentTargets] = useState<AdminBrand[] | null>(null);
  const [formModal, setFormModal] = useState<{ mode: 'create' } | { mode: 'edit'; brand: AdminBrand } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const fetchBrands = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const [result, activeRes, deletedRes] = await Promise.all([
        getBrands({
          q: q || undefined,
          limit: LOAD_LIMIT,
          onlyDeleted: tab === 'deleted',
          signal: controller.signal,
        }),
        // G34-Fix — independent badge counts (each with its OWN filter):
        // always global (unaffected by `q`/tab), like the products page's
        // server-side published/draft stats.
        getBrands({ limit: 1, is_active: true, signal: controller.signal })
          .then((r) => r.count)
          .catch(() => 0),
        getBrands({ limit: 1, onlyDeleted: true, signal: controller.signal })
          .then((r) => r.count)
          .catch(() => 0),
      ]);
      if (requestId !== requestIdRef.current) return;
      setBrands(result.data);
      setTotalCount(result.count);
      setActiveCount(activeRes);
      setDeletedCount(deletedRes);
    } catch (err) {
      if (isAbortError(err) || requestId !== requestIdRef.current) return;
      setError(err instanceof Error ? err.message : 'خطا در دریافت برندها');
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [q, tab]);

  useEffect(() => {
    setQInput(q);
    if (selectedIds.size > 0) {
      setSelectedIds(new Set());
      pushToast('انتخاب‌ها با تغییر جستجو یا تب پاک شدند', 'success');
    }
    fetchBrands();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tab]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const updateParams = useCallback((patch: Record<string, string | undefined>, replace = false) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace });
  }, [searchParams, setSearchParams]);

  const goToPage = useCallback((nextPageIndex: number) => {
    updateParams({ page: nextPageIndex <= 0 ? undefined : toPageParam(nextPageIndex) }, true);
  }, [updateParams]);

  const handleSearch = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ q: qInput.trim() || undefined, page: undefined });
  }, [updateParams, qInput]);

  const handleClearSearch = useCallback(() => {
    setQInput('');
    updateParams({ q: undefined, page: undefined });
  }, [updateParams]);

  const handleTabChange = (nextTab: BrandsTab) => {
    if (nextTab === tab) return;
    updateParams({ tab: nextTab === 'deleted' ? 'deleted' : undefined, page: undefined });
  };

  const handlePageSizeChange = useCallback((next: number) => {
    setPageSize(next);
    updateParams({ page: undefined }, true);
  }, [updateParams]);

  const handleToggleActive = async (brand: AdminBrand) => {
    try {
      const updated = await updateBrand(brand.id, { is_active: !brand.is_active });
      await fetchBrands();
      pushToast(updated.is_active ? `برند «${brand.name}» فعال شد` : `برند «${brand.name}» غیرفعال شد`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت برند', 'error');
    }
  };

  const handleDelete = async (brand: AdminBrand) => {
    if (!confirm(`آیا مطمئن هستید که می‌خواهید «${brand.name}» را حذف کنید؟`)) return;
    try {
      await deleteBrand(brand.id);
      await fetchBrands();
      pushToast('برند حذف نرم شد و به تب حذف‌شده‌ها منتقل شد', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطا در حذف برند', 'error');
    }
  };

  const handleRestore = async (brand: AdminBrand) => {
    if (!confirm(`آیا مطمئن هستید که «${brand.name}» را بازیابی می‌کنید؟`)) return;
    try {
      await restoreBrand(brand.id);
      await fetchBrands();
      pushToast('برند بازیابی شد', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطا در بازیابی برند', 'error');
    }
  };

  const handlePermanentDelete = (brand: AdminBrand) => {
    if (tab !== 'deleted') return;
    setPermanentTargets([brand]);
  };

  const selectedBrands = useMemo(() => brands.filter((b) => selectedIds.has(b.id)), [brands, selectedIds]);

  const toggleRow = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
    lastClickedIdRef.current = id;
  }, []);

  const shiftSelectRow = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const order = brands.map((b) => b.id);
      const anchor = lastClickedIdRef.current && order.includes(lastClickedIdRef.current) ? lastClickedIdRef.current : order[0];
      const a = order.indexOf(anchor);
      const b = order.indexOf(id);
      if (a === -1 || b === -1) return prev;
      const next = new Set(prev);
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) next.add(order[i]);
      return next;
    });
    lastClickedIdRef.current = id;
  }, [brands]);

  const togglePage = useCallback((ids: string[], select: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (select) ids.forEach((id) => next.add(id)); else ids.forEach((id) => next.delete(id));
      return next;
    });
  }, []);

  const selectAllFiltered = useCallback(() => {
    if (brands.length === 0) return;
    setSelectedIds(new Set(brands.map((b) => b.id)));
    pushToast(`${toPersianDigits(brands.length)} برند انتخاب شد`, 'success');
  }, [brands, pushToast]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    lastClickedIdRef.current = null;
  }, []);

  const runSoftDelete = async () => {
    if (bulkRunning || selectedBrands.length === 0) return;
    const items = selectedBrands.map((b) => ({ id: b.id, name: b.name }));
    setBulkRunning(true);
    setBulkProgress({ done: 0, total: items.length });
    setBulkNotice(null);
    try {
      const outcome = await runBulkWithConcurrency(items, async (item) => { await deleteBrand(item.id); },
        DEFAULT_BULK_CONCURRENCY, (done, total) => setBulkProgress({ done, total }));
      if (outcome.failed.length === 0) {
        pushToast(`${toPersianDigits(outcome.succeeded.length)} برند حذف نرم شد`, 'success');
        setBulkNotice(null);
        setSelectedIds(new Set());
        lastClickedIdRef.current = null;
      } else {
        setBulkNotice({ success: outcome.succeeded.length, failed: outcome.failed, kind: 'delete' });
        pushToast(`${toPersianDigits(outcome.succeeded.length)} مورد انجام شد، ${toPersianDigits(outcome.failed.length)} مورد ناموفق`, 'error');
        setSelectedIds(new Set(outcome.failed.map((f) => f.id)));
      }
      await fetchBrands();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطای نامشخص', 'error');
    } finally {
      setBulkRunning(false);
      setBulkProgress(null);
      setShowBulkDelete(false);
    }
  };

  const runRestore = async () => {
    if (bulkRunning || selectedBrands.length === 0) return;
    const items = selectedBrands.map((b) => ({ id: b.id, name: b.name }));
    setBulkRunning(true);
    setBulkProgress({ done: 0, total: items.length });
    setBulkNotice(null);
    try {
      const outcome = await runBulkWithConcurrency(items, async (item) => { await restoreBrand(item.id); },
        DEFAULT_BULK_CONCURRENCY, (done, total) => setBulkProgress({ done, total }));
      if (outcome.failed.length === 0) {
        pushToast(`${toPersianDigits(outcome.succeeded.length)} برند بازیابی شد`, 'success');
        setBulkNotice(null);
        setSelectedIds(new Set());
        lastClickedIdRef.current = null;
      } else {
        setBulkNotice({ success: outcome.succeeded.length, failed: outcome.failed, kind: 'restore' });
        pushToast(`${toPersianDigits(outcome.succeeded.length)} مورد انجام شد، ${toPersianDigits(outcome.failed.length)} مورد ناموفق`, 'error');
        setSelectedIds(new Set(outcome.failed.map((f) => f.id)));
      }
      await fetchBrands();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطای نامشخص', 'error');
    } finally {
      setBulkRunning(false);
      setBulkProgress(null);
    }
  };

  const runPermanentDelete = async (targets: AdminBrand[]) => {
    if (bulkRunning || targets.length === 0) return;
    const items = targets.map((b) => ({ id: b.id, name: b.name }));
    setBulkRunning(true);
    setBulkProgress({ done: 0, total: items.length });
    setBulkNotice(null);
    try {
      const outcome = await runBulkWithConcurrency(items, async (item) => { await permanentlyDeleteBrand(item.id); },
        DEFAULT_BULK_CONCURRENCY, (done, total) => setBulkProgress({ done, total }));
      if (outcome.failed.length === 0) {
        pushToast(`${toPersianDigits(outcome.succeeded.length)} برند حذف دائمی شد`, 'success');
        setBulkNotice(null);
        setSelectedIds(new Set());
        lastClickedIdRef.current = null;
      } else {
        setBulkNotice({ success: outcome.succeeded.length, failed: outcome.failed, kind: 'permanent-delete' });
        pushToast(`${toPersianDigits(outcome.succeeded.length)} مورد انجام شد، ${toPersianDigits(outcome.failed.length)} مورد رد شد`, 'error');
        setSelectedIds(new Set(outcome.failed.map((f) => f.id)));
      }
      await fetchBrands();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'خطای نامشخص', 'error');
    } finally {
      setBulkRunning(false);
      setBulkProgress(null);
      setPermanentTargets(null);
    }
  };

  const columns = useMemo<ColumnDef<AdminBrand>[]>(() => [
    columnHelper.accessor('name', {
      header: 'برند',
      cell: (info) => {
        const b = info.row.original;
        return (
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg overflow-hidden bg-white border border-slate-100 flex-shrink-0">
              {b.logo_url ? (
                <img src={b.logo_url} alt={b.name} className="w-full h-full object-contain"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-indigo-600 font-bold text-xs">{b.name[0] || '؟'}</div>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800 truncate max-w-48">
                {b.name}
                {b.is_active ? null : <span className="mr-1.5 text-[10px] font-medium text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">غیرفعال</span>}
              </p>
              {b.description && <p className="text-xs text-slate-400 truncate max-w-48">{b.description}</p>}
            </div>
          </div>
        );
      },
      enableSorting: false,
    }) as ColumnDef<AdminBrand>,

    columnHelper.accessor('slug', {
      header: 'صفحهٔ اختصاصی',
      cell: (info) => {
        const b = info.row.original;
        return b.slug ? (
          <span className="inline-flex items-center gap-1 text-xs text-indigo-600 font-mono bg-indigo-50 px-2 py-0.5 rounded">
            <ExternalLink className="w-3 h-3" />/brands/{b.slug}
          </span>
        ) : <span className="text-xs text-slate-400">—</span>;
      },
      enableSorting: false,
    }) as ColumnDef<AdminBrand>,

    columnHelper.display({
      id: 'is_active',
      header: 'وضعیت',
      cell: (info) => {
        const b = info.row.original;
        return (
          <div className="flex items-center">
            <button type="button" onClick={(e) => { e.stopPropagation(); handleToggleActive(b); }} disabled={bulkRunning}
              title="فعال/غیرفعال — غیرفعال‌ها از فروشگاه پنهان می‌شوند" data-testid={`brand-toggle-${b.id}`}
              className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-colors border',
                b.is_active ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100' : 'bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200')}>
              {b.is_active ? (<><CheckCircle2 className="w-3 h-3" />فعال</>) : (<><Power className="w-3 h-3" />غیرفعال</>)}
            </button>
          </div>
        );
      },
    }) as ColumnDef<AdminBrand>,

    columnHelper.accessor('created_at', {
      header: 'تاریخ ثبت',
      cell: (info) => <span className="text-xs text-slate-500">{formatDate(info.getValue())}</span>,
      enableSorting: false,
    }) as ColumnDef<AdminBrand>,

    columnHelper.display({
      id: 'actions',
      header: '',
      cell: (info) => (
        <div className="flex justify-end">
          <BrandActionsMenu
            brand={info.row.original}
            onEdit={tab === 'active' ? (b) => setFormModal({ mode: 'edit', brand: b }) : undefined}
            onDelete={tab === 'active' ? handleDelete : undefined}
            onRestore={tab === 'deleted' ? handleRestore : undefined}
            onPermanentDelete={tab === 'deleted' ? handlePermanentDelete : undefined}
          />
        </div>
      ),
    }) as ColumnDef<AdminBrand>,
  ], [handleToggleActive, handleDelete, handleRestore, handlePermanentDelete, tab, bulkRunning]);

  return (
    <div className="space-y-5" dir="rtl">
      <PageHeader title="مدیریت برندها" subtitle="برندهای محصولات را مدیریت کنید" />

      <div className="flex items-center gap-2 flex-wrap" role="tablist" aria-label="نمایش برندها">
        {(['active', 'deleted'] as BrandsTab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => handleTabChange(t)}
            data-testid={t === 'deleted' ? 'brands-tab-deleted' : 'brands-tab-active'}
            className={cn('px-4 py-2 text-sm font-medium rounded-xl transition-colors border',
              tab === t ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border-transparent')}>
            {t === 'active' ? 'فعال' : 'حذف‌شده‌ها'}
            <span className={cn('mr-1.5 text-xs', tab === t ? 'text-white/80' : 'text-slate-400')}>({toPersianDigits(t === 'active' ? activeCount : deletedCount)})</span>
          </button>
        ))}
        <span className="text-xs text-slate-500 mr-1">غیرفعال‌ها از فروشگاه، فهرست برندها و صفحهٔ برند پنهان می‌شوند.</span>
      </div>

      <div className="bg-white rounded-2xl card-shadow overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row gap-3">
            <form onSubmit={handleSearch} className="flex-1">
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type="text" value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="جستجو در نام برند..." data-testid="brands-search-input"
                  className="w-full pr-10 pl-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-slate-50 placeholder:text-slate-400" />
                {q && <button type="button" onClick={handleClearSearch} className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-700">پاک کردن</button>}
              </div>
            </form>
            <button type="button" onClick={() => setFormModal({ mode: 'create' })} disabled={bulkRunning}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors disabled:opacity-50">
              <Plus className="w-4 h-4" />افزودن برند
            </button>
          </div>
        </div>

        {error ? (
          <ErrorState message={error} onRetry={() => fetchBrands()} />
        ) : brands.length === 0 && !loading ? (
          <EmptyState
            title="برندی یافت نشد"
            description={q ? `برندی با نام «${q}» پیدا نشد. جستجوی دیگری امتحان کنید.` : tab === 'deleted' ? 'برند حذف‌شده‌ای وجود ندارد.' : 'هنوز برندی ثبت نکرده‌اید. اولین برند خود را ثبت کنید.'}
            icon={<Store className="w-8 h-8 text-slate-400" />}
            action={!q && tab === 'active' ? (
              <button type="button" onClick={() => setFormModal({ mode: 'create' })}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors">
                <Plus className="w-4 h-4" />افزودن برند
              </button>
            ) : undefined}
          />
        ) : (
          <DataTable
            key={pageSize}
            data={brands}
            columns={columns}
            isLoading={loading}
            emptyMessage="هیچ برندی یافت نشد"
            pageSize={pageSize}
            onPageSizeChange={handlePageSizeChange}
            pageSizeSelectId="brands-page-size"
            // G34-Fix — clicking the ROW opens the same edit modal as
            // «...» → «ویرایش» (active tab only). The checkbox cell and the
            // actions menu already call stopPropagation, so they never
            // trigger the row click.
            onRowClick={tab === 'active' ? (b) => setFormModal({ mode: 'edit', brand: b }) : undefined}
            totalCount={totalCount}
            pageIndex={pageIndex}
            onPageIndexChange={goToPage}
            selection={{
              selectedIds,
              getRowId: (b) => b.id,
              getRowLabel: (b) => `انتخاب ${b.name}`,
              onToggleRow: toggleRow,
              onTogglePage: togglePage,
              onShiftToggleRow: shiftSelectRow,
            }}
          />
        )}
      </div>

      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 inset-x-0 mx-auto max-w-3xl bg-slate-900 text-white rounded-2xl shadow-2xl px-5 py-3 flex items-center justify-between gap-4 z-40">
          <span className="text-sm">
            {toPersianDigits(selectedIds.size)} برند انتخاب شده{' '}
            <button type="button" onClick={selectAllFiltered} className="underline text-xs text-slate-300">انتخاب همهٔ {toPersianDigits(brands.length)} برند فیلترشده</button>
          </span>
          <div className="flex items-center gap-2">
            {tab === 'deleted' ? (
              <>
                <button type="button" onClick={runRestore} disabled={bulkRunning} data-testid="brands-bulk-restore-button"
                  className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50">بازیابی</button>
                <button type="button" onClick={() => setPermanentTargets(selectedBrands)} disabled={bulkRunning} data-testid="brands-bulk-permanent-delete-button"
                  className="px-3 py-1.5 text-xs bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors disabled:opacity-50">حذف دائمی</button>
              </>
            ) : (
              <button type="button" onClick={() => setShowBulkDelete(true)} disabled={bulkRunning}
                className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors disabled:opacity-50">حذف</button>
            )}
            <button type="button" onClick={clearSelection} disabled={bulkRunning}
              className="px-3 py-1.5 text-xs text-slate-300 hover:text-white transition-colors disabled:opacity-50">لغو انتخاب</button>
          </div>
        </div>
      )}

      {bulkNotice && (
        <div role="alert" data-testid="brands-bulk-notice" className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-sm">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="font-medium text-rose-700">{toPersianDigits(bulkNotice.success)} مورد انجام شد، {toPersianDigits(bulkNotice.failed.length)} مورد ناموفق</p>
            <button type="button"
              onClick={() => { if (bulkNotice.kind === 'delete') runSoftDelete(); else if (bulkNotice.kind === 'restore') runRestore(); else runPermanentDelete(selectedBrands); }}
              disabled={bulkRunning} className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors disabled:opacity-50">تلاش مجدد برای ناموفق‌ها</button>
          </div>
          <div className="max-h-40 overflow-y-auto border border-rose-100 rounded-xl divide-y divide-rose-50 mt-2">
            {bulkNotice.failed.map((f) => (
              <div key={f.id} className="px-3 py-2 text-xs">
                <p className="font-medium text-slate-700">{f.name}</p>
                <p className="text-rose-500 mt-0.5">{f.error}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {showBulkDelete && (
        <BrandsBulkDeleteModal count={selectedIds.size} running={bulkRunning} progress={bulkProgress}
          onConfirm={runSoftDelete} onClose={() => { if (!bulkRunning) setShowBulkDelete(false); }} />
      )}

      {formModal && (
        <BrandFormModal mode={formModal.mode} brand={formModal.mode === 'edit' ? formModal.brand : undefined}
          onClose={() => { if (!bulkRunning) setFormModal(null); }}
          onSaved={() => {
            setFormModal(null);
            pushToast(formModal.mode === 'edit' ? 'تغییرات برند ذخیره شد' : 'برند ساخته شد', 'success');
            fetchBrands();
          }} />
      )}

      {permanentTargets && (
        <BrandsPermanentDeleteModal names={permanentTargets.map((b) => b.name)} running={bulkRunning} progress={bulkProgress}
          onConfirm={() => runPermanentDelete(permanentTargets)} onClose={() => { if (!bulkRunning) setPermanentTargets(null); }} />
      )}

      <ToastViewport toasts={toasts} />
    </div>
  );
}
