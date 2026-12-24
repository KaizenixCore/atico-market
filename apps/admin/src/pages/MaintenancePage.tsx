import React, { useEffect, useState, useCallback } from 'react';
import {
  RefreshCw,
  Trash2,
  Clock,
  AlertCircle,
  CheckCircle2,
  Search,
  Settings2,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { adminApiFetch } from '@/lib/medusa-client';
import { toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';

// ─── Types ──────────────────────────────────────────────────────────────────

interface AbandonedCartItem {
  id: string;
  title: string;
  quantity: number;
  unit_price: number;
  thumbnail?: string;
  variant_sku?: string;
  product_title?: string;
}

interface AbandonedCart {
  id: string;
  email?: string | null;
  customer_id?: string | null;
  created_at?: string | Date;
  updated_at?: string | Date;
  completed_at?: string | Date | null;
  region_id?: string | null;
  currency_code?: string;
  total?: number;
  item_total?: number;
  items?: AbandonedCartItem[];
  customer_first_name?: string;
  customer_last_name?: string;
  customer_phone?: string;
  shipping_phone?: string;
  shipping_first_name?: string;
  shipping_last_name?: string;
}

interface AutoCleanStatus {
  enabled: boolean;
  lastRun?: string;
  nextRun?: string;
}

// ─── Component ──────────────────────────────────────────────────────────────

export function MaintenancePage() {
  const [carts, setCarts] = useState<AbandonedCart[]>([]);
  const [loading, setLoading] = useState(true);
  const [clearingCache, setClearingCache] = useState(false);
  const [cacheCleared, setCacheCleared] = useState(false);
  const [cacheResult, setCacheResult] = useState<{ method?: string; duration?: string; timestamp?: string; note?: string } | null>(null);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [autoClean, setAutoClean] = useState<AutoCleanStatus>({ enabled: false });
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [daysInput, setDaysInput] = useState(7);    // user input value
  const [daysQuery, setDaysQuery] = useState(7);     // actual query value (only updates on manual refresh)
  const [cleanHour, setCleanHour] = useState(0);
  const [cleanMinute, setCleanMinute] = useState(0);

  const showNotif = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  const loadCarts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApiFetch<{ carts: AbandonedCart[] }>(
        '/admin/custom/maintenance',
        { params: { days: daysQuery } }
      );
      setCarts(data.carts || []);
    } catch (err: any) {
      showNotif('error', err.message || 'خطا در بارگذاری سبدهای رها شده');
    } finally {
      setLoading(false);
    }
  }, [daysQuery]);

  const loadAutoCleanStatus = useCallback(async () => {
    try {
      const data = await adminApiFetch<{ enabled: boolean; cleanHour?: number; cleanMinute?: number; lastRun?: string; nextRun?: string }>(
        '/admin/custom/maintenance/auto-clean'
      );
      setAutoClean(data);
      if (data.cleanHour !== undefined) setCleanHour(data.cleanHour);
      if (data.cleanMinute !== undefined) setCleanMinute(data.cleanMinute);
    } catch {
      // Auto-clean endpoint may not exist yet
    }
  }, []);

  useEffect(() => {
    loadCarts();
    loadAutoCleanStatus();
    // Only run once on mount — no auto-polling
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Cache Clear ──────────────────────────────────────────────────────────

  const handleClearCache = async () => {
    setClearingCache(true);
    setCacheCleared(false);
    setCacheResult(null);
    try {
      const result = await adminApiFetch<{ success: boolean; message: string; details?: { method?: string; duration?: string; timestamp?: string; note?: string } }>('/admin/custom/maintenance', {
        method: 'POST',
        body: JSON.stringify({ action: 'clear-cache' }),
      });
      setCacheCleared(true);
      setCacheResult(result.details || null);
      showNotif('success', result.message || 'کش سیستم با موفقیت پاک شد');
    } catch (err: any) {
      showNotif('error', err.message || 'خطا در پاک‌سازی کش');
    } finally {
      setClearingCache(false);
    }
  };

  // ─── Delete Carts ─────────────────────────────────────────────────────────

  const handleDeleteCart = async (cartId: string) => {
    setDeletingIds((prev) => new Set(prev).add(cartId));
    try {
      const result = await adminApiFetch<{ success: boolean; deletedCount: number; message: string; results?: Array<{ id: string; success: boolean; reason?: string }> }>('/admin/custom/maintenance', {
        method: 'POST',
        body: JSON.stringify({ action: 'delete-carts', cartIds: [cartId] }),
      });
      if (result.success && result.deletedCount > 0) {
        // Only remove from UI if server actually deleted it
        setCarts((prev) => prev.filter((c) => c.id !== cartId));
        setSelectedIds((prev) => { const next = new Set(prev); next.delete(cartId); return next; });
        showNotif('success', result.message);
      } else {
        const reason = result.results?.[0]?.reason || 'شرایط ایمنی برای حذف احراز نشد';
        showNotif('error', reason);
      }
    } catch (err: any) {
      showNotif('error', err.message || 'خطا در حذف سبد خرید');
    } finally {
      // Always refetch to ensure UI matches server state
      loadCarts();
      setDeletingIds((prev) => { const next = new Set(prev); next.delete(cartId); return next; });
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`آیا از حذف ${toPersianDigits(selectedIds.size)} سبد خرید اطمینان دارید؟`)) return;

    const ids = Array.from(selectedIds);
    setDeletingIds((prev) => new Set([...prev, ...ids]));
    try {
      const result = await adminApiFetch<{ success: boolean; deletedCount: number; message: string; results?: Array<{ id: string; success: boolean; reason?: string }> }>('/admin/custom/maintenance', {
        method: 'POST',
        body: JSON.stringify({ action: 'delete-carts', cartIds: ids }),
      });
      if (result.success && result.deletedCount > 0) {
        setSelectedIds(new Set());
        showNotif('success', result.message);
      } else {
        const failedReasons = result.results
          ?.filter((r) => !r.success)
          .map((r) => r.reason)
          .filter(Boolean)
          .join('; ') || 'شرایط ایمنی برای حذف احراز نشد';
        showNotif('error', failedReasons);
      }
    } catch (err: any) {
      showNotif('error', err.message || 'خطا در حذف گروهی سبدها');
    } finally {
      // Always refetch to ensure UI matches server state
      loadCarts();
      setDeletingIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
    }
  };

  // ─── Auto-clean Toggle ────────────────────────────────────────────────────

  const handleToggleAutoClean = async () => {
    const newState = !autoClean.enabled;
    try {
      const data = await adminApiFetch<{ enabled: boolean; lastRun?: string; nextRun?: string }>(
        '/admin/custom/maintenance/auto-clean',
        {
          method: 'POST',
          body: JSON.stringify({ enabled: newState, daysThreshold: daysQuery, cleanHour, cleanMinute }),
        }
      );
      setAutoClean(data);
      showNotif('success', newState ? 'پاک‌سازی خودکار فعال شد' : 'پاک‌سازی خودکار غیرفعال شد');
    } catch (err: any) {
      showNotif('error', err.message || 'خطا در تغییر وضعیت');
    }
  };

  // ─── Helpers ──────────────────────────────────────────────────────────────

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === carts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(carts.map((c) => c.id)));
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return new Intl.DateTimeFormat('fa-IR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(d);
    } catch {
      return dateStr;
    }
  };

  const daysAgo = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6" dir="rtl">
      <PageHeader title="نگهداری سیستم" subtitle="مدیریت کش، سبدهای رها شده و زمان‌بندی خودکار" />

      {notification && (
        <div className={cn(
          'flex items-center gap-2 p-4 rounded-xl border text-sm',
          notification.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-rose-50 border-rose-200 text-rose-800'
        )}>
          {notification.type === 'success'
            ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            : <AlertCircle className="w-4 h-4 flex-shrink-0" />
          }
          {notification.message}
        </div>
      )}

      {/* ─── Card 1: Cache Clear ─────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-6 card-shadow">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center">
            <RefreshCw className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-800">پاک‌سازی کش</h3>
            <p className="text-xs text-slate-400 mt-0.5">پاک کردن کش Redis و حافظه موقت سیستم</p>
          </div>
        </div>
        <button
          onClick={handleClearCache}
          disabled={clearingCache}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50"
        >
          {clearingCache ? (
            <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />در حال پاک‌سازی...</>
          ) : (
            <><RefreshCw className="w-4 h-4" />پاک‌سازی کش</>
          )}
        </button>
        {cacheCleared && (
          <div className="mt-3 p-3 bg-emerald-50 border border-emerald-100 rounded-xl">
            <div className="flex items-center gap-2 text-sm text-emerald-800 mb-1">
              <CheckCircle2 className="w-4 h-4" />
              <span className="font-medium">کش با موفقیت پاک شد</span>
            </div>
            {cacheResult && (
              <div className="text-xs text-emerald-700 space-y-0.5 mr-6">
                <p>روش: {cacheResult.method}</p>
                <p>مدت زمان: {cacheResult.duration}</p>
                <p className="text-emerald-600 mt-1">{cacheResult.note}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── Card 2: Abandoned Carts ─────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-6 card-shadow">
        <div className="flex items-center justify-between mb-5 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center">
              <Trash2 className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">سبدهای خرید رها شده</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                سبدهایی با بیش از {toPersianDigits(daysQuery)} روز از ایجادشان
                {daysQuery === 0 && <span className="text-amber-500 mr-1">(همه سبدها)</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500">حداقل روز:</label>
              <input
                type="number"
                value={daysInput}
                onChange={(e) => setDaysInput(Math.max(0, Number(e.target.value)))}
                className="w-16 px-2 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                min={0}
              />
            </div>
            <button
              onClick={() => { setDaysQuery(daysInput); loadCarts(); }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors"
              title="جستجو"
            >
              <Search className="w-3.5 h-3.5" />جستجو
            </button>
            <button
              onClick={loadCarts}
              className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
              title="بروزرسانی"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {selectedIds.size > 0 && (
          <div className="flex items-center gap-3 mb-4 p-3 bg-rose-50 rounded-xl">
            <span className="text-sm text-rose-700">
              {toPersianDigits(selectedIds.size)} سبد انتخاب شده
            </span>
            <button
              onClick={handleDeleteSelected}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 text-white text-xs font-medium rounded-lg hover:bg-rose-700 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />حذف انتخاب شده‌ها
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-14 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : carts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mb-3">
              <Trash2 className="w-7 h-7 text-slate-400" />
            </div>
            <p className="text-sm font-medium text-slate-600">سبد رها شده‌ای یافت نشد</p>
            <p className="text-xs text-slate-400 mt-1">همه سبدها به روز هستند</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-right px-3 py-3 text-xs font-bold text-slate-500 w-10">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === carts.length && carts.length > 0}
                      onChange={toggleSelectAll}
                      className="accent-indigo-500 w-4 h-4"
                    />
                  </th>
                  <th className="text-right px-3 py-3 text-xs font-bold text-slate-500">مشتری</th>
                  <th className="text-right px-3 py-3 text-xs font-bold text-slate-500">موبایل / ایمیل</th>
                  <th className="text-right px-3 py-3 text-xs font-bold text-slate-500">محصولات</th>
                  <th className="text-right px-3 py-3 text-xs font-bold text-slate-500">مبلغ کل</th>
                  <th className="text-right px-3 py-3 text-xs font-bold text-slate-500">تاریخ ایجاد</th>
                  <th className="text-right px-3 py-3 text-xs font-bold text-slate-500">سن</th>
                  <th className="text-left px-3 py-3 text-xs font-bold text-slate-500">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {carts.map((cart) => (
                  <tr key={cart.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-3 py-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(cart.id)}
                        onChange={() => toggleSelect(cart.id)}
                        className="accent-indigo-500 w-4 h-4"
                      />
                    </td>
                    <td className="px-3 py-3.5">
                      {cart.customer_id ? (
                        <span className="text-sm font-medium text-slate-800">
                          {[cart.customer_first_name, cart.customer_last_name].filter(Boolean).join(' ') || '—'}
                        </span>
                      ) : (
                        <span className="text-sm text-slate-400">مهمان</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="text-sm text-slate-600">
                        {cart.customer_phone && <span dir="ltr" className="block">{cart.customer_phone}</span>}
                        {!cart.customer_phone && cart.shipping_phone && <span dir="ltr" className="block text-xs text-slate-400">{cart.shipping_phone}</span>}
                        <span className="text-xs text-slate-400">{cart.email || '—'}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      {cart.items && cart.items.length > 0 ? (
                        <div className="text-xs text-slate-600 max-w-[200px] truncate" title={cart.items.map(i => `${i.title} (${i.quantity}x)`).join(', ')}>
                          {cart.items.map(i => `${i.title} (${toPersianDigits(i.quantity)}x)`).join(', ')}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="text-sm font-medium text-slate-800" dir="ltr">
                        {cart.total ? toPersianDigits(cart.total) + ' ریال' : '—'}
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="text-sm text-slate-600">{cart.created_at ? formatDate(cart.created_at as string) : '—'}</span>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className={cn(
                        'text-xs px-2 py-1 rounded-lg font-medium',
                        cart.created_at && daysAgo(cart.created_at as string) > 30
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      )}>
                        {cart.created_at ? toPersianDigits(daysAgo(cart.created_at as string)) + ' روز' : '—'}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-left">
                      <button
                        onClick={() => handleDeleteCart(cart.id)}
                        disabled={deletingIds.has(cart.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                        title="حذف"
                      >
                        {deletingIds.has(cart.id) ? (
                          <div className="w-4 h-4 border-2 border-rose-300 border-t-rose-600 rounded-full animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── Card 3: Auto-clean Schedule ─────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-6 card-shadow">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center">
            <Clock className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-800">زمان‌بندی خودکار</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              پاک‌سازی خودکار سبدهای رها شده با مکانیزم scheduled-jobs مدوسا
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-slate-700">وضعیت پاک‌سازی خودکار</span>
            {autoClean.lastRun && (
              <span className="text-xs text-slate-400">
                آخرین اجرا: {formatDate(autoClean.lastRun)}
              </span>
            )}
          </div>
          <button
            onClick={handleToggleAutoClean}
            className={cn(
              'relative w-12 h-6 rounded-full transition-colors',
              autoClean.enabled ? 'bg-emerald-500' : 'bg-gray-300'
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all',
                autoClean.enabled ? 'left-0.5' : 'right-0.5'
              )}
            />
          </button>
        </div>

        {/* Time picker for auto-clean schedule */}
        <div className="mt-4 p-4 bg-slate-50 rounded-xl">
          <div className="flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-slate-500" />
            <span className="text-sm font-medium text-slate-700">ساعت اجرای روزانه</span>
            <span className="text-xs text-slate-400">(بر اساس ساعت رسمی ایران)</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <select
                value={cleanHour}
                onChange={(e) => setCleanHour(Number(e.target.value))}
                className="px-2 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white"
              >
                {Array.from({ length: 24 }, (_, i) => (
                  <option key={i} value={i}>{toPersianDigits(i).padStart(2, '۰')}</option>
                ))}
              </select>
              <span className="text-sm text-slate-500">:</span>
              <select
                value={cleanMinute}
                onChange={(e) => setCleanMinute(Number(e.target.value))}
                className="px-2 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white"
              >
                {[0, 15, 30, 45].map((m) => (
                  <option key={m} value={m}>{toPersianDigits(m).padStart(2, '۰')}</option>
                ))}
              </select>
            </div>
            <span className="text-xs text-slate-400">ساعت</span>
          </div>
        </div>

        {autoClean.enabled && (
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            پاک‌سازی خودکار فعال است و روزانه در ساعت {toPersianDigits(cleanHour).padStart(2, '۰')}:{toPersianDigits(cleanMinute).padStart(2, '۰')} به وقت ایران اجرا می‌شود
          </div>
        )}
        {!autoClean.enabled && (
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            <span className="text-xs text-slate-500">ساعت ذخیره شده: {toPersianDigits(cleanHour).padStart(2, '۰')}:{toPersianDigits(cleanMinute).padStart(2, '۰')} به وقت ایران</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default MaintenancePage;