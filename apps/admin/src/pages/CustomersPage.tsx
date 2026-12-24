import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ColumnDef, createColumnHelper } from '@tanstack/react-table';
import {
  Users,
  RefreshCw,
  Search,
  Phone,
  ShoppingBag,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Edit,
  X,
  Save,
  UserPlus,
  Calendar,
  ChevronLeft,
  AlertTriangle,
} from 'lucide-react';
import { DataTable } from '@/components/shared/DataTable';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { formatDate, formatRelativeTime, toPersianDigits } from '@/lib/format';
import { cn, getInitials, getColorFromId } from '@/lib/utils';
import type { MedusaCustomer } from '@/types/medusa';
import { useToast, ToastViewport } from '@/components/ui/Toast';
import {
  describeBulkOutcome,
  isAbortError,
  type BulkFailure,
  type BulkItem,
  type BulkOutcome,
} from '@/lib/bulk-ops';
import {
  adminApiFetch,
  getCustomers,
  getCustomerOrderCounts,
  softDeleteCustomers,
  restoreCustomers,
  hardDeleteCustomers,
  type HardDeleteFailure,
} from '@/lib/medusa-client';
import { getAdminBackendUrl } from '@/lib/public-urls';

const MEDUSA_BACKEND = getAdminBackendUrl();

/**
 * G49 — «مدیریت مشتریان» is aligned with the products/orders list pattern:
 *  §1  rows-per-page select (10/20/50/100/1000) in the DataTable footer, the
 *      exact G33 control the products table uses — the page loads up to
 *      LOAD_LIMIT rows (products' convention) and pages client-side;
 *  §2  row checkbox + header select-all (DataTable's G29 selection API — the
 *      same one ProductsTable/OrdersTable already use);
 *  §3  bulk SOFT delete («حذف موقت») + «بازیابی» and a «حذف‌شده‌ها» tab.
 *      ⛔ No hard delete for a customer in this ticket: only `deleted_at` is
 *      flagged, orders and every relation stay untouched.
 */
type CustomersTab = 'active' | 'deleted';

/** G33/G49 — same default rows-per-page the products list uses. */
const PAGE_SIZE = 10;
/** G49 §1 — lifts the previous 100-row cap (client paging, like products). */
const LOAD_LIMIT = 1000;


function formatPhone(phone: string | null | undefined): string {
  if (!phone) return '—';
  const clean = phone.replace(/[^0-9]/g, '');
  if (clean.startsWith('9898')) return formatPhone(clean.slice(2));
  if (clean.length === 12 && clean.startsWith('98')) {
    return '0' + clean.slice(2).replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3');
  }
  if (clean.length === 11) {
    return clean.replace(/(\d{4})(\d{3})(\d{4})/, '$1 $2 $3');
  }
  return phone;
}

function formatPrice(amount: number, currency: string = 'irr'): string {
  if (!amount) return '—';
  // Convert rial to toman and format
  const toman = amount / 10;
  return toman.toLocaleString('fa-IR') + ' تومان';
}

function OrderStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    fulfilled: 'bg-blue-50 text-blue-700 border-blue-200',
    shipped: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    canceled: 'bg-rose-50 text-rose-700 border-rose-200',
    requires_action: 'bg-purple-50 text-purple-700 border-purple-200',
  };
  const labels: Record<string, string> = {
    pending: 'در انتظار',
    completed: 'تکمیل شده',
    fulfilled: 'تحویل شده',
    shipped: 'ارسال شده',
    canceled: 'لغو شده',
    requires_action: 'نیاز به بررسی',
  };
  return (
    <span className={cn(
      'inline-flex text-xs px-2 py-0.5 rounded-full border font-medium',
      styles[status] || 'bg-slate-50 text-slate-600 border-slate-200'
    )}>
      {labels[status] || status}
    </span>
  );
}

// ─── Customer Drawer ────────────────────────────────────────────────────
function CustomerDrawer({
  customer,
  onClose,
  onRefresh,
}: {
  customer: MedusaCustomer | null;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [editMode, setEditMode] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  useEffect(() => {
    if (customer) {
      setFirstName(customer.first_name || '');
      setLastName(customer.last_name || '');
      setPhone(customer.phone || '');
      setEditMode(false);
      // Fetch last 5 orders for this customer
      if (customer.id) {
        setLoadingOrders(true);
        adminApiFetch<{ orders: any[] }>(`/admin/orders?customer_id=${customer.id}&limit=5&fields=id,display_id,total,currency_code,status,created_at`)
          .then((data) => setOrders(data.orders || []))
          .catch(() => setOrders([]))
          .finally(() => setLoadingOrders(false));
      }
    }
  }, [customer]);

  const handleSave = async () => {
    if (!customer) return;
    setSaving(true);
    try {
      await adminApiFetch(`/admin/customers/${customer.id}`, {
        method: 'POST',
        body: JSON.stringify({ first_name: firstName, last_name: lastName, phone }),
      });
      setEditMode(false);
      onRefresh();
    } catch (e: any) {
      console.error('Failed to update customer:', e);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!customer) return;
    if (!window.confirm(`آیا از حذف ${customer.first_name || 'این مشتری'} مطمئن هستید؟`)) return;
    try {
      await adminApiFetch(`/admin/customers/${customer.id}`, { method: 'DELETE' });
      onClose();
      onRefresh();
    } catch (e: any) {
      console.error('Failed to delete customer:', e);
    }
  };

  if (!customer) return null;

  const displayName = customer.first_name
    ? `${customer.first_name} ${customer.last_name || ''}`.trim()
    : formatPhone(customer.phone);
  const initial = (customer.first_name?.[0] || customer.phone?.[0] || '?').toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white shadow-2xl animate-slide-in-right overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-100 px-6 py-4 flex items-center justify-between z-10">
          <h2 className="text-lg font-bold text-slate-800">پروفایل مشتری</h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100 transition-colors">
            <ChevronLeft className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Avatar + Name + Phone */}
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-indigo-100 flex items-center justify-center text-xl font-bold text-indigo-600">
              {initial}
            </div>
            <div>
              <p className="text-lg font-bold text-slate-800">{displayName}</p>
              <p className="text-sm text-slate-500" dir="ltr">{formatPhone(customer.phone)}</p>
            </div>
          </div>

          {editMode ? (
            /* ── Edit Form ── */
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">نام</label>
                <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">نام خانوادگی</label>
                <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">شماره موبایل</label>
                <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20" dir="ltr" />
              </div>
              <div className="flex gap-3">
                <button onClick={handleSave} disabled={saving}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50">
                  <Save className="w-4 h-4" /> {saving ? 'در حال ذخیره...' : 'ذخیره'}
                </button>
                <button onClick={() => setEditMode(false)}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-200 transition-colors">
                  <X className="w-4 h-4" /> انصراف
                </button>
              </div>
            </div>
          ) : (
            /* ── Info Display ── */
            <div className="space-y-3">
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                <Phone className="w-4 h-4 text-slate-400" />
                <div>
                  <p className="text-xs text-slate-400">شماره موبایل</p>
                  <p className="text-sm text-slate-700" dir="ltr">{formatPhone(customer.phone)}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                <ShoppingBag className="w-4 h-4 text-slate-400" />
                <div>
                  <p className="text-xs text-slate-400">تعداد سفارش</p>
                  <p className="text-sm text-slate-700">{toPersianDigits(customer.orders_count || 0)}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                <Calendar className="w-4 h-4 text-slate-400" />
                <div>
                  <p className="text-xs text-slate-400">تاریخ عضویت</p>
                  <p className="text-sm text-slate-700">{formatDate(customer.created_at)}</p>
                </div>
              </div>

              {/* Last 5 Orders */}
              <div className="pt-2">
                <p className="text-xs font-semibold text-slate-500 mb-2">آخرین سفارش‌ها</p>
                {loadingOrders ? (
                  <div className="text-sm text-slate-400 py-2">در حال بارگذاری...</div>
                ) : orders.length === 0 ? (
                  <div className="text-sm text-slate-400 py-2 bg-slate-50 rounded-xl p-3">هیچ سفارشی وجود ندارد</div>
                ) : (
                  <div className="space-y-2">
                    {orders.map((order: any) => (
                      <div key={order.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                        <div>
                          <p className="text-sm font-medium text-slate-700">
                            سفارش #{order.display_id || order.id.slice(0, 8)}
                          </p>
                          <p className="text-xs text-slate-400">{formatDate(order.created_at)}</p>
                        </div>
                        <div className="text-left">
                          <OrderStatusBadge status={order.status} />
                          <p className="text-xs font-semibold text-slate-600 mt-1">
                            {formatPrice(order.total, order.currency_code)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 pt-2">
                <button onClick={() => setEditMode(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-600 text-sm font-medium rounded-xl hover:bg-indigo-100 transition-colors">
                  <Edit className="w-4 h-4" /> ویرایش
                </button>
                <button onClick={handleDelete}
                  className="flex items-center gap-2 px-4 py-2 bg-rose-50 text-rose-600 text-sm font-medium rounded-xl hover:bg-rose-100 transition-colors">
                  <Trash2 className="w-4 h-4" /> حذف
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── API Customer type ──────────────────────────────────────────────────
interface ApiCustomer {
  id: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  has_account?: boolean;
  orders_count?: number;
  created_at: string;
  updated_at?: string;
}

function mapApiCustomer(c: ApiCustomer): MedusaCustomer {
  return {
    id: c.id,
    email: c.email || '',
    first_name: c.first_name || '',
    last_name: c.last_name || '',
    phone: c.phone || '',
    has_account: c.has_account ?? true,
    orders_count: c.orders_count || 0,
    created_at: c.created_at,
    updated_at: c.updated_at || c.created_at,
  };
}

const columnHelper = createColumnHelper<MedusaCustomer>();

export function CustomersPage() {
  const { pushToast, toasts } = useToast();
  const [apiCustomers, setApiCustomers] = useState<ApiCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<MedusaCustomer | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [addingNew, setAddingNew] = useState(false);

  // ── G49 — the three products/orders additions, copied as-is ──
  const [tab, setTab] = useState<CustomersTab>('active');
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<{
    kind: 'delete' | 'restore' | 'hard_delete';
    success: number;
    failed: BulkFailure[];
    /** G49.1 — how many of the failures were refused because of orders. */
    rejectedHasOrders?: number;
  } | null>(null);
  const [showBulkDelete, setShowBulkDelete] = useState(false);
  const [showHardDelete, setShowHardDelete] = useState(false);
  const lastClickedIdRef = useRef<string | null>(null);

  const customers = apiCustomers.map(mapApiCustomer);

  /**
   * G49 §1 — same read the products list uses: `limit = LOAD_LIMIT` (no silent
   * 100-row cap) and, on the «حذف‌شده‌ها» tab, the deleted set from
   * `GET /admin/customers/deleted` (the core list hides soft-deleted rows).
   */
  const fetchCustomers = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getCustomers({
        limit: LOAD_LIMIT,
        onlyDeleted: tab === 'deleted',
        signal,
      });
      const rows = data.data as unknown as ApiCustomer[];
      /**
       * G49.1 — the core `GET /admin/customers` response carries NO order
       * count, which is exactly why the «تعداد سفارش» column always showed ۰.
       * The count comes from the new grouped endpoint for the rows actually
       * loaded (one COUNT per customer, no order scans per render). A failure
       * here must never break the list itself.
       */
      let counts: Record<string, number> = {};
      try {
        counts = await getCustomerOrderCounts(rows.map((c) => c.id), signal);
      } catch {
        counts = {};
      }
      setApiCustomers(
        rows.map((c) => ({ ...c, orders_count: counts[c.id] ?? c.orders_count ?? 0 }))
      );
    } catch (err) {
      if (isAbortError(err)) return;
      console.error('[CustomersPage] Failed to fetch:', err);
      setError(err instanceof Error ? err.message : 'خطا در دریافت مشتریان');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => { fetchCustomers(); }, [fetchCustomers]);

  const filtered = customers.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    const name = `${c.first_name || ''} ${c.last_name || ''}`.toLowerCase();
    return name.includes(q) || (c.phone || '').includes(q);
  });

  // ── G49 §2 — selection keyed by customer id (never by index), identical to
  //    ProductsPage: row toggle, shift-range, this-page select-all. ──────────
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
      const order = filtered.map((c) => c.id);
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
  }, [filtered]);

  const togglePage = useCallback((ids: string[], select: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (select) ids.forEach((id) => next.add(id));
      else ids.forEach((id) => next.delete(id));
      return next;
    });
  }, []);

  const selectedCustomers = useMemo(
    () => filtered.filter((c) => selectedIds.has(c.id)),
    [filtered, selectedIds]
  );

  const selectAllFiltered = useCallback(() => {
    if (filtered.length === 0) return;
    setSelectedIds(new Set(filtered.map((c) => c.id)));
    pushToast(`${toPersianDigits(filtered.length)} مشتری انتخاب شد`, 'success');
  }, [filtered, pushToast]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    lastClickedIdRef.current = null;
  }, []);

  // A new search / tab makes the previous selection meaningless (products does
  // the same on every q/status/sort/tab change).
  useEffect(() => {
    setSelectedIds(new Set());
    lastClickedIdRef.current = null;
  }, [search, tab]);

  const withAccount = customers.filter((c) => c.has_account).length;
  const totalOrders = customers.reduce((sum, c) => sum + (c.orders_count || 0), 0);
  const thisMonth = new Date().getMonth();
  const newThisMonth = customers.filter((c) => {
    const d = new Date(c.created_at);
    return d.getMonth() === thisMonth && d.getFullYear() === new Date().getFullYear();
  }).length;

  const handleAddCustomer = async () => {
    if (!newPhone) return;
    setAddingNew(true);
    try {
      const cleanPhone = newPhone.replace(/[^0-9]/g, '');
      // Email is auto-generated behind the scenes, NOT shown in UI
      await adminApiFetch('/admin/customers', {
        method: 'POST',
        body: JSON.stringify({
          first_name: newFirstName,
          last_name: newLastName,
          phone: cleanPhone,
          email: `${cleanPhone}@mobile.atico.ir`,
        }),
      });
      setShowAddForm(false);
      setNewFirstName('');
      setNewLastName('');
      setNewPhone('');
      fetchCustomers();
    } catch (e: any) {
      console.error('Failed to create customer:', e);
    } finally {
      setAddingNew(false);
    }
  };

  const nameOf = useCallback(
    (id: string) => {
      const c = customers.find((x) => x.id === id);
      if (!c) return id;
      const full = `${c.first_name || ''} ${c.last_name || ''}`.trim();
      return full || c.phone || c.email || id;
    },
    [customers]
  );

  /** Server `failed[]` → the shared bulk-ops outcome (toast + failure list). */
  const buildOutcome = useCallback(
    (requested: BulkItem[], failed: Array<{ id: string; error: string }>): BulkOutcome => {
      const failedIds = new Set(failed.map((f) => f.id));
      return {
        succeeded: requested.filter((i) => !failedIds.has(i.id)).map((i) => i.id),
        failed: failed.map((f) => ({
          id: f.id,
          name: requested.find((i) => i.id === f.id)?.name || f.id,
          error: f.error,
        })),
      };
    },
    []
  );

  // ── G49 §3 — bulk soft delete / restore: one POST /admin/customers/bulk for
  //    the whole batch; partial failures are reported item by item and stay
  //    selected so «تلاش مجدد» has its targets (products' G29 §5 behaviour).
  //    The number is the ONLY thing that changes: no row is ever erased. ─────
  const runBulkCustomerAction = useCallback(
    async (action: 'delete' | 'restore') => {
      if (bulkRunning) return;
      const items = selectedCustomers.map((c) => ({ id: c.id, name: nameOf(c.id) }));
      if (items.length === 0) return;

      setBulkRunning(true);
      setBulkNotice(null);
      try {
        const res =
          action === 'delete'
            ? await softDeleteCustomers(items.map((i) => i.id))
            : await restoreCustomers(items.map((i) => i.id));

        const outcome = buildOutcome(items, res.failed || []);
        if (outcome.failed.length > 0) {
          pushToast(describeBulkOutcome(outcome), 'error');
          setBulkNotice({ kind: action, success: outcome.succeeded.length, failed: outcome.failed });
          setSelectedIds(new Set(outcome.failed.map((f) => f.id)));
        } else {
          pushToast(
            action === 'delete'
              ? `${toPersianDigits(outcome.succeeded.length)} مشتری حذف موقت شد`
              : `${toPersianDigits(outcome.succeeded.length)} مشتری بازیابی شد`,
            'success'
          );
          clearSelection();
        }
        await fetchCustomers();
      } catch (err) {
        if (!isAbortError(err)) {
          pushToast(err instanceof Error ? err.message : 'خطا در انجام عملیات گروهی', 'error');
        }
      } finally {
        setBulkRunning(false);
        setShowBulkDelete(false);
      }
    },
    [bulkRunning, selectedCustomers, nameOf, buildOutcome, pushToast, clearSelection, fetchCustomers]
  );

  // ── G49.1 — «حذف دائم» (hard delete). The server re-checks `deleted_at` AND
  //    the live order count in the database before removing a row, so a
  //    customer with orders can never be purged — not even by calling the
  //    endpoint directly. The UI only mirrors that verdict. ──────────────────
  const runHardDelete = useCallback(
    async () => {
      if (bulkRunning) return;
      const items = selectedCustomers.map((c) => ({ id: c.id, name: nameOf(c.id) }));
      if (items.length === 0) return;

      setBulkRunning(true);
      setBulkNotice(null);
      try {
        const res = await hardDeleteCustomers(items.map((i) => i.id));
        const failures: BulkFailure[] = (res.failed || []).map((f: HardDeleteFailure) => ({
          id: f.id,
          name: nameOf(f.id),
          error: hardDeleteFailureMessage(f),
        }));
        const rejectedHasOrders = (res.failed || []).filter(
          (f) => f.reason === 'has_orders'
        ).length;

        if (failures.length > 0) {
          pushToast(
            `${toPersianDigits(res.success)} مورد حذف شد، ${toPersianDigits(rejectedHasOrders)} مورد به دلیل داشتن سفارش رد شد`,
            'error'
          );
          setBulkNotice({
            kind: 'hard_delete',
            success: res.success,
            failed: failures,
            rejectedHasOrders,
          });
          // the refused rows stay selected so the operator sees exactly which
          setSelectedIds(new Set(failures.map((f) => f.id)));
        } else {
          pushToast(`${toPersianDigits(res.success)} مشتری برای همیشه حذف شد`, 'success');
          clearSelection();
        }
        await fetchCustomers();
      } catch (err) {
        if (!isAbortError(err)) {
          pushToast(err instanceof Error ? err.message : 'خطا در حذف دائم مشتریان', 'error');
        }
      } finally {
        setBulkRunning(false);
        setShowHardDelete(false);
      }
    },
    [bulkRunning, selectedCustomers, nameOf, pushToast, clearSelection, fetchCustomers]
  );

  const columns = React.useMemo<ColumnDef<MedusaCustomer>[]>(() => [
    columnHelper.display({
      id: 'customer',
      header: 'نام',
      cell: (info) => {
        const c = info.row.original;
        const name = c.first_name
          ? `${c.first_name} ${c.last_name || ''}`.trim()
          : 'بدون نام';
        const initials = getInitials(c.first_name, c.last_name, c.email);
        const colorClass = getColorFromId(c.id);
        return (
          <div className="flex items-center gap-3">
            <div className={cn('w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0', colorClass)}>
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800 truncate">{name}</p>
              <p className="text-xs text-slate-400 truncate" dir="ltr">{formatPhone(c.phone)}</p>
            </div>
          </div>
        );
      },
    }) as ColumnDef<MedusaCustomer>,

    columnHelper.accessor('phone', {
      header: 'شماره موبایل',
      cell: (info) => (
        <span className="text-sm text-slate-600 tabular-nums font-medium" dir="ltr">
          {formatPhone(info.getValue())}
        </span>
      ),
    }) as ColumnDef<MedusaCustomer>,

    columnHelper.accessor('orders_count', {
      header: 'تعداد سفارش',
      enableSorting: true,
      cell: (info) => (
        <span className="text-sm font-bold text-slate-700 tabular-nums">
          {toPersianDigits(info.getValue() || 0)}
        </span>
      ),
    }) as ColumnDef<MedusaCustomer>,

    columnHelper.accessor('created_at', {
      header: 'تاریخ عضویت',
      enableSorting: true,
      cell: (info) => (
        <div>
          <p className="text-xs text-slate-600">{formatDate(info.getValue())}</p>
          <p className="text-xs text-slate-400 mt-0.5">{formatRelativeTime(info.getValue())}</p>
        </div>
      ),
    }) as ColumnDef<MedusaCustomer>,

    columnHelper.accessor('has_account', {
      header: 'حساب',
      cell: (info) => (
        <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium',
          info.getValue() ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
        )}>
          {info.getValue() ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
          {info.getValue() ? 'دارد' : 'ندارد'}
        </span>
      ),
    }) as ColumnDef<MedusaCustomer>,

    columnHelper.display({
      id: 'actions',
      header: 'عملیات',
      cell: (info) => {
        const c = info.row.original;
        return (
          <div className="flex items-center gap-1">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setSelectedCustomer(c);
              }}
              className="p-1.5 rounded-lg hover:bg-indigo-50 text-indigo-500 transition-colors"
              title="ویرایش"
            >
              <Edit className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      },
    }) as ColumnDef<MedusaCustomer>,
  ], []);

  return (
    <div className="space-y-6">
      <style>{`@keyframes slideInRight { from { transform: translateX(100%); } to { transform: translateX(0); }} .animate-slide-in-right { animation: slideInRight 0.3s ease-out; }`}</style>

      <PageHeader title="مشتریان" subtitle="مدیریت و مشاهده اطلاعات مشتریان">
        <div className="flex items-center gap-2">
          <button onClick={() => setShowAddForm(!showAddForm)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors">
            <Plus className="w-4 h-4" /> افزودن مشتری
          </button>
          <button onClick={() => fetchCustomers()} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors">
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
        </div>
      </PageHeader>

      {/* Add Customer Modal */}
      {showAddForm && (
        <div className="bg-white rounded-2xl card-shadow p-5 border border-slate-200">
          <h3 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-indigo-500" /> افزودن مشتری جدید
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
            <input type="text" value={newFirstName} onChange={(e) => setNewFirstName(e.target.value)}
              placeholder="نام" className="px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
            <input type="text" value={newLastName} onChange={(e) => setNewLastName(e.target.value)}
              placeholder="نام خانوادگی" className="px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
            <input type="text" value={newPhone} onChange={(e) => setNewPhone(e.target.value)}
              placeholder="شماره موبایل (اجباری)" className="px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20" dir="ltr" required />
          </div>
          <div className="flex gap-2">
            <button onClick={handleAddCustomer} disabled={!newPhone || addingNew}
              className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50">
              {addingNew ? 'در حال ایجاد...' : 'ثبت مشتری'}
            </button>
            <button onClick={() => setShowAddForm(false)}
              className="px-4 py-2 bg-slate-100 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-200 transition-colors">
              انصراف
            </button>
          </div>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: 'کل مشتریان', value: toPersianDigits(customers.length), color: 'text-slate-800' },
          { label: 'جدید این ماه', value: toPersianDigits(newThisMonth), color: 'text-emerald-700' },
          { label: 'دارای سفارش', value: toPersianDigits(customers.filter(c => (c.orders_count || 0) > 0).length), color: 'text-indigo-700' },
        ].map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl p-4 card-shadow text-center">
            <p className={cn('text-2xl font-bold', stat.color)}>{stat.value}</p>
            <p className="text-xs text-slate-500 mt-0.5">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* G49 — «فعال» / «حذف‌شده‌ها» tab switch (same control products has);
          the «فعال» tab keeps its exact previous behaviour. */}
      <div className="flex items-center gap-2" role="tablist" aria-label="نمایش مشتریان">
        {(['active', 'deleted'] as CustomersTab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => { if (t !== tab) setTab(t); }}
            data-testid={t === 'deleted' ? 'customers-tab-deleted' : 'customers-tab-active'}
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

      {/* Table */}
      <div className="bg-white rounded-2xl card-shadow overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو بر اساس نام یا شماره موبایل..."
              className="w-full pr-10 pl-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-slate-50"
            />
          </div>
        </div>

        {error ? (
          <ErrorState message={error} onRetry={fetchCustomers} />
        ) : filtered.length === 0 && !loading ? (
          <EmptyState
            title={tab === 'deleted' ? 'مشتری حذف‌شده‌ای یافت نشد' : 'مشتری‌ای یافت نشد'}
            description={
              tab === 'deleted'
                ? 'هیچ مشتری‌ای به‌صورت موقت حذف نشده است.'
                : 'هنوز هیچ مشتری‌ای ثبت نشده است.'
            }
            icon={<Users className="w-8 h-8 text-slate-400" />}
          />
        ) : (
          <div className="cursor-pointer">
            <DataTable
              key={pageSize}
              data={filtered}
              columns={columns}
              isLoading={loading}
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              pageSizeSelectId="customers-page-size"
              onRowClick={(row) => setSelectedCustomer(row)}
              selection={{
                selectedIds,
                getRowId: (c) => c.id,
                getRowLabel: (c) =>
                  `انتخاب ${`${c.first_name || ''} ${c.last_name || ''}`.trim() || c.phone || c.email}`,
                onToggleRow: toggleRow,
                onTogglePage: togglePage,
                onShiftToggleRow: shiftSelectRow,
              }}
            />
          </div>
        )}
      </div>

      {/* G49 — partial-failure notice with a precise retry path (products' G29 §5-2) */}
      {bulkNotice && bulkNotice.failed.length > 0 && (
        <div
          role="alert"
          data-testid="bulk-notice"
          className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-sm"
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="font-medium text-rose-700">
              {bulkNotice.kind === 'hard_delete' ? (
                <>
                  {toPersianDigits(bulkNotice.success)} مورد حذف شد،{' '}
                  {toPersianDigits(bulkNotice.rejectedHasOrders || 0)} مورد به دلیل داشتن سفارش رد شد
                </>
              ) : (
                <>
                  {toPersianDigits(bulkNotice.success)} مورد انجام شد،{' '}
                  {toPersianDigits(bulkNotice.failed.length)} مورد ناموفق
                </>
              )}
            </p>
            <button
              onClick={() =>
                bulkNotice.kind === 'hard_delete'
                  ? runHardDelete()
                  : runBulkCustomerAction(bulkNotice.kind)
              }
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

      {/* G49 §3 — bulk action bar (fixed bottom, appears only with ≥1 selection) */}
      {selectedIds.size > 0 && (
        <div
          data-testid="customers-bulk-bar"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white rounded-2xl shadow-2xl px-5 py-3 flex flex-wrap items-center justify-center gap-3 max-w-[96vw]"
        >
          <span className="text-sm font-medium" data-testid="bulk-count">
            {toPersianDigits(selectedIds.size)} مشتری انتخاب شده
          </span>

          {selectedIds.size < filtered.length && (
            <button
              onClick={selectAllFiltered}
              disabled={bulkRunning}
              className="text-xs text-indigo-300 hover:text-indigo-200 underline underline-offset-4 disabled:opacity-50 transition-colors"
            >
              انتخاب همهٔ {toPersianDigits(filtered.length)} مشتری فیلترشده
            </button>
          )}

          <div className="flex items-center gap-2">
            {tab === 'deleted' ? (
              <>
                <button
                  onClick={() => runBulkCustomerAction('restore')}
                  disabled={bulkRunning}
                  data-testid="bulk-restore-button"
                  className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  بازیابی
                </button>
                {/* G49.1 — irreversible; the order lock is enforced server-side */}
                <button
                  onClick={() => setShowHardDelete(true)}
                  disabled={bulkRunning}
                  data-testid="bulk-hard-delete-button"
                  className="px-3 py-1.5 text-xs bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors disabled:opacity-50"
                >
                  حذف دائم
                </button>
              </>
            ) : (
              <button
                onClick={() => setShowBulkDelete(true)}
                disabled={bulkRunning}
                data-testid="bulk-soft-delete-button"
                className="px-3 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors disabled:opacity-50"
              >
                حذف موقت
              </button>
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

      {/* G49 §3 — «حذف موقت» confirmation (soft-delete wording + typed confirm >5) */}
      {showBulkDelete && (
        <CustomersBulkDeleteModal
          count={selectedIds.size}
          requireTyped={selectedIds.size > 5}
          running={bulkRunning}
          onConfirm={() => runBulkCustomerAction('delete')}
          onClose={() => { if (!bulkRunning) setShowBulkDelete(false); }}
        />
      )}

      {/* G49.1 — «حذف دائم» confirmation (irreversible; typed phrase «حذف دائم») */}
      {showHardDelete && (
        <CustomersHardDeleteModal
          count={selectedIds.size}
          withOrders={selectedCustomers.filter((c) => (c.orders_count || 0) > 0).length}
          running={bulkRunning}
          onConfirm={runHardDelete}
          onClose={() => { if (!bulkRunning) setShowHardDelete(false); }}
        />
      )}

      <CustomerDrawer
        customer={selectedCustomer}
        onClose={() => setSelectedCustomer(null)}
        onRefresh={fetchCustomers}
      />

      <ToastViewport toasts={toasts} />
    </div>
  );

/**
 * G49 §3 — bulk «حذف موقت» confirmation modal, the customer twin of
 * ProductsBulkDeleteModal: soft-delete wording is explicit, default focus lands
 * on «انصراف», and for more than 5 items the word «حذف» must be typed before
 * the confirm button enables (double guard against accidental deletion).
 */
function CustomersBulkDeleteModal({
  count,
  requireTyped,
  running,
  onConfirm,
  onClose,
}: {
  count: number;
  requireTyped: boolean;
  running: boolean;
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
              <h3 className="text-base font-semibold text-slate-800">حذف موقت مشتریان</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                آیا از حذف موقت {toPersianDigits(count)} مشتری مطمئن هستید؟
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

        <p className="text-sm text-slate-600 mt-4 leading-6">
          حذف قابل بازیابی است (حذف نرم) — مشتریان از لیست پنل پنهان می‌شوند اما در پایگاه داده و
          سفارش‌های قبلی‌شان دست‌نخورده باقی می‌مانند.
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

        {running && (
          <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            در حال حذف موقت...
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
            data-testid="customers-bulk-delete-confirm"
            className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4" />
            حذف موقت
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}


/**
 * G49.1 — the server's verdict, in Persian, for the «حذف دائم» failure list.
 * The `has_orders` wording is the ticket's exact message.
 */
function hardDeleteFailureMessage(failure: HardDeleteFailure): string {
  switch (failure.reason) {
    case 'has_orders':
      return `این مشتری ${toPersianDigits(failure.order_count)} سفارش ثبت‌شده دارد. برای حفظ یکپارچگی اسناد مالی و حسابداری، امکان حذف دائم وجود ندارد. ابتدا سفارش‌های مرتبط را مدیریت/آرشیو کنید.`;
    case 'not_deleted':
      return 'این مشتری در حالت حذف‌شده نیست تا حذف دائم شود.';
    case 'not_found':
      return 'مشتری یافت نشد.';
    default:
      return 'خطا در حذف دائم این مشتری.';
  }
}

/**
 * G49.1 — «حذف دائم» confirmation modal (the heavier twin of the soft-delete
 * one): the phrase «حذف دائم» must be typed, the wording says there is no undo
 * and an amber warning tells the operator up-front how many of the selected
 * customers have orders and will therefore be refused by the backend.
 */
function CustomersHardDeleteModal({
  count,
  withOrders,
  running,
  onConfirm,
  onClose,
}: {
  count: number;
  withOrders: number;
  running: boolean;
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

  const PHRASE = 'حذف دائم';
  const confirmReady = confirmText.trim() === PHRASE;

  return createPortal(
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!running) onClose(); }} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">حذف دائم مشتریان</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {toPersianDigits(count)} مشتری برای همیشه حذف می‌شود.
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

        <p className="text-sm text-slate-600 mt-4 leading-6">
          این عملیات <span className="font-bold text-rose-600">غیرقابل بازگشت</span> است: رکورد مشتری و
          داده‌های وابسته‌اش از پایگاه داده حذف می‌شود. مشتریانی که سفارش ثبت‌شده دارند حذف نمی‌شوند.
        </p>

        {withOrders > 0 && (
          <p className="mt-3 text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3 py-2">
            توجه: {toPersianDigits(withOrders)} مورد از انتخاب‌های شما سفارش ثبت‌شده دارد و حذف دائمشان
            در بک‌اند رد می‌شود.
          </p>
        )}

        <p className="text-sm text-slate-600 mt-3">
          برای تأیید، عبارت <span className="font-mono font-bold text-rose-600">{PHRASE}</span> را تایپ کنید:
        </p>
        <input
          dir="rtl"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          disabled={running}
          placeholder={PHRASE}
          data-testid="hard-delete-confirm-input"
          className="mt-3 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 border-slate-200 focus:border-rose-400 focus:ring-rose-500/20 disabled:opacity-60"
        />

        {running && (
          <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            در حال حذف دائم...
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
            data-testid="customers-hard-delete-confirm"
            className="inline-flex items-center gap-2 px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4" />
            حذف دائم
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

}