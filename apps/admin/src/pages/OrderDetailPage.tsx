import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Package, Truck, CheckCircle, XCircle, Clock,
  Settings, AlertTriangle, Loader2, Trash2, Edit3,
  User, MapPin, ShoppingBag, Receipt, Save, FileText
} from 'lucide-react';
import { adminApiFetch, softDeleteOrderV2 } from '@/lib/medusa-client';
import { formatCurrency, formatDateTime, toPersianDigits } from '@/lib/format';
import type { MedusaOrder } from '@/types/medusa';
import {
  getPaymentStatusFa,
  getOrderPaymentDisplayStatus,
  getDisplayStatus,
  statusBadgeClasses,
  DISPLAY_STATUS_MAP,
} from '@/lib/order-status';
import { ProductLink } from '@/components/ProductLink';

const STATUS_LABEL_MAP: Record<string, string> = {
  pending:    'در انتظار تأیید',
  confirmed:  'تأیید شده',
  processing: 'در حال آماده‌سازی',
  shipped:    'ارسال شده',
  delivered:  'تحویل داده شده',
  cancelled:  'لغو شده',
};

const STATUS_COLORS: Record<string, string> = {
  pending: 'amber', confirmed: 'blue', processing: 'purple',
  shipped: 'cyan', delivered: 'green', cancelled: 'red',
};

// ─── G50 — مپینگ وضعیت → رویداد پیامک (جدول قفل‌شده) ───
const STATUS_SMS_EVENT_MAP: Record<string, string> = {
  confirmed: 'order_confirmed',
  processing: 'order_packing',
  shipped: 'order_shipped',
  delivered: 'order_delivered',
  returned: 'order_returned',
  // G51 — رویداد جدید «لغو سفارش» (تا تأیید پترن در IPPanel خاموش است → skipped)
  cancelled: 'order_cancelled',
};

const STEP_ORDER: Record<string, number> = {
  pending: 0, confirmed: 1, processing: 2, shipped: 3, delivered: 4, cancelled: -1,
};

function StatusStepIcon({ status, className = "w-5 h-5" }: { status: string; className?: string }) {
  switch (status) {
    case 'pending': return <Clock className={className} />;
    case 'confirmed': return <CheckCircle className={className} />;
    case 'processing': return <Settings className={className} />;
    case 'shipped': return <Truck className={className} />;
    case 'delivered': return <Package className={className} />;
    case 'cancelled': return <XCircle className={className} />;
    default: return <AlertTriangle className={className} />;
  }
}

const COLOR_STYLES: Record<string, { active: string; border: string }> = {
  amber:  { active: 'bg-amber-500 text-white', border: 'border-amber-300' },
  blue:   { active: 'bg-blue-500 text-white', border: 'border-blue-300' },
  purple: { active: 'bg-purple-500 text-white', border: 'border-purple-300' },
  cyan:   { active: 'bg-cyan-500 text-white', border: 'border-cyan-300' },
  green:  { active: 'bg-green-500 text-white', border: 'border-green-300' },
  red:    { active: 'bg-red-500 text-white', border: 'border-red-300' },
};

function PaymentBadge({ order }: { order: any }) {
  const { label, color } = getOrderPaymentDisplayStatus(order);
  return <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${statusBadgeClasses(color)}`}>{label}</span>;
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [order, setOrder] = useState<MedusaOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [currentStatus, setCurrentStatus] = useState<string | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [internalNote, setInternalNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [editForm, setEditForm] = useState({
    email: '', first_name: '', last_name: '', phone: '',
    shipping_address_1: '', shipping_city: '', shipping_province: '',
    shipping_postal_code: '', shipping_phone: '',
  });

  const openEditModal = () => {
    if (!order) return;
    const sa = (order as any).shipping_address || {};
    setEditForm({
      email: order.email || '',
      first_name: order.customer?.first_name || '',
      last_name: order.customer?.last_name || '',
      phone: (order.customer as any)?.phone || '',
      shipping_address_1: sa.address_1 || '',
      shipping_city: sa.city || '',
      shipping_province: sa.province || '',
      shipping_postal_code: sa.postal_code || '',
      shipping_phone: sa.phone || '',
    });
    setShowEditModal(true);
  };

  const handleSaveEdit = async () => {
    if (!id) return;
    setSavingEdit(true);
    try {
      await adminApiFetch(`/admin/orders/${id}`, {
        method: 'POST',
        body: JSON.stringify({
          email: editForm.email,
          shipping_address: {
            address_1: editForm.shipping_address_1, city: editForm.shipping_city,
            province: editForm.shipping_province, postal_code: editForm.shipping_postal_code,
            phone: editForm.shipping_phone,
          },
        }),
      });
      showToast('✅ اطلاعات سفارش به‌روزرسانی شد', 'text-base bg-green-600');
      setShowEditModal(false);
      await fetchOrder();
    } catch (err: any) {
      showToast(`❌ ${err?.message || 'خطا در ذخیره'}`, 'text-base bg-red-600');
    } finally { setSavingEdit(false); }
  };

  const handleSaveNote = async () => {
    if (!id || !order) return;
    setSavingNote(true);
    try {
      await adminApiFetch(`/admin/orders/${id}`, {
        method: 'POST',
        body: JSON.stringify({
          metadata: { ...((order as any).metadata || {}), internal_notes: internalNote },
        }),
      });
      showToast('✅ یادداشت ذخیره شد', 'text-base bg-green-600');
    } catch (err: any) {
      showToast(`❌ ${err?.message}`, 'text-base bg-red-600');
    } finally { setSavingNote(false); }
  };

  const fetchOrder = async () => {
    if (!id) return;
    setLoading(true); setError(null);
    try {
      const res = await adminApiFetch<{ order: MedusaOrder }>(`/admin/orders/${id}`, {
        params: {
          fields: 'id,display_id,status,email,total,subtotal,shipping_total,discount_total,tax_total,' +
            'currency_code,payment_status,fulfillment_status,created_at,metadata,' +
            '*customer,*items,*items.variant,*items.variant.product,' +
            '*shipping_address,*shipping_methods,' +
            '*payment_collections,*payment_collections.payments,*payment_collections.payments.captures',
        },
      });
      setOrder(res.order);
      const newStatus = getDisplayStatus(res.order);
      setCurrentStatus(newStatus);
      setInternalNote(((res.order as any)?.metadata?.internal_notes) || '');
      return newStatus;
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت اطلاعات سفارش');
      return null;
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchOrder(); }, [id]);

  const handleStatusChange = async (newStatus: string) => {
    if (!order || !id) return;
    const previousStatus = currentStatus;
    setUpdating(newStatus); setShowConfirm(null);
    const statusLabel = STATUS_LABEL_MAP[newStatus] || newStatus;
    try {
      const metadataPayload = JSON.stringify({
        metadata: { ...((order as any).metadata || {}), display_status: newStatus },
      });
      let workflowError: string | null = null;
      if (newStatus === 'cancelled') {
        try { await adminApiFetch(`/admin/orders/${id}/cancel`, { method: 'POST' }); }
        catch (e: any) { workflowError = e?.message; }
      } else if (newStatus === 'delivered') {
        try { await adminApiFetch(`/admin/orders/${id}/complete`, { method: 'POST' }); }
        catch (e: any) { workflowError = e?.message; }
      }
      await adminApiFetch(`/admin/orders/${id}`, { method: 'POST', body: metadataPayload });

      // ─── G50 — پیامک وضعیت (additive؛ fire-and-forget بعد از موفقیت PATCH) ───
      void fireSmsDispatch(id, newStatus, newStatus === 'shipped' ? trackingCode : undefined).catch(() => {});

      const freshStatus = await fetchOrder();
      if (freshStatus === newStatus || freshStatus === 'delivered' || freshStatus === 'completed') {
        showToast(`✅ وضعیت سفارش به "${statusLabel}" تغییر کرد`, 'text-base bg-green-600');
        if (workflowError) showToast(`⚠️ وضعیت نمایشی تغییر کرد`, 'text-base bg-yellow-600');
      } else {
        if (previousStatus !== null) setCurrentStatus(previousStatus);
        showToast('❌ تغییر وضعیت اعمال نشد', 'text-base bg-red-600');
      }
    } catch (err: any) {
      if (previousStatus !== null) setCurrentStatus(previousStatus);
      let msg = err?.message || 'تغییر وضعیت ناموفق بود';
      if (err?.status === 400) msg = 'این عملیات روی سفارش با وضعیت فعلی امکان‌پذیر نیست';
      showToast(`❌ ${msg}`, 'text-base bg-red-600');
      await fetchOrder();
    } finally { setUpdating(null); }
  };

  const handleDelete = async () => {
    if (!id) return;
    setDeleting(true);
    try {
      // G32-Fix3 — soft-delete (deleted_at) via the SHARED G32 client fn,
      // so the detail page and the orders list stay consistent.
      await softDeleteOrderV2(id);
      showToast('✅ سفارش با موفقیت حذف شد و به تب حذف‌شده‌ها منتقل شد', 'text-base bg-green-600');
      setTimeout(() => navigate('/orders'), 1500);
    } catch (err: any) {
      const status = err?.status;
      const gone = status === 404 || (err?.message || '').includes('یافت نشد');
      if (gone) {
        // already deleted in another session → stale detail page, go back
        showToast('🕓 این سفارش قبلاً حذف شده بود', 'text-base bg-amber-600');
        setTimeout(() => navigate('/orders'), 1200);
      } else {
        showToast(`❌ ${err?.message || 'خطا در حذف سفارش'}`, 'text-base bg-red-600');
      }
    } finally { setDeleting(false); setShowDeleteConfirm(false); }
  };

  const showToast = (message: string, classes: string) => {
    const toast = document.createElement('div');
    toast.className = `fixed bottom-4 right-4 ${classes} text-white px-6 py-3 rounded-xl shadow-lg z-50 font-bold animate-slide-up dir-rtl`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  };

  const [trackingCode, setTrackingCode] = useState('');

  // ─── G50 — dispatch پیامک وضعیت (additive؛ fire-and-forget) ───
  // PATCH موجود را لمس نمی‌کند؛ فقط بعد از موفقیت آن صدا زده می‌شود و
  // شکستش هرگز نباید UI را خطا نشان دهد یا وضعیت را rollback کند.
  const fireSmsDispatch = async (orderId: string, status: string, tracking?: string) => {
    const eventKey = STATUS_SMS_EVENT_MAP[status];
    if (!eventKey) return;
    try {
      const res = await adminApiFetch<any>('/admin/custom/sms/dispatch', {
        method: 'POST',
        body: JSON.stringify({ order_id: orderId, event_key: eventKey, tracking_code: tracking || undefined }),
      });
      const r = (res || {}) as any;
      if (r.status === 'sent') {
        showToast('پیامک ارسال شد', 'text-base bg-green-600');
      } else if (r.status === 'skipped' && r.reason === 'empty_tracking_code') {
        showToast('کد رهگیری خالی است، پیامک ارسال نشد', 'text-base bg-amber-600');
      } else if (r.status === 'skipped' && r.reason === 'duplicate') {
        /* duplicate → بی‌صدا (این وضعیت قبلاً پیامک شده است) */
      } else if (r.status === 'skipped') {
        // G51 — رویداد خاموش / سامانه غیرفعال: بازخورد بده تا در تست گم نشود
        showToast('پیامک ارسال نشد: رویداد خاموش است', 'text-base bg-amber-600');
      } else if (r.status === 'failed') {
        showToast('پیامک ارسال نشد', 'text-base bg-amber-600');
      }
    } catch {
      /* fire-and-forget: شکست هرگز نباید خطا شمرده شود */
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
    </div>
  );

  if (error || !order) return (
    <div className="text-center py-20">
      <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-4" />
      <p className="text-base text-slate-500 mb-4">{error || 'سفارش یافت نشد'}</p>
      <button onClick={() => navigate('/orders')} className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-bold">بازگشت</button>
    </div>
  );

  const items = order.items || [];
  const shippingAddress = order as any;
  const displayStatus = currentStatus || getDisplayStatus(order);
  const currentOrderIdx = STEP_ORDER[displayStatus] ?? -1;
  const customer = order.customer as any;

  return (
    <div className="max-w-6xl mx-auto" dir="rtl">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">

        {/* ===== Main column ===== */}
        <div className="space-y-4">

          {/* Header */}
          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-bold text-slate-900">سفارش #{toPersianDigits(order.display_id)}</h1>
                  <span className="text-sm text-slate-400 bg-slate-100 px-3 py-1 rounded-full">{formatDateTime(order.created_at)}</span>
                </div>
                <p className="text-sm text-slate-500 mt-1">{customer?.first_name} {customer?.last_name} — {order.email}</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${statusBadgeClasses(DISPLAY_STATUS_MAP[displayStatus]?.color || 'gray')}`}>
                  {DISPLAY_STATUS_MAP[displayStatus]?.label || 'نامشخص'}
                </span>
                <PaymentBadge order={order} />
              </div>
            </div>
          </div>

          {/* Status stepper */}
          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">وضعیت</h2>
              <span className="text-sm text-slate-400">{DISPLAY_STATUS_MAP[displayStatus]?.label || 'نامشخص'}</span>
            </div>
            <div className="flex flex-wrap gap-2" dir="rtl">
              {Object.entries(STATUS_LABEL_MAP).map(([key, label]) => {
                const isActive = displayStatus === key;
                const isUpdating = updating === key;
                const stepIdx = STEP_ORDER[key] ?? 0;
                const isPast = currentOrderIdx > stepIdx && stepIdx >= 0;
                const colorKey = STATUS_COLORS[key] || 'gray';
                const styles = COLOR_STYLES[colorKey] || COLOR_STYLES.amber;
                let btnClass = 'flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all duration-200 border ';
                if (isActive) {
                  btnClass += `${styles.active} ${styles.border} shadow-sm ring-1 ring-offset-1`;
                } else if (isPast) {
                  btnClass += 'bg-green-50 text-green-600 border-green-200 hover:bg-green-100';
                } else if (key === 'cancelled') {
                  btnClass += 'bg-red-50 text-red-500 border-red-200 hover:bg-red-100';
                } else {
                  btnClass += 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100 hover:text-gray-600';
                }
                if (updating) btnClass += ' opacity-50 cursor-not-allowed'; else btnClass += ' cursor-pointer';
                return (
                  <div key={key} className="relative">
                    <button onClick={() => { if (key !== displayStatus && !updating) setShowConfirm(key); }} disabled={updating !== null} className={btnClass}>
                      {isUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <StatusStepIcon status={key} className="w-4 h-4" />}
                      <span>{label}</span>
                      {isActive && <CheckCircle className="w-3.5 h-3.5" />}
                    </button>
                    {showConfirm === key && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowConfirm(null)}>
                        <div className="bg-white rounded-2xl p-6 shadow-xl max-w-sm w-full mx-4" onClick={(e) => e.stopPropagation()}>
                          <h3 className="text-base font-bold text-slate-900 text-center mb-3">تغییر وضعیت سفارش</h3>
                          <p className="text-sm text-slate-500 text-center mb-4">آیا مطمئن هستید وضعیت به <strong>{label}</strong> تغییر کند؟</p>
                          {showConfirm === 'shipped' && (
                            <div className="mb-4">
                              <label htmlFor="sms-tracking-code" className="block text-xs font-medium text-slate-500 mb-1.5">
                                کد رهگیری (اختیاری — فقط ارقام)
                              </label>
                              <input
                                id="sms-tracking-code"
                                type="text"
                                dir="ltr"
                                value={trackingCode}
                                onChange={(e) => setTrackingCode(e.target.value.replace(/[^\d]/g, ''))}
                                placeholder="مثال: 12345"
                                aria-label="کد رهگیری مرسوله"
                                className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                              />
                              <p className="text-[11px] text-slate-400 mt-1">
                                اگر خالی بماند، پیامک ارسال مرسوله ارسال نمی‌شود.
                              </p>
                            </div>
                          )}
                          <div className="flex gap-3">
                            <button onClick={() => setShowConfirm(null)} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200">انصراف</button>
                            <button onClick={() => handleStatusChange(key)} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700">تأیید</button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Products + Financial summary */}
          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
            <h2 className="text-lg font-bold text-slate-900 mb-4">محصولات ({toPersianDigits(items.length)})</h2>
            <div className="divide-y divide-gray-100">
              {items.map((item: any) => {
                const thumbnail = item.thumbnail;
                const title = item.title || 'نامشخص';
                const qty = item.quantity || 0;
                const unitPrice = item.unit_price || 0;
                const rowTotal = item.total || (unitPrice * qty);
                return (
                  <ProductLink product={item} key={item.id}>
                    <div className="flex items-center gap-3 py-3 first:pt-0 last:pb-0 group">
                      <div className="w-12 h-12 shrink-0 rounded-lg bg-slate-100 overflow-hidden">
                        {thumbnail ? <img src={thumbnail} alt={title} className="w-full h-full object-cover" /> :
                          <div className="flex h-full w-full items-center justify-center text-slate-300"><Package className="w-5 h-5" /></div>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate group-hover:text-blue-600 transition-colors">{title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{toPersianDigits(qty)} × {formatCurrency(unitPrice, order.currency_code)}</p>
                      </div>
                      <span className="text-sm font-bold text-slate-900">{formatCurrency(rowTotal, order.currency_code)}</span>
                    </div>
                  </ProductLink>
                );
              })}
            </div>
            <div className="border-t border-gray-100 mt-4 pt-4 space-y-2">
              <div className="flex justify-between text-sm"><span className="text-slate-500">جمع</span><span className="font-bold text-slate-900">{formatCurrency(order.subtotal, order.currency_code)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-slate-500">ارسال</span><span className="font-bold text-slate-900">{formatCurrency(order.shipping_total, order.currency_code)}</span></div>
              {order.discount_total > 0 && <div className="flex justify-between text-sm"><span className="text-slate-500">تخفیف</span><span className="font-bold text-green-600">-{formatCurrency(order.discount_total, order.currency_code)}</span></div>}
              <div className="border-t pt-2 mt-2 flex justify-between"><span className="text-base font-bold text-slate-900">مجموع</span><span className="text-lg font-black text-indigo-600">{formatCurrency(order.total, order.currency_code)}</span></div>
            </div>
          </div>
        </div>

        {/* ===== Sidebar ===== */}
        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          
          {/* Customer + Address */}
          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
            <h2 className="text-lg font-bold text-slate-900 mb-3 flex items-center gap-2"><User className="w-5 h-5" /> مشتری</h2>
            <div className="space-y-3 text-sm">
              <div><span className="text-slate-400 text-xs">نام:</span><p className="font-medium text-sm">{customer?.first_name} {customer?.last_name}</p></div>
              <div><span className="text-slate-400 text-xs">ایمیل:</span><p className="font-medium text-sm" dir="ltr">{order.email}</p></div>
              {customer?.phone && <div><span className="text-slate-400 text-xs">تلفن:</span><p className="font-medium text-sm" dir="ltr">{customer.phone}</p></div>}
              <div className="border-t border-gray-50 pt-3 mt-3">
                <p className="text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1"><MapPin className="w-4 h-4" /> آدرس تحویل</p>
                {shippingAddress.shipping_address ? (
                  <>
                    <p className="text-slate-600 text-sm leading-relaxed">
                      {shippingAddress.shipping_address.address_1}{shippingAddress.shipping_address.city ? `، ${shippingAddress.shipping_address.city}` : ''}
                    </p>
                    {shippingAddress.shipping_address.phone && <p className="text-slate-500 text-sm" dir="ltr">{shippingAddress.shipping_address.phone}</p>}
                  </>
                ) : <p className="text-slate-400 text-sm">—</p>}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
            <h2 className="text-lg font-bold text-slate-900 mb-3 flex items-center gap-2"><Receipt className="w-5 h-5" /> اقدامات</h2>
            <div className="flex gap-2">
              <button onClick={openEditModal} className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-sm font-bold text-white bg-indigo-500 hover:bg-indigo-600 transition-colors">
                <Edit3 className="w-4 h-4" /> ویرایش
              </button>
              <button onClick={() => setShowDeleteConfirm(true)} className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-sm font-bold text-white bg-red-500 hover:bg-red-600 transition-colors">
                <Trash2 className="w-4 h-4" /> حذف
              </button>
            </div>
          </div>

          {/* Internal Notes */}
          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
            <h2 className="text-lg font-bold text-slate-900 mb-3 flex items-center gap-2"><FileText className="w-5 h-5" /> یادداشت داخلی</h2>
            <textarea
              value={internalNote}
              onChange={e => setInternalNote(e.target.value)}
              className="w-full border border-gray-200 rounded-lg p-3 text-sm focus:ring-1 focus:ring-indigo-200 focus:border-indigo-300 outline-none resize-none"
              placeholder="مثال: مشتری گفت جمعه تحویل بده..."
              rows={2}
            />
            <button
              onClick={handleSaveNote}
              disabled={savingNote}
              className="mt-2 w-full bg-slate-800 text-white px-3 py-2 rounded-lg text-xs font-bold hover:bg-slate-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
            >
              {savingNote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} ذخیره یادداشت
            </button>
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowEditModal(false)}>
          <div className="bg-white rounded-2xl p-6 shadow-xl max-w-md w-full mx-4 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} dir="rtl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-bold text-slate-900">ویرایش سفارش #{toPersianDigits(order.display_id)}</h2>
              <button onClick={() => setShowEditModal(false)} className="text-slate-400 hover:text-slate-600"><XCircle className="w-5 h-5" /></button>
            </div>
            <div className="mb-4">
              <h3 className="text-xs font-bold text-slate-600 mb-2 flex items-center gap-1"><User className="w-4 h-4" /> اطلاعات مشتری</h3>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-bold text-slate-500 mb-0.5">نام</label><input value={editForm.first_name} onChange={e => setEditForm({...editForm, first_name: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-1 focus:ring-indigo-200 focus:border-indigo-400 outline-none" /></div>
                <div><label className="block text-xs font-bold text-slate-500 mb-0.5">نام خانوادگی</label><input value={editForm.last_name} onChange={e => setEditForm({...editForm, last_name: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-1 focus:ring-indigo-200 focus:border-indigo-400 outline-none" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div><label className="block text-xs font-bold text-slate-500 mb-0.5">ایمیل</label><input value={editForm.email} onChange={e => setEditForm({...editForm, email: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-1 focus:ring-indigo-200 focus:border-indigo-400 outline-none" /></div>
                <div><label className="block text-xs font-bold text-slate-500 mb-0.5">تلفن</label><input value={editForm.phone} onChange={e => setEditForm({...editForm, phone: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-1 focus:ring-indigo-200 focus:border-indigo-400 outline-none" /></div>
              </div>
            </div>
            <div className="mb-4">
              <h3 className="text-xs font-bold text-slate-600 mb-2 flex items-center gap-1"><MapPin className="w-4 h-4" /> آدرس</h3>
              <div><label className="block text-xs font-bold text-slate-500 mb-0.5">آدرس</label><input value={editForm.shipping_address_1} onChange={e => setEditForm({...editForm, shipping_address_1: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-1 focus:ring-indigo-200 focus:border-indigo-400 outline-none" /></div>
              <div className="grid grid-cols-3 gap-3 mt-3">
                <div><label className="block text-xs font-bold text-slate-500 mb-0.5">شهر</label><input value={editForm.shipping_city} onChange={e => setEditForm({...editForm, shipping_city: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-1 focus:ring-indigo-200 focus:border-indigo-400 outline-none" /></div>
                <div><label className="block text-xs font-bold text-slate-500 mb-0.5">استان</label><input value={editForm.shipping_province} onChange={e => setEditForm({...editForm, shipping_province: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-1 focus:ring-indigo-200 focus:border-indigo-400 outline-none" /></div>
                <div><label className="block text-xs font-bold text-slate-500 mb-0.5">کد پستی</label><input value={editForm.shipping_postal_code} onChange={e => setEditForm({...editForm, shipping_postal_code: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-1 focus:ring-indigo-200 focus:border-indigo-400 outline-none" /></div>
              </div>
              <div className="mt-3"><label className="block text-xs font-bold text-slate-500 mb-0.5">تلفن تحویل</label><input value={editForm.shipping_phone} onChange={e => setEditForm({...editForm, shipping_phone: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-1 focus:ring-indigo-200 focus:border-indigo-400 outline-none" /></div>
            </div>
            <div className="flex gap-3 pt-3 border-t border-slate-100">
              <button onClick={() => setShowEditModal(false)} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors">انصراف</button>
              <button onClick={handleSaveEdit} disabled={savingEdit} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-1">
                {savingEdit ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} ذخیره
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowDeleteConfirm(false)}>
          <div className="bg-white rounded-2xl p-6 shadow-xl max-w-sm w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <div className="text-center mb-4">
              <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-red-100 flex items-center justify-center"><Trash2 className="w-6 h-6 text-red-600" /></div>
              <h3 className="text-base font-bold text-slate-900">حذف سفارش</h3>
              <p className="text-sm text-slate-500 mt-2">آیا از حذف سفارش <strong>#{toPersianDigits(order.display_id)}</strong> مطمئن هستید؟</p>
              <p className="text-xs text-amber-700 mt-1 font-bold">⚠️ سفارش حذف نرم می‌شود و به تب «حذف‌شده‌ها» منتقل می‌گردد (قابل بازیابی از لیست سفارش‌ها)</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowDeleteConfirm(false)} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200">انصراف</button>
              <button onClick={handleDelete} disabled={deleting} className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50">
                {deleting ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'تأیید حذف'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Back button */}
      <button onClick={() => navigate('/orders')} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-indigo-600 hover:text-indigo-700 transition-colors">
        <ArrowRight className="w-4 h-4" /> بازگشت به لیست سفارش‌ها
      </button>
    </div>
  );
}