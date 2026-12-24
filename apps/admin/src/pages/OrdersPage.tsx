import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  RefreshCw,
  Trash2,
  RotateCcw,
  X,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import {
  getOrdersPlaceholder,
  getDeletedOrders,
  softDeleteOrderV2,
  restoreOrder,
  permanentDeleteOrder,
  updateOrderStatus,
} from '@/lib/medusa-client';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';
import { OrderStatsCards, computeOrderStats } from '@/components/orders/OrderStatsCards';
import { OrdersTable } from '@/components/orders/OrdersTable';
import {
  runBulkWithConcurrency,
  describeBulkOutcome,
  formatBulkFailure,
  isAbortError,
} from '@/lib/bulk-ops';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import type { MedusaOrder } from '@/types/medusa';

type OrdersView = 'live' | 'deleted';

const orderLabel = (o: MedusaOrder) => `سفارش #${o.display_id ?? o.id.slice(0, 8)}`;
const orderPhrase = (o: MedusaOrder) => String(o.display_id ?? o.id.slice(0, 8));

/**
 * G32-Fix2 — a 404 (or *not-found* message) means the row was deleted by
 * another session and only survives in this stale list. Instead of a raw
 * error, the caller removes it and tells the admin it is already gone.
 */
const isNotFoundError = (err: unknown): boolean => {
  if (err && typeof err === 'object' && (err as any)?.status === 404) return true;
  const msg = err instanceof Error ? err.message : '';
  return msg.includes('یافت نشد') || msg.includes('not found') || msg.includes('not_found');
};

interface ConfirmModalState {
  mode: 'soft' | 'permanent';
  orders: MedusaOrder[];
  phrase: string;
}

export function OrdersPage() {
  const { pushToast, toasts } = useToast();

  const [view, setView] = useState<OrdersView>('live');
  const [orders, setOrders] = useState<MedusaOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // G32 — row selection (current-page scope, exactly like the products page).
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Confirmation targets.
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState | null>(null);
  const [paidOverride, setPaidOverride] = useState<MedusaOrder | null>(null);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [bulkDetails, setBulkDetails] = useState<string[]>([]);
  /** G32-Fix2 — rows per page (client-side; both lists are fully fetched). */
  const [pageSize, setPageSize] = useState(10);
  /** G32-Fix2 — multi-selection force confirmation (settled subset). */
  const [bulkForceModal, setBulkForceModal] = useState<{
    orders: MedusaOrder[];
    paidIds: Set<string>;
  } | null>(null);

  const fetchLive = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getOrdersPlaceholder();
      setOrders(result.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت سفارش‌ها');
      console.error('[OrdersPage] fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchDeleted = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getDeletedOrders();
      setOrders(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت سفارش‌های حذف‌شده');
      console.error('[OrdersPage] deleted fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (view === 'live') fetchLive();
    else fetchDeleted();
  }, [view, fetchLive, fetchDeleted]);

  useEffect(() => {
    setSelectedIds(new Set());
    setBulkNotice(null);
    setBulkDetails([]);
  }, [view]);

  const refresh = useCallback(() => {
    if (view === 'live') fetchLive();
    else fetchDeleted();
  }, [view, fetchLive, fetchDeleted]);

  const toggleRow = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const togglePage = useCallback((ids: string[], select: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => {
        if (select) next.add(id);
        else next.delete(id);
      });
      return next;
    });
  }, []);

  const selection = {
    selectedIds,
    getRowId: (o: MedusaOrder) => o.id,
    getRowLabel: (o: MedusaOrder) => `انتخاب ${orderLabel(o)}`,
    onToggleRow: toggleRow,
    onTogglePage: togglePage,
  };

  const selectedAsItems = useCallback(
    () =>
      orders
        .filter((o) => selectedIds.has(o.id))
        .map((o) => ({ id: o.id, name: orderLabel(o) })),
    [orders, selectedIds]
  );

  const [selCount, setSelCount] = useState(0);
  useEffect(() => {
    setSelCount(Array.from(selectedIds).filter((id) => orders.some((o) => o.id === id)).length);
  }, [selectedIds, orders]);
  // ─── G32: soft delete (single via typed modal, bulk via typed phrase) ────
  const runSoftDelete = async (items: { id: string; name: string }[]) => {
    setRunning(true);
    setProgress(items.length > 1 ? { done: 0, total: items.length } : null);
    try {
      const outcome = await runBulkWithConcurrency(
        items,
        async (item) => {
          await softDeleteOrderV2(item.id);
        },
        4,
        items.length > 1 ? (done, total) => setProgress({ done, total }) : undefined
      );
      if (outcome.failed.length === 0) {
        pushToast('سفارش‌ها با موفقیت حذف شدند', 'success');
      } else {
        const gone = outcome.failed.filter((f) => isNotFoundError(new Error(f.error)));
        const rest = outcome.failed.filter((f) => !isNotFoundError(new Error(f.error)));
        if (gone.length > 0) pushToast(`${toPersianDigits(gone.length)} سفارش قبلاً حذف شده بود و از لیست برداشته شد`, 'success');
        if (rest.length > 0) {
          pushToast(describeBulkOutcome({ succeeded: outcome.succeeded, failed: rest }), 'error');
          setBulkDetails(rest.map((f) => formatBulkFailure(f)));
        }
      }
      setConfirmModal(null);
      refresh();
      setSelectedIds(new Set());
    } catch (err) {
      if (!isAbortError(err)) {
        if (isNotFoundError(err)) {
          pushToast('این سفارش قبلاً حذف شده بود و از لیست برداشته شد', 'success');
          refresh();
          setSelectedIds(new Set());
        } else {
          pushToast(err instanceof Error ? err.message : 'خطا در حذف سفارش', 'error');
        }
      }
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  // ─── G32: permanent delete (irreversible, payment-safe) ───────────────────
  // force=false first. A settled (paid) order WITHOUT force is refused with
  // 409 → the paid-override modal opens for the explicit second confirmation.
  const runPermanent = async (items: { id: string; name: string }[], force: boolean) => {
    setRunning(true);
    setProgress(items.length > 1 ? { done: 0, total: items.length } : null);
    try {
      const outcome = await runBulkWithConcurrency(
        items,
        async (item) => {
          const res = await permanentDeleteOrder(item.id, force);
          if (res && !res.success) throw new Error(res.message || 'خطا در حذف دائمی سفارش');
        },
        3,
        items.length > 1 ? (done, total) => setProgress({ done, total }) : undefined
      );

      const firstErr = outcome.failed[0]?.error || '';
      if (outcome.failed.length === 0) {
        pushToast(force ? 'حذف دائمی با تأیید دوم انجام شد' : 'سفارش‌ها برای همیشه حذف شدند', 'success');
        setConfirmModal(null);
        setPaidOverride(null);
        refresh();
        setSelectedIds(new Set());
      } else if (items.length === 1 && !force && firstErr.includes('force=true')) {
        // settled order → require the explicit second confirmation
        setConfirmModal(null);
        setPaidOverride(items[0].id ? orders.find((o) => o.id === items[0].id) ?? null : null);
        pushToast('این سفارش تسویه‌شده است — حذف دائمی فقط با تأیید دوم صریح ممکن است', 'error');
      } else {
        const gone = outcome.failed.filter((f) => isNotFoundError(new Error(f.error)));
        const rest = outcome.failed.filter((f) => !isNotFoundError(new Error(f.error)));
        if (gone.length > 0) pushToast(`${toPersianDigits(gone.length)} سفارش قبلاً حذف شده بود و از لیست برداشته شد`, 'success');
        if (rest.length > 0) {
          pushToast(describeBulkOutcome({ succeeded: outcome.succeeded, failed: rest }), 'error');
          setBulkDetails(rest.map((f) => formatBulkFailure(f)));
        }
        refresh();
        setSelectedIds(new Set());
      }
    } catch (err) {
      if (!isAbortError(err)) {
        const message = err instanceof Error ? err.message : 'خطا در حذف دائمی سفارش';
        if (isNotFoundError(err)) {
          pushToast('این سفارش قبلاً حذف شده بود و از لیست برداشته شد', 'success');
          setConfirmModal(null);
          setPaidOverride(null);
          refresh();
          setSelectedIds(new Set());
        } else if (items.length === 1 && !force && message.includes('force=true')) {
          setConfirmModal(null);
          setPaidOverride(orders.find((o) => o.id === items[0].id) ?? null);
        } else {
          pushToast(message, 'error');
        }
      }
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  // ─── G32-Fix2: bulk permanent with per-item force (settled → force:true,
  // unsettled → force:false). One modal gates the whole batch. ─────────────
  const runBulkPermanentSplit = async (items: { id: string; name: string }[], forceIds: Set<string>) => {
    setRunning(true);
    setProgress(items.length > 1 ? { done: 0, total: items.length } : null);
    try {
      const outcome = await runBulkWithConcurrency(
        items,
        async (item) => {
          const res = await permanentDeleteOrder(item.id, forceIds.has(item.id));
          if (res && !res.success) throw new Error(res.message || 'خطا در حذف دائمی سفارش');
        },
        3,
        items.length > 1 ? (done, total) => setProgress({ done, total }) : undefined
      );
      const gone = outcome.failed.filter((f) => isNotFoundError(new Error(f.error)));
      const rest = outcome.failed.filter((f) => !isNotFoundError(new Error(f.error)));
      if (gone.length > 0) pushToast(`${toPersianDigits(gone.length)} سفارش قبلاً حذف شده بود و از لیست برداشته شد`, 'success');
      if (rest.length === 0 && gone.length === 0) {
        pushToast('سفارش‌های انتخاب‌شده برای همیشه حذف شدند', 'success');
      }
      if (rest.length > 0) {
        pushToast(describeBulkOutcome({ succeeded: outcome.succeeded, failed: rest }), 'error');
        setBulkDetails(rest.map((f) => formatBulkFailure(f)));
      }
      setBulkForceModal(null);
      refresh();
      setSelectedIds(new Set());
    } catch (err) {
      if (!isAbortError(err)) pushToast(err instanceof Error ? err.message : 'خطا در حذف دائمی سفارش', 'error');
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  // ─── G32: status toggle (active/canceled — only existing statuses) ────────
  const runSetStatus = async (items: { id: string; name: string }[], status: 'completed' | 'canceled', verb: string) => {
    if (items.length === 0) return;
    if (!window.confirm(`${verb} برای ${toPersianDigits(items.length)} سفارش انتخاب‌شده؟`)) return;
    setRunning(true);
    try {
      const outcome = await runBulkWithConcurrency(
        items,
        async (item) => {
          await updateOrderStatus(item.id, status);
        },
        4
      );
      if (outcome.failed.length === 0) pushToast(`${verb} با موفقیت انجام شد`, 'success');
      else {
        const gone = outcome.failed.filter((f) => isNotFoundError(new Error(f.error)));
        const rest = outcome.failed.filter((f) => !isNotFoundError(new Error(f.error)));
        if (gone.length > 0) pushToast(`${toPersianDigits(gone.length)} سفارش قبلاً حذف شده بود و از لیست برداشته شد`, 'success');
        if (rest.length > 0) {
          pushToast(describeBulkOutcome({ succeeded: outcome.succeeded, failed: rest }), 'error');
          setBulkDetails(rest.map((f) => formatBulkFailure(f)));
        }
      }
      refresh();
      setSelectedIds(new Set());
    } catch (err) {
      if (!isAbortError(err)) {
        if (isNotFoundError(err)) {
          pushToast('این سفارش قبلاً حذف شده بود و از لیست برداشته شد', 'success');
          refresh();
          setSelectedIds(new Set());
        } else {
          pushToast(err instanceof Error ? err.message : 'خطا', 'error');
        }
      }
    } finally {
      setRunning(false);
    }
  };

  // ─── G32: restore (single row + bulk on the «حذف‌شده‌ها» tab) ─────────────
  const handleRestoreSingle = (o: MedusaOrder) => {
    if (!window.confirm(`سفارش #${o.display_id ?? o.id.slice(0, 8)} به لیست فعال برگردد؟`)) return;
    setRunning(true);
    restoreOrder(o.id)
      .then(() => {
        pushToast('سفارش بازیابی شد', 'success');
        refresh();
        setSelectedIds(new Set());
      })
      .catch((err) => {
        if (!isAbortError(err)) {
          if (isNotFoundError(err)) {
            pushToast('این سفارش قبلاً حذف شده بود و از لیست برداشته شد', 'success');
            refresh();
            setSelectedIds(new Set());
          } else {
            pushToast(err instanceof Error ? err.message : 'خطا در بازیابی سفارش', 'error');
          }
        }
      })
      .finally(() => setRunning(false));
  };

  const handleBulkRestore = () => {
    const items = selectedAsItems();
    if (items.length === 0) return;
    if (!window.confirm(`بازیابی ${toPersianDigits(items.length)} سفارش انتخاب‌شده؟`)) return;
    setRunning(true);
    runBulkWithConcurrency(
      items,
      async (item) => {
        await restoreOrder(item.id);
      },
      4
    )
      .then((outcome) => {
        if (outcome.failed.length === 0) pushToast('بازیابی با موفقیت انجام شد', 'success');
        else {
          const gone = outcome.failed.filter((f) => isNotFoundError(new Error(f.error)));
          const rest = outcome.failed.filter((f) => !isNotFoundError(new Error(f.error)));
          if (gone.length > 0) pushToast(`${toPersianDigits(gone.length)} سفارش قبلاً حذف شده بود و از لیست برداشته شد`, 'success');
          if (rest.length > 0) {
            pushToast(describeBulkOutcome({ succeeded: outcome.succeeded, failed: rest }), 'error');
            setBulkDetails(rest.map((f) => formatBulkFailure(f)));
          }
        }
        refresh();
        setSelectedIds(new Set());
      })
      .catch((err) => {
        if (!isAbortError(err)) pushToast(err instanceof Error ? err.message : 'خطا در بازیابی سفارش', 'error');
      })
      .finally(() => setRunning(false));
  };

  // Row-level / toolbar entry points → open the typed confirmation modal.
  const openSoftDelete = (o: MedusaOrder) =>
    setConfirmModal({ mode: 'soft', orders: [o], phrase: orderPhrase(o) });

  const openPermanent = (o: MedusaOrder) =>
    setConfirmModal({ mode: 'permanent', orders: [o], phrase: orderPhrase(o) });

  const openBulkSoftDelete = () => {
    const items = selectedAsItems();
    if (items.length === 0) return;
    const ordersSel = orders.filter((o) => selectedIds.has(o.id));
    const phrase = items.length === 1 ? orderPhrase(ordersSel[0]) : 'حذف نرم';
    setConfirmModal({ mode: 'soft', orders: ordersSel, phrase });
  };

  const openBulkPermanent = () => {
    const items = selectedAsItems();
    if (items.length === 0) return;
    const ordersSel = orders.filter((o) => selectedIds.has(o.id));
    if (items.length === 1) {
      setConfirmModal({ mode: 'permanent', orders: ordersSel, phrase: orderPhrase(ordersSel[0]) });
      return;
    }
    // G32-Fix2 — for a multi-selection where one or more are settled (paid),
    // show ONE force-confirmation modal for that subset instead of silently
    // failing each of them (the single-order PaidOverrideModal stays intact).
    const paidIds = new Set<string>(
      ordersSel.filter((o) => o.payment_status === 'captured').map((o) => o.id)
    );
    if (paidIds.size > 0) {
      setBulkForceModal({ orders: ordersSel, paidIds });
      return;
    }
    setConfirmModal({ mode: 'permanent', orders: ordersSel, phrase: 'حذف دائمی' });
  };
  const bulkItems = selectedAsItems();
  const sel = selCount;

  return (
    <div className="space-y-6">
      <PageHeader title="سفارش‌ها" subtitle="مدیریت و پیگیری سفارش‌های فروشگاه">
        <div className="flex items-center gap-2">
          {/* G32 — tab: فعال / حذف‌شده‌ها */}
          <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1">
            <button
              onClick={() => setView('live')}
              className={cn(
                'px-3 py-1.5 text-sm font-medium rounded-lg transition-colors',
                view === 'live'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              )}
            >
              فعال
            </button>
            <button
              onClick={() => setView('deleted')}
              className={cn(
                'px-3 py-1.5 text-sm font-medium rounded-lg transition-colors',
                view === 'deleted'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              )}
            >
              حذف‌شده‌ها
            </button>
          </div>
          <button
            onClick={refresh}
            disabled={loading || running}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={cn('w-4 h-4', (loading || running) && 'animate-spin')} />
            بروزرسانی
          </button>
        </div>
      </PageHeader>

      {/* Stats only reflect the live (active) list. */}
      {view === 'live' && orders.length > 0 && (
        <OrderStatsCards stats={computeOrderStats(orders)} />
      )}

      {/* G32 — bulk toolbar (selection + bulk actions) */}
      {(sel > 0 || bulkDetails.length > 0 || bulkNotice) && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 px-1">
            {toPersianDigits(sel)} سفارش انتخاب شد
          </span>

          {view === 'live' && (
            <>
              <button
                onClick={() =>
                  runSetStatus(bulkItems, 'completed', 'فعال‌سازی')
                }
                disabled={sel === 0 || running}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                فعال‌سازی
              </button>
              <button
                onClick={() => runSetStatus(bulkItems, 'canceled', 'لغو')}
                disabled={sel === 0 || running}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <XCircle className="w-3.5 h-3.5" />
                لغو
              </button>
              <button
                onClick={openBulkSoftDelete}
                disabled={sel === 0 || running}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف نرم
              </button>
            </>
          )}

          {view === 'deleted' && (
            <>
              <button
                onClick={handleBulkRestore}
                disabled={sel === 0 || running}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                بازیابی
              </button>
              <button
                onClick={openBulkPermanent}
                disabled={sel === 0 || running}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                حذف دائمی
              </button>
            </>
          )}

          <button
            onClick={() => setSelectedIds(new Set())}
            disabled={running}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-500 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <X className="w-3.5 h-3.5" />
            پاک کردن انتخاب
          </button>

          {running && progress && (
            <span className="text-xs text-slate-500 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {toPersianDigits(progress.done)} / {toPersianDigits(progress.total)}
            </span>
          )}
        </div>
      )}

      {/* Partial-failure report (G29/G30 pattern: id + reason, never a dead end) */}
      {bulkDetails.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-sm">
          <p className="font-semibold text-rose-700 mb-2">
            برخی عملیات ناموفق بود:
          </p>
          <ul className="space-y-1 max-h-40 overflow-y-auto">
            {bulkDetails.map((d, i) => (
              <li key={i} className="text-rose-700/80 text-xs leading-5">{d}</li>
            ))}
          </ul>
        </div>
      )}

      <OrdersTable
        key={pageSize}
        data={orders}
        isLoading={loading}
        error={error}
        onRetry={refresh}
        pageSize={pageSize}
        onPageSizeChange={setPageSize}
        selection={selection}
        deleted={view === 'deleted'}
        onSoftDelete={view === 'live' ? openSoftDelete : undefined}
        onRestore={handleRestoreSingle}
        onPermanentDelete={view === 'deleted' ? openPermanent : undefined}
      />

      {/* G32 — typed-name confirmation (soft + permanent), like G29/G31 */}
      {confirmModal && (
        <TypedConfirmModal
          mode={confirmModal.mode}
          orders={confirmModal.orders}
          phrase={confirmModal.phrase}
          running={running}
          progress={progress}
          onConfirm={() => {
            if (confirmModal.mode === 'soft') {
              runSoftDelete(confirmModal.orders.map((o) => ({ id: o.id, name: orderLabel(o) })));
            } else {
              runPermanent(confirmModal.orders.map((o) => ({ id: o.id, name: orderLabel(o) })), false);
            }
          }}
          onClose={() => {
            if (!running) setConfirmModal(null);
          }}
        />
      )}

      {/* G32-Fix2 — multi-selection force confirmation (settled subset) */}
      {bulkForceModal && (
        <BulkForceModal
          orders={bulkForceModal.orders}
          paidIds={bulkForceModal.paidIds}
          running={running}
          progress={progress}
          onConfirm={() => {
            const items = bulkForceModal.orders.map((o) => ({ id: o.id, name: orderLabel(o) }));
            runBulkPermanentSplit(items, bulkForceModal.paidIds);
          }}
          onClose={() => {
            if (!running) setBulkForceModal(null);
          }}
        />
      )}

      {/* G32 — explicit second confirmation for a SETTLED (paid) order */}
      {paidOverride && (
        <PaidOverrideModal
          order={paidOverride}
          running={running}
          onConfirm={() =>
            runPermanent([{ id: paidOverride.id, name: orderLabel(paidOverride) }], true)
          }
          onClose={() => {
            if (!running) setPaidOverride(null);
          }}
        />
      )}

      <ToastViewport toasts={toasts} />
    </div>
  );
}
// ─── G32: typed confirmation modal (soft delete / permanent delete) ─────────
// Mirrors the G29/G31 product modals: type the exact order number for a single
// order, or the phrase «حذف نرم»/«حذف دائمی» for a batch. Default focus on
// «انصراف». Backdrop-click + Escape are ignored while `running`.
function TypedConfirmModal({
  mode,
  orders,
  phrase,
  running,
  progress,
  onConfirm,
  onClose,
}: {
  mode: 'soft' | 'permanent';
  orders: MedusaOrder[];
  phrase: string;
  running: boolean;
  progress: { done: number; total: number } | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [confirmText, setConfirmText] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);
  const single = orders.length === 1;
  const permanent = mode === 'permanent';
  const confirmReady = confirmText.trim() === phrase;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!running) onClose(); }} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6" data-testid="order-confirm-modal">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0',
                permanent ? 'bg-rose-100' : 'bg-amber-100'
              )}
            >
              {permanent ? (
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              ) : (
                <Trash2 className="w-5 h-5 text-amber-600" />
              )}
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">
                {permanent ? 'حذف دائمی سفارش' : 'حذف سفارش'}
                {single ? '' : '‌ها'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {single ? phrase : `${toPersianDigits(orders.length)} سفارش`}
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

        {permanent ? (
          <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5 mt-4 leading-6">
            این عملیات <span className="font-bold">غیرقابل بازگشت</span> است: سفارش و ردیف‌های مرتبط
            (آیتم‌ها، پرداخت و ارسال) برای همیشه از پایگاه داده پاک می‌شوند.
          </p>
        ) : (
          <p className="text-xs text-slate-500 mt-3 leading-6">
            سفارش با حذف نرم حذف می‌شود: از لیست فعال ناپدید می‌شود اما در تب «حذف‌شده‌ها» باقی می‌ماند و
            قابل بازیابی است.
          </p>
        )}

        <p className="text-sm text-slate-600 mt-3">
          برای تأیید، {single ? 'شمارهٔ سفارش' : 'عبارت'}{' '}
          <span className="font-mono font-bold text-slate-800">{phrase}</span> را تایپ کنید:
        </p>
        <input
          dir="rtl"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          disabled={running}
          data-testid="order-confirm-input"
          placeholder={phrase}
          className="mt-3 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20 disabled:opacity-60"
        />

        {progress && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                در حال انجام...
              </span>
              <span>{toPersianDigits(progress.done)} / {toPersianDigits(progress.total)}</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-200"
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
            data-testid="order-confirm-button"
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
              permanent ? 'bg-rose-700 hover:bg-rose-800' : 'bg-amber-600 hover:bg-amber-700'
            )}
          >
            {running ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            {permanent ? 'حذف دائمی' : 'حذف نرم'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── G32: explicit second confirmation for a SETTLED (paid) order ──────────
// The permanent endpoint refuses paid orders with 409 unless force=true.
// This modal is the operator's explicit second confirmation; the system never
// deletes a paid order on its own.
function PaidOverrideModal({
  order,
  running,
  onConfirm,
  onClose,
}: {
  order: MedusaOrder;
  running: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [confirmText, setConfirmText] = useState('');
  const cancelRef = useRef<HTMLButtonElement>(null);
  const phrase = 'حذف دائمی';
  const confirmReady = confirmText.trim() === phrase;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => { if (!running) onClose(); }} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6" data-testid="paid-override-modal">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">تأیید دوم — سفارش تسویه‌شده</h3>
              <p className="text-xs text-slate-500 mt-0.5">{orderLabel(order)}</p>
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
          این سفارش <span className="font-bold">تسویه‌شده</span> است (پرداخت آن ثبت/مقبوض شده). حذف دائمی آن
          فقط با تایپ عبارت زیر ممکن است و <span className="font-bold">غیرقابل بازگشت</span> خواهد بود.
        </p>
        <p className="text-xs text-slate-500 mt-3 leading-6">
          اگر به هر دلیلی شک دارید، «انصراف» را بزنید — امکان حذف نرم یا بازیابی همچنان باقی است.
        </p>

        <p className="text-sm text-slate-600 mt-3">
          برای تأیید، عبارت{' '}
          <span className="font-mono font-bold text-rose-600">{phrase}</span> را تایپ کنید:
        </p>
        <input
          dir="rtl"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          disabled={running}
          data-testid="paid-override-input"
          placeholder={phrase}
          className="mt-3 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-rose-200 focus:border-rose-400 focus:ring-rose-500/20 disabled:opacity-60"
        />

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
            data-testid="paid-override-confirm-button"
            className="inline-flex items-center gap-2 px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {running ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            حذف دائمی با تأیید دوم
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── G32-Fix2: Bulk Force Delete — one modal for a multi-selection where one
// or more orders are SETTLED (paid). Mirrors PaidOverrideModal's gate but for
// a batch: a responsibility checkbox must be checked before the second
// confirmation activates. On confirm, settled items pass force:true and the
// rest force:false (partial-failure report follows the existing pattern).
function BulkForceModal({
  orders,
  paidIds,
  running,
  progress,
  onConfirm,
  onClose,
}: {
  orders: MedusaOrder[];
  paidIds: Set<string>;
  running: boolean;
  progress: { done: number; total: number } | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [checked, setChecked] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const paidCount = paidIds.size;
  const unpaidCount = orders.length - paidCount;

  return createPortal(
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => { if (!running) onClose(); }} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6" data-testid="bulk-force-modal">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">حذف دائمی گروهی — تأیید دوم</h3>
              <p className="text-xs text-slate-500 mt-0.5">{toPersianDigits(orders.length)} سفارش انتخاب‌شده</p>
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
          <span className="font-bold">{toPersianDigits(paidCount)} مورد</span> از انتخاب‌شده‌ها{' '}
          <span className="font-bold">تسویه‌شده</span>
          {unpaidCount > 0 ? (
            <>؛ {toPersianDigits(unpaidCount)} مورد بقیه طبق روال عادی حذف می‌شوند.</>
          ) : (
            <> هستند.</>
          )}
        </p>
        <p className="text-xs text-slate-500 mt-3 leading-6">
          حذف دائمی <span className="font-bold">غیرقابل بازگشت</span> است و برای سفارش‌های تسویه‌شده فقط با تأیید دوم
          صریح (force) ممکن است. اگر شک دارید «انصراف» را بزنید — حذف نرم/بازیابی همچنان در دسترس است.
        </p>

        <label className="flex items-start gap-2.5 mt-4 cursor-pointer">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            disabled={running}
            data-testid="bulk-force-responsibility"
            className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 mt-0.5"
            aria-label="تأیید مسئولیت"
          />
          <span className="text-sm text-slate-700 leading-6">
            تأیید مسئولیت: می‌دانم این عملیات غیرقابل بازگشت است و {toPersianDigits(paidCount)} سفارش تسویه‌شده
            برای همیشه از پایگاه داده پاک می‌شود.
          </span>
        </label>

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
            disabled={running || !checked}
            data-testid="bulk-force-confirm-button"
            className="inline-flex items-center gap-2 px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {running ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            حذف دائمی با تأیید دوم
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
